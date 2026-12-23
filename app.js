/*
 * Agenda con pictogramas para Irati y Julen.
 * Pide al Apps Script (con la clave guardada en este dispositivo) los pictogramas de hoy y de los próximos días
 * y los pinta de arriba abajo, sin horas. Al tocar un dibujo se ve en grande, lo dice en voz alta y se puede marcar como hecho.
 * Todo el contenido se crea con createElement: nada de la respuesta se interpreta como HTML.
 */
'use strict';

(function () {
  const API = 'https://script.google.com/macros/s/AKfycbyRAnkrdqGjd8sBoS-kBN2UbYlc8RUFEEryutML06Tg4wKFM7ccVCZgSURr4J5RNcMhTA/exec';
  const CLAVE_LS = 'agenda-pictos-clave';
  const ULTIMA_LS = 'agenda-pictos-semana';
  const HECHAS_LS = 'agenda-pictos-hechas';
  const REFRESCO_MS = 5 * 60 * 1000;
  const VUELTA_A_HOY_MS = 45 * 1000;        // si nadie toca nada, se vuelve al día de hoy
  const CIERRE_GRANDE_MS = 25 * 1000;
  const HORA_PREPARAR = 16;                 // desde esta hora se enseña lo que hay que llevar mañana
  const FORMATO_CLAVE = /^[A-Za-z0-9]{40,128}$/;
  const NINOS = ['irati', 'julen'];
  const NOMBRES = { irati: 'Irati', julen: 'Julen' };

  /* ---------- Dibujos propios (constantes) para lo que no tiene pictograma de ARASAAC ---------- */
  const svg = (s, vb = '0 0 200 200') => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '">' + s + '</svg>');
  const cara = (x, y, k = 1) => `<circle cx="${x - 17 * k}" cy="${y}" r="${7 * k}" fill="#222"/><circle cx="${x + 17 * k}" cy="${y}" r="${7 * k}" fill="#222"/>` +
    `<path d="M${x - 18 * k} ${y + 20 * k} Q${x} ${y + 38 * k} ${x + 18 * k} ${y + 20 * k}" fill="none" stroke="#222" stroke-width="${6 * k}" stroke-linecap="round"/>`;
  const rayos = (angulos, cy) => '<g stroke="#F6A623" stroke-width="12" stroke-linecap="round">' +
    angulos.map((a) => `<line x1="100" y1="${cy - 88}" x2="100" y2="${cy - 66}" transform="rotate(${a} 100 ${cy})"/>`).join('') + '</g>';
  const D_ESTRELLA = 'M100 14 L124 74 L188 78 L138 118 L154 182 L100 146 L46 182 L62 118 L12 78 L76 74 Z';

  const FIGURAS = svg('<circle cx="55" cy="60" r="38" fill="#3F86E0" stroke="#222" stroke-width="7"/>' +
    '<rect x="112" y="24" width="72" height="72" rx="6" fill="#FBC93D" stroke="#222" stroke-width="7"/>' +
    '<path d="M100 112 L160 184 L40 184 Z" fill="#EE4F5C" stroke="#222" stroke-width="7" stroke-linejoin="round"/>');
  const ESTRELLA = svg(`<path d="${D_ESTRELLA}" fill="#FFC531" stroke="#222" stroke-width="7" stroke-linejoin="round"/>` + cara(100, 100, .95));
  const SOL = svg(rayos([0, 45, 90, 135, 180, 225, 270, 315], 100) + '<circle cx="100" cy="100" r="52" fill="#FFD23F" stroke="#F6A623" stroke-width="7"/>' + cara(100, 94));
  const AMANECER = svg(rayos([-72, -36, 0, 36, 72], 138) + '<path d="M44 142 A56 56 0 0 1 156 142 Z" fill="#FFD23F" stroke="#F6A623" stroke-width="8" stroke-linejoin="round"/>' +
    '<circle cx="82" cy="118" r="7" fill="#222"/><circle cx="118" cy="118" r="7" fill="#222"/><path d="M14 146 H186" stroke="#2EB67D" stroke-width="14" stroke-linecap="round"/><path d="M44 174 H156" stroke="#2EB67D" stroke-width="12" stroke-linecap="round"/>');
  const LUNA = svg('<path d="M128 22 A80 80 0 1 0 178 128 A66 66 0 0 1 128 22 Z" fill="#FFE48A" stroke="#E0A800" stroke-width="8" stroke-linejoin="round"/>' +
    '<circle cx="70" cy="98" r="7" fill="#222"/><path d="M64 126 Q78 142 96 134" fill="none" stroke="#222" stroke-width="6" stroke-linecap="round"/>' +
    '<path d="M162 36 l6 14 15 1 -12 9 4 15 -13 -8 -13 8 4 -15 -12 -9 15 -1 Z" fill="#fff" stroke="#E0A800" stroke-width="4" stroke-linejoin="round"/>');
  const NUBE = svg('<path d="M28 74 H76 A16 16 0 0 0 74 42 A22 22 0 0 0 32 40 A17 17 0 0 0 28 74 Z" fill="#fff"/><path d="M40 60 L60 60" stroke="#2D2640" stroke-width="6" stroke-linecap="round"/>', '0 0 100 100');
  const TIC = svg('<path d="M24 52 L43 70 L77 32" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>', '0 0 100 100');
  const DESHACER = svg('<path d="M34 30 L18 46 L34 62 M20 46 H60 A20 20 0 0 1 60 82 H42" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>', '0 0 100 100');
  const EQUIS = svg('<path d="M28 28 L72 72 M72 28 L28 72" stroke="#fff" stroke-width="13" stroke-linecap="round"/>', '0 0 100 100');
  const estrellita = (color) => svg(`<path d="${D_ESTRELLA}" fill="${color}" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>`);

  /* ---------- Pictograma -> imágenes (ARASAAC en /pictos), nombre que se dice y, si es especial, cómo se anuncia ---------- */
  const P = (n) => 'pictos/' + n + '.png';
  const PICTOS = {
    piscina: { img: [P('piscina')], di: 'Piscina' },
    gotas: { img: [P('gotas')], di: 'Las gotas', medicina: true },
    jarabe: { img: [P('jarabe')], di: 'La medicina', medicina: true },
    papanoel: { img: [P('papanoel')], di: 'Papá Noel', de: 'Papá Noel' },
    navidad: { img: [P('navidad')], di: 'Navidad', de: 'Navidad' },
    reyes: { img: [P('reyes')], di: 'Los Reyes Magos', de: 'los Reyes Magos' },
    cabalgata: { img: [P('cabalgata')], di: 'La cabalgata', de: 'la cabalgata' },
    uvas: { img: [P('uvas'), P('campana')], di: 'Las uvas y las campanadas', de: 'las uvas' },
    festival: { img: [P('festival')], di: 'El festival', de: 'el festival' },
    cumple: { img: { irati: [P('cumple_nina')], julen: [P('cumple_nino')] }, di: 'Fiesta de cumpleaños', de: 'el cumpleaños' },
    fiesta: { img: [P('fiesta')], di: 'Una fiesta', de: 'la fiesta' },
    carnaval: { img: [P('carnaval')], di: 'Carnaval, ¡a disfrazarse!', de: 'el carnaval', lleva: 'el disfraz' },
    excursion: { img: [P('excursion')], di: 'Excursión', de: 'la excursión' },
    viaje: { img: [P('coche')], di: 'Nos vamos de viaje', de: 'el viaje' },
    cine: { img: [P('cine')], di: 'Vamos al cine', de: 'ir al cine' },
    circo: { img: [P('circo')], di: 'Vamos al circo', de: 'el circo' },
    zoo: { img: [P('zoo')], di: 'Vamos a ver animales', de: 'ver a los animales' },
    granja: { img: [P('granja')], di: 'Vamos a la granja', de: 'la granja' },
    playa: { img: [P('playa')], di: 'Vamos a la playa', de: 'la playa' },
    nieve: { img: [P('nieve')], di: 'Vamos a la nieve', de: 'la nieve' },
    montana: { img: [P('montana')], di: 'Vamos al campo' },
    museo: { img: [P('museo')], di: 'Vamos al museo' },
    biblioteca: { img: [P('biblioteca')], di: 'Vamos a la biblioteca' },
    parque: { img: [P('parque')], di: 'Vamos al parque' },
    futbol: { img: [P('futbol')], di: 'Fútbol' },
    bici: { img: [P('bici')], di: 'La bici' },
    bailar: { img: [P('bailar')], di: 'Baile' },
    musica: { img: [P('musica')], di: 'Música' },
    pintar: { img: [P('pintar')], di: 'Pintar' },
    foto: { img: [P('foto')], di: 'Las fotos', lleva: 'la foto' },
    abuelos: { img: [P('abuelos')], di: 'Los abuelos' },
    amigos: { img: [P('amigos')], di: 'Los amigos' },
    restaurante: { img: [P('restaurante')], di: 'Comemos fuera' },
    comprar: { img: [P('comprar')], di: 'Vamos a comprar' },
    peluqueria: { img: { irati: [P('pelo_nina')], julen: [P('pelo_nino')] }, di: 'Cortar el pelo' },
    dentista: { img: [P('dentista')], di: 'El dentista' },
    otorrino: { img: [P('otorrino')], di: 'El médico de los oídos' },
    medico: { img: [P('medico')], di: 'El médico' },
    ingles: { img: [P('ingles')], di: 'Inglés' },
    robot: { img: [P('robot')], di: 'Robótica' },
    mae: { img: [P('mae')], di: 'Juegos de mesa' },
    logopeda: { img: [P('hablar')], di: 'Logopeda' },
    psicomotricidad: { img: [P('saltar'), P('aro')], di: 'Psicomotricidad' },
    optometrista: { img: [P('ojo'), FIGURAS], di: 'Optometrista' },
    reunion: { img: [P('reunion')], di: 'Reunión' },
    cole: { img: [P('cole')], di: 'El cole' },
    libre: { img: [P('jugar')], di: 'Día libre, ¡a jugar!' },
    sincole: { img: [P('jugar')], di: 'No hay cole, ¡a jugar!' },
    compost: { img: [P('compost')], di: 'Compost', lleva: 'el compost' },
    gusanitos: { img: [P('gusanitos')], di: 'Gusanitos', lleva: 'los gusanitos' },
    churros: { img: [P('churros'), P('chocolate')], di: 'Chocolate con churros', lleva: 'las cosas del chocolate con churros' },
    jersey: { img: [P('jersey')], di: 'El jersey', lleva: 'el jersey especial' },
    gorro: { img: [P('gorro')], di: 'Algo de Navidad', lleva: 'algo de Navidad' },
    libro: { img: [P('libro')], di: 'El libro', lleva: 'el libro' },
    fruta: { img: [P('fruta')], di: 'La fruta', lleva: 'la fruta' },
    regalo: { img: [P('regalo')], di: 'Un regalo', lleva: 'el regalo' },
    mochila: { img: [P('mochila')], di: 'Algo en la mochila', lleva: 'algo en la mochila' },
    especial: { img: [ESTRELLA], di: 'Algo especial, ¡pregunta a papá o a mamá!' }
  };
  const TRAMOS = {
    mochila: { img: P('mochila'), di: 'Para llevar al cole' },
    dia: { img: SOL, di: 'Hoy' },
    manana: { img: AMANECER, di: 'Por la mañana' },
    tarde: { img: SOL, di: 'Por la tarde' },
    noche: { img: LUNA, di: 'Por la noche' }
  };
  const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const CORTOS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  const $ = (id) => document.getElementById(id);
  const listas = { irati: $('citas-irati'), julen: $('citas-julen') };
  const avances = { irati: $('avance-irati'), julen: $('avance-julen') };
  const aviso = $('aviso');
  const semanaEl = $('semana');
  const grande = $('grande');

  /* ---------- Clave: llega una vez por el enlace #clave=… y se guarda en este dispositivo ---------- */
  function leerClave() {
    const m = location.hash.match(/^#clave=([A-Za-z0-9]+)$/);
    if (m && FORMATO_CLAVE.test(m[1])) guardar(CLAVE_LS, m[1]);
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    const c = leer(CLAVE_LS);
    return c && FORMATO_CLAVE.test(c) ? c : null;
  }
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }
  function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  /* ---------- Fechas ---------- */
  function hoy() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function aFecha(dia) { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d, 12); }

  /* ---------- Validación estricta de la respuesta ---------- */
  const ES_DIA = /^\d{4}-\d{2}-\d{2}$/;
  function validar(r) {
    if (!r || r.ok !== true || r.v !== 2 || !Array.isArray(r.dias)) return null;
    const out = { v: 2, dias: [], pronto: {} };
    for (const dia of r.dias.slice(0, 7)) {
      if (!dia || typeof dia.d !== 'string' || !ES_DIA.test(dia.d)) return null;
      const o = { d: dia.d };
      if (dia.cole && typeof dia.cole.irati === 'boolean' && typeof dia.cole.julen === 'boolean') {
        o.cole = { irati: dia.cole.irati, julen: dia.cole.julen };
      }
      for (const n of NINOS) {
        o[n] = (Array.isArray(dia[n]) ? dia[n].slice(0, 20) : [])
          .filter((c) => c && typeof c.p === 'string' && tiene(PICTOS, c.p) && typeof c.t === 'string' && tiene(TRAMOS, c.t) &&
            typeof c.i === 'string' && /^[0-9a-f]{16}$/.test(c.i))
          .map((c) => ({ i: c.i, p: c.p, t: c.t, e: c.e === 2 ? 2 : c.e === 1 ? 1 : 0,
            n: (typeof c.n === 'string' && /^[A-Za-zÁÉÍÓÚÑáéíóúñÜü ]{2,20}$/.test(c.n)) ? c.n : '' }));
      }
      out.dias.push(o);
    }
    for (const n of NINOS) {
      const p = r.pronto && r.pronto[n];
      if (p && typeof p.p === 'string' && tiene(PICTOS, p.p) && PICTOS[p.p].de && Number.isInteger(p.noches) && p.noches >= 1 && p.noches <= 10) {
        out.pronto[n] = { p: p.p, noches: p.noches };
      }
    }
    return out.dias.length ? out : null;
  }

  /* ---------- Lo que se ha marcado a mano hoy (solo en este dispositivo) ---------- */
  let hechas = new Set();
  let hechasDia = '';
  function cargarHechas() {
    const d = hoy();
    if (hechasDia === d) return;
    hechasDia = d;
    hechas = new Set();
    try {
      const g = JSON.parse(leer(HECHAS_LS) || 'null');
      if (g && g.dia === d && Array.isArray(g.ids)) hechas = new Set(g.ids.filter((x) => typeof x === 'string' && /^[0-9a-f]{16}$/.test(x)).slice(0, 60));
    } catch (e) { /* se empieza de cero */ }
  }
  function marcar(id, si) {
    cargarHechas();
    if (si) hechas.add(id); else hechas.delete(id);
    guardar(HECHAS_LS, JSON.stringify({ dia: hechasDia, ids: [...hechas] }));
  }
  // Las medicinas nunca se tachan solas: que haya pasado la hora no significa que se la hayan tomado.
  const estaHecha = (c) => hechas.has(c.i) || (c.e === 2 && !PICTOS[c.p].medicina);
  const pendiente = (c) => c.e === 2 && !!PICTOS[c.p].medicina && !hechas.has(c.i);

  /* ---------- Voz ---------- */
  let voz = null;
  function elegirVoz() {
    const v = speechSynthesis.getVoices().filter((x) => /^es/i.test(x.lang));
    voz = v.find((x) => /^es[-_]ES/i.test(x.lang) && x.localService) || v.find((x) => /^es[-_]ES/i.test(x.lang)) || v[0] || null;
  }
  if ('speechSynthesis' in window) {
    elegirVoz();
    speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', elegirVoz);
  }
  function decir(texto) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'es-ES'; u.rate = .9; u.pitch = 1.1;
    if (voz) u.voice = voz;
    speechSynthesis.speak(u);
  }
  function frase(c) {
    const d = PICTOS[c.p];
    if (c.t === 'mochila') return 'Hay que llevar ' + (d.lleva || d.di.toLowerCase());
    return d.di + (c.n ? ' con ' + c.n : '');
  }

  /* ---------- Piezas ---------- */
  function imagen(src, clase) {
    const img = document.createElement('img');
    img.src = src; img.alt = ''; img.draggable = false;
    if (clase) img.className = clase;
    return img;
  }
  function el(tag, clase, texto) {
    const x = document.createElement(tag);
    if (clase) x.className = clase;
    if (texto) x.textContent = texto;          // texto, nunca HTML
    return x;
  }
  function dibujos(p, nino) {
    const d = PICTOS[p].img;
    return Array.isArray(d) ? d : d[nino];
  }

  /* ---------- Estado de la pantalla ---------- */
  let agenda = null;
  let elegido = hoy();          // día que se está viendo
  let abierta = null;           // cita que se ve en grande: { c, nino }
  let relojVuelta = 0;
  let relojGrande = 0;

  function diasVisibles() {
    const d = hoy();
    return agenda ? agenda.dias.filter((x) => x.d >= d) : [];
  }

  function pintar() {
    cargarHechas();
    const dias = diasVisibles();
    if (!dias.length) return;
    if (!dias.some((x) => x.d === elegido)) elegido = dias[0].d;
    const dia = dias.find((x) => x.d === elegido);
    const esHoy = dia.d === hoy();
    document.body.classList.toggle('otro-dia', !esHoy);
    document.body.dataset.dia = String(aFecha(dia.d).getDay());
    pintarSemana(dias);
    for (const n of NINOS) {
      pintarColumna(n, dia[n], esHoy, dia.cole ? dia.cole[n] : null);
      pintarAvance(n, dias, esHoy);
    }
    ajustarAltos();
  }

  /* Tira de la semana: hoy (con el sol) y los días que vienen, cada día con su color */
  function pintarSemana(dias) {
    semanaEl.textContent = '';
    dias.forEach((dia) => {
      const f = aFecha(dia.d);
      const esHoy = dia.d === hoy();
      const b = el('button', 'dia' + (esHoy ? ' hoy' : '') + (dia.d === elegido ? ' elegido' : ''));
      b.type = 'button';
      b.dataset.dia = String(f.getDay());
      const especial = [...dia.irati, ...dia.julen].find((c) => c.t !== 'mochila' && PICTOS[c.p].de);
      if (esHoy) b.appendChild(imagen(SOL, 'dia-sol'));
      const t = el('span', 'dia-texto');
      t.append(el('span', 'dia-corto', CORTOS[f.getDay()]), el('span', 'dia-num', String(f.getDate())));
      b.appendChild(t);
      const iconos = el('span', 'dia-iconos');
      const hayCole = dia.cole ? dia.cole.irati || dia.cole.julen : null;
      if (hayCole !== null) iconos.appendChild(imagen(P(hayCole ? 'cole' : 'casa')));
      if (especial && !esHoy) iconos.appendChild(imagen(dibujos(especial.p, dia.irati.includes(especial) ? 'irati' : 'julen')[0]));
      if (iconos.childElementCount) b.appendChild(iconos);
      const manana = !esHoy && Math.round((f - aFecha(hoy())) / 86400000) === 1;
      const nombre = (esHoy ? 'Hoy es ' : manana ? 'Mañana, ' : 'El ') + SEMANA[f.getDay()] + ' ' + f.getDate() +
        (hayCole === null ? '' : hayCole ? '. Hay cole' : '. No hay cole');
      b.setAttribute('aria-label', nombre);
      b.setAttribute('aria-pressed', String(dia.d === elegido));
      b.addEventListener('click', () => { elegido = dia.d; pintar(); decir(nombre); programarVuelta(); });
      semanaEl.appendChild(b);
    });
  }

  function pintarColumna(nino, citas, esHoy, hayCole) {
    const ol = listas[nino];
    ol.textContent = '';
    const utiles = citas.filter((c) => c.p !== 'libre');
    const libre = hayCole === false ? PICTOS.sincole : PICTOS.libre;
    const todoHecho = esHoy && completo(citas);
    ol.parentElement.classList.toggle('terminado', todoHecho);
    if (!utiles.length) {
      const li = el('li', 'libre');
      const b = el('button', 'libre-boton');
      b.type = 'button';
      b.setAttribute('aria-label', libre.di);
      b.append(imagen(SOL, 'sol'), imagen(P('jugar'), 'jugar'));
      b.addEventListener('click', () => decir(libre.di));
      li.appendChild(b);
      ol.appendChild(li);
      return;
    }
    const conHora = utiles.filter((c) => c.t !== 'mochila' && c.t !== 'dia');
    // Durante el cole brilla la clase especial que toque (inglés, logopeda…); si no hay ninguna, el cole
    const siguiente = esHoy ? (conHora.find((c) => c.e === 1 && c.p !== 'cole' && !estaHecha(c)) || conHora.find((c) => c.e === 1 && !estaHecha(c)) ||
      conHora.find((c) => c.e === 0 && !estaHecha(c))) : null;
    if (hayCole === false) {                              // día sin cole pero con citas: primero, que hoy se juega
      const li = el('li', 'sincole');
      const b = el('button', 'sincole-boton');
      b.type = 'button';
      b.setAttribute('aria-label', libre.di);
      b.append(imagen(P('casa')), imagen(P('jugar')));
      b.addEventListener('click', () => decir(libre.di));
      li.appendChild(b);
      ol.appendChild(li);
    }
    let tramo = null;
    let tarjetas = null;
    utiles.forEach((c) => {
      if (tramo !== c.t) {
        tramo = c.t;
        const li = el('li', 'tramo t-' + tramo);
        const icono = el('button', 'tramo-icono');
        icono.type = 'button';
        const nombre = TRAMOS[tramo].di;
        icono.setAttribute('aria-label', nombre);
        icono.appendChild(imagen(TRAMOS[tramo].img));
        icono.addEventListener('click', () => decir(nombre));
        tarjetas = el('div', 'tarjetas');
        li.append(icono, tarjetas);
        ol.appendChild(li);
      }
      tarjetas.appendChild(tarjeta(c, nino, esHoy, c === siguiente));
    });
  }

  // «Todo hecho» cuenta lo que hay que hacer, no el cole (que llega y se va solo)
  function completo(citas) {
    const x = citas.filter((c) => c.p !== 'libre' && c.p !== 'cole');
    return x.length > 0 && x.every(estaHecha);
  }

  function tarjeta(c, nino, esHoy, esSiguiente) {
    const srcs = dibujos(c.p, nino);
    const hecha = esHoy && estaHecha(c);
    const b = el('button', 'cita' + (srcs.length === 1 ? ' sola' : '') + (hecha ? ' hecha' : '') + (esSiguiente ? (c.e === 1 ? ' ahora' : ' siguiente') : '') +
      (esHoy && pendiente(c) ? ' pendiente' : ''));
    b.type = 'button';
    b.setAttribute('aria-label', frase(c) + (hecha ? ', hecho' : ''));
    srcs.forEach((s) => b.appendChild(imagen(s)));
    if (c.n) b.appendChild(el('span', 'profe', c.n));
    b.addEventListener('click', () => abrir(c, nino, esHoy));
    return b;
  }

  /* Franja de abajo (solo en el día de hoy): qué llevar mañana y cuántas noches faltan para algo especial */
  function pintarAvance(nino, dias, esHoy) {
    const caja = avances[nino];
    caja.textContent = '';
    caja.classList.add('oculto');
    if (!esHoy) return;
    const manana = dias[1];
    const pronto = nochesHasta(nino);
    const llevar = manana && new Date().getHours() >= HORA_PREPARAR ? manana[nino].filter((c) => c.t === 'mochila') : [];
    if (llevar.length) {
      const b = el('button', 'avance-mochila');
      b.type = 'button';
      const texto = 'Mañana hay que llevar ' + llevar.map((c) => PICTOS[c.p].lleva || PICTOS[c.p].di.toLowerCase()).join(' y ');
      b.setAttribute('aria-label', texto);
      b.append(imagen(LUNA), el('span', 'flecha'), imagen(P('mochila')));
      llevar.slice(0, pronto ? 2 : 3).forEach((c) => b.appendChild(imagen(dibujos(c.p, nino)[0])));
      b.addEventListener('click', () => decir(texto));
      caja.appendChild(b);
    }
    if (pronto) {
      const b = el('button', 'avance-noches');
      b.type = 'button';
      const texto = pronto.noches === 1 ? 'Falta una noche para ' + PICTOS[pronto.p].de : 'Faltan ' + pronto.noches + ' noches para ' + PICTOS[pronto.p].de;
      b.setAttribute('aria-label', texto);
      const lunas = el('span', 'lunas');
      for (let i = 0; i < pronto.noches; i++) lunas.appendChild(imagen(LUNA));
      b.append(lunas, el('span', 'flecha'), imagen(dibujos(pronto.p, nino)[0], 'premio'));
      b.addEventListener('click', () => decir(texto));
      caja.appendChild(b);
    }
    if (caja.childElementCount) caja.classList.remove('oculto');
  }
  // La cuenta llega contada desde el día en que se pidió: si la tablet lleva días sin conexión, se descuentan.
  function nochesHasta(nino) {
    const p = agenda.pronto[nino];
    if (!p) return null;
    const pasados = Math.round((aFecha(hoy()) - aFecha(agenda.dias[0].d)) / 86400000);
    const noches = p.noches - pasados;
    return noches >= 1 ? { p: p.p, noches } : null;
  }

  /* Reparte el alto de cada columna para que quepa todo sin mover la pantalla */
  function ajustarAltos() {
    const vmin = Math.min(innerWidth, innerHeight) / 100;
    for (const n of NINOS) {
      const ol = listas[n];
      const columna = ol.parentElement;
      columna.classList.remove('apretada');
      if (!ol.querySelector('.tramo')) continue;
      let alto = altoTarjeta(ol, vmin, 1.4, 1.1);
      if (alto < 14 * vmin) {                    // día con muchas cosas: menos márgenes para que los dibujos sean más grandes
        columna.classList.add('apretada');
        alto = altoTarjeta(ol, vmin, .8, .6);
      }
      ol.style.setProperty('--alto', Math.max(9 * vmin, Math.min(26 * vmin, alto)).toFixed(1) + 'px');
    }
  }
  // hueco y margen: los mismos valores (en vmin) que usa estilos.css para .citas/.tarjetas y .tramo
  function altoTarjeta(ol, vmin, hueco, margen) {
    const tramos = [...ol.querySelectorAll('.tramo')];
    const sincole = ol.querySelector('.sincole');
    let filas = 0;
    let fijo = hueco * vmin * (tramos.length - 1) + .8 * vmin + (sincole ? sincole.offsetHeight + hueco * vmin : 0);
    tramos.forEach((t) => {
      const k = t.querySelectorAll('.cita').length;
      const mochila = t.classList.contains('t-mochila');
      const renglones = mochila ? Math.ceil(k / 2) : k;
      filas += renglones * (mochila ? .72 : 1);
      fijo += 2 * margen * vmin + hueco * vmin * (renglones - 1);
    });
    return (ol.clientHeight - fijo) / filas;
  }

  /* ---------- Dibujo en grande ---------- */
  function abrir(c, nino, esHoy) {
    abierta = { c, nino, esHoy };
    pintarGrande();
    if (!grande.open) grande.showModal();
    decir(frase(c));
    programarVuelta();
    clearTimeout(relojGrande);
    relojGrande = setTimeout(cerrar, CIERRE_GRANDE_MS);
  }
  function pintarGrande() {
    const { c, nino, esHoy } = abierta;
    const caja = $('grande-dibujos');
    grande.className = 'grande ' + nino;
    caja.textContent = '';
    if (c.t === 'mochila') caja.appendChild(imagen(P('mochila'), 'con-mochila'));
    if (!(c.t === 'mochila' && c.p === 'mochila')) dibujos(c.p, nino).forEach((s) => caja.appendChild(imagen(s)));
    $('grande-texto').textContent = frase(c);
    const b = $('grande-marcar');
    b.textContent = '';
    const automatica = c.e === 2 && !PICTOS[c.p].medicina;     // ya pasó: el tic lo pone la agenda
    b.classList.toggle('oculto', !esHoy || automatica || c.p === 'cole');
    const marcada = hechas.has(c.i);
    b.classList.toggle('deshacer', marcada);
    b.setAttribute('aria-label', marcada ? 'Quitar el tic' : 'Hecho');
    b.appendChild(imagen(marcada ? DESHACER : TIC));
  }
  function cerrar() {
    clearTimeout(relojGrande);
    if (grande.open) grande.close();
    abierta = null;
  }
  $('grande-cerrar').appendChild(imagen(EQUIS));
  $('grande-cerrar').addEventListener('click', cerrar);
  grande.addEventListener('click', (e) => { if (e.target === grande) cerrar(); });
  grande.addEventListener('close', () => { clearTimeout(relojGrande); abierta = null; });
  $('grande-dibujos').addEventListener('click', () => { if (abierta) decir(frase(abierta.c)); });
  $('grande-marcar').addEventListener('click', () => {
    if (!abierta) return;
    const { c, nino } = abierta;
    const si = !hechas.has(c.i);
    marcar(c.i, si);
    cerrar();
    pintar();
    if (!si) return;
    const dia = diasVisibles().find((x) => x.d === hoy());
    if (dia && completo(dia[nino])) {
      celebrar();
      decir('¡Muy bien, ' + NOMBRES[nino] + '! ¡Ya está todo hecho!');
    } else {
      decir('¡Muy bien, ' + NOMBRES[nino] + '!');
    }
  });

  function celebrar() {
    const caja = $('fiesta');
    caja.textContent = '';
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colores = ['#FFC531', '#F0525E', '#9B6FD8', '#2EB67D', '#3F86E0'].map(estrellita);
    for (let i = 0; i < 36; i++) {
      const s = imagen(colores[i % colores.length]);
      s.style.left = (Math.random() * 96).toFixed(1) + '%';
      s.style.animationDelay = (Math.random() * 1.2).toFixed(2) + 's';
      s.style.width = (5 + Math.random() * 6).toFixed(1) + 'vmin';
      caja.appendChild(s);
    }
    setTimeout(() => { caja.textContent = ''; }, 4800);
  }

  NINOS.forEach((n) => $('nombre-' + n).addEventListener('click', () => decir(NOMBRES[n])));

  function programarVuelta() {
    clearTimeout(relojVuelta);
    if (elegido === hoy()) return;
    relojVuelta = setTimeout(() => { cerrar(); elegido = hoy(); pintar(); }, VUELTA_A_HOY_MS);
  }

  function mostrarAviso(tipo) {
    aviso.textContent = '';
    aviso.classList.toggle('oculto', !tipo);
    if (!tipo) return;
    aviso.appendChild(imagen(NUBE));
    aviso.append({ falta: 'Falta la clave: abre el enlace de la agenda en esta tablet.',
      mala: 'La clave de esta tablet ya no vale: abre el enlace nuevo de la agenda.',
      red: 'Sin conexión: se ve lo último que llegó.' }[tipo]);
  }

  /* ---------- Datos ---------- */
  let clave = null;
  let pidiendo = false;

  async function actualizar() {
    if (pidiendo) return;
    if (!clave) { mostrarAviso('falta'); return; }
    pidiendo = true;
    try {
      const resp = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ clave, v: 2 }),
        redirect: 'follow', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer'
      });
      const r = await resp.json();
      if (r && r.ok === false && !r.error) { mostrarAviso('mala'); return; }
      const nueva = validar(r);
      if (!nueva) throw new Error('respuesta no válida');
      guardar(ULTIMA_LS, JSON.stringify(nueva));
      agenda = nueva;
      if (!grande.open) pintar();
      mostrarAviso(null);
    } catch (e) {
      if (agenda && !grande.open) pintar();
      mostrarAviso('red');
    } finally {
      pidiendo = false;
    }
  }

  // Lo último que llegó se enseña al momento; sirve también sin conexión, porque trae varios días.
  function recuperar() {
    try { agenda = validar(Object.assign({ ok: true }, JSON.parse(leer(ULTIMA_LS) || 'null'))); } catch (e) { agenda = null; }
    if (agenda) pintar();
  }

  /* ---------- Arranque ---------- */
  clave = leerClave();
  try { localStorage.removeItem('agenda-pictos-ultima'); } catch (e) { /* formato de la versión anterior */ }
  recuperar();
  actualizar();
  setInterval(actualizar, REFRESCO_MS);
  let diaPintado = hoy();
  setInterval(() => {                                   // cambio de día a medianoche, aunque no haya conexión
    if (hoy() === diaPintado) return;
    diaPintado = hoy(); elegido = diaPintado; cerrar(); pintar(); actualizar();
  }, 20 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') actualizar(); });
  window.addEventListener('online', actualizar);
  window.addEventListener('resize', ajustarAltos);
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const yaHabia = !!navigator.serviceWorker.controller;
    let recargada = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {   // versión nueva: se carga sola
      if (yaHabia && !recargada) { recargada = true; location.reload(); }
    });
    navigator.serviceWorker.register('sw.js').then((reg) => {
      setInterval(() => reg.update().catch(() => { /* sin conexión */ }), 60 * 60 * 1000);
    }).catch(() => { /* sin modo sin conexión */ });
  }
})();
