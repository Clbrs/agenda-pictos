/**
 * Agenda con pictogramas · backend (Google Apps Script)
 *
 * Despliegue: Aplicación web · Ejecutar como: yo · Quién tiene acceso: cualquier usuario.
 * Seguridad:
 *  - Solo responde a POST con la clave guardada en las propiedades del script (CLAVE).
 *    La clave la crea generarClave() y solo la ve el propietario en el registro de ejecución.
 *  - Comparación en tiempo constante y espera ante una clave mala.
 *  - Nunca devuelve títulos, horas, lugares, dosis ni descripciones: solo el nombre del pictograma,
 *    la parte del día, el orden, si ya ha pasado y el nombre de la profe si va entre paréntesis en la cita.
 *  - Solo lee (permiso calendar.readonly) los calendarios de Irati y Julen (lista fija), hoy y los próximos días.
 *    Del calendario de la familia solo se buscan los «No hay cole», y a la tablet solo le llega si hay cole o no.
 */

// Los identificadores de los calendarios (correos) NO van en el código: están en las propiedades del script,
// CAL_IRATI y CAL_JULEN (Configuración del proyecto > Propiedades de la secuencia de comandos).
const CALENDARIOS = { irati: 'CAL_IRATI', julen: 'CAL_JULEN' };
const CAL_FAMILIA = 'CAL_FAMILIA';   // de aquí salen los días sin cole
const ZONA = 'Europe/Madrid';
const MAX_CUERPO = 512;           // bytes como máximo en la petición
const MAX_CITAS = 20;             // por niño y día
const DIAS_AGENDA = 7;            // hoy y los seis días siguientes
const DIAS_CUENTA_ATRAS = 10;     // hasta cuántas noches antes se anuncia algo especial
const HORA_TARDE = 14;            // a partir de esta hora es «tarde»
const HORA_NOCHE = 19;            // a partir de esta hora es «noche»
const HORA_ENTRADA = 9;           // horario del cole
const HORA_SALIDA = 14;
const HORA_MOCHILA = 10;          // lo de «llevar al cole» se da por llevado a esta hora

// Cosas que hay que llevar: títulos con «llevar …». La primera regla que encaja gana.
const REGLAS_LLEVAR = [
  [/compost/, 'compost'],
  [/gusanito|aperitivo|snack/, 'gusanitos'],
  [/chocolate|churro/, 'churros'],
  [/jersey|sudadera/, 'jersey'],
  [/complemento|gorro|navide/, 'gorro'],
  [/disfraz/, 'carnaval'],
  [/libro|cuento/, 'libro'],
  [/fruta/, 'fruta'],
  [/regalo/, 'regalo'],
  [/foto/, 'foto'],
  [/banador|piscina|toalla/, 'piscina']
];

// Reglas título -> pictograma (el orden importa: la primera que encaja gana).
// El texto se compara en minúsculas y sin acentos.
const REGLAS = [
  [/gotas/, 'gotas'],
  [/benoral|antibiotico|jarabe|medicina\b|medicamento|dalsy|apiretal|ibuprofeno|paracetamol|amoxicilina|augmentine|\d ?ml\b/, 'jarabe'],
  [/piscina|natacion/, 'piscina'],
  [/papa noel|santa claus/, 'papanoel'],
  [/cabalgata/, 'cabalgata'],
  [/reyes magos|(dia|noche) de reyes|\breyes\b/, 'reyes'],
  [/preuvas|\buvas\b|nochevieja|campanadas/, 'uvas'],
  [/festival|funcion|teatro|actuacion/, 'festival'],
  [/cumple/, 'cumple'],
  [/dentista/, 'dentista'],
  [/otorrino/, 'otorrino'],
  [/ingles/, 'ingles'],
  [/robotica|robot/, 'robot'],
  [/excursion/, 'excursion'],
  [/\bmae\b/, 'mae'],
  [/logoped/, 'logopeda'],
  [/psicomotri/, 'psicomotricidad'],
  [/optometr/, 'optometrista'],
  [/reunion|tutoria/, 'reunion'],
  [/vacaciones|festivo|no hay cole|puente/, 'libre'],
  [/medico|pediatra|vacuna/, 'medico'],
  [/peluquer|cortar el pelo|corte de pelo/, 'peluqueria'],
  [/navidad|nochebuena/, 'navidad'],
  [/carnaval|disfraz/, 'carnaval'],
  [/\bcine\b|pelicula/, 'cine'],
  [/\bcirco\b/, 'circo'],
  [/\bzoo\b|faunia|safari/, 'zoo'],
  [/granja/, 'granja'],
  [/museo/, 'museo'],
  [/biblioteca|cuentacuentos/, 'biblioteca'],
  [/\bplaya\b/, 'playa'],
  [/\bnieve\b|\besqui/, 'nieve'],
  [/montana|senderismo|\bcampo\b/, 'montana'],
  [/\bparque\b|columpios/, 'parque'],
  [/futbol/, 'futbol'],
  [/\bbici/, 'bici'],
  [/\bbaile\b|\bdanza\b|ballet/, 'bailar'],
  [/musica|concierto|guitarra|\bpiano\b/, 'musica'],
  [/\bpintura\b|\bpintar\b|\bdibujo\b|manualidades/, 'pintar'],
  [/\bfotos?\b|fotograf/, 'foto'],
  [/abuel|yayos/, 'abuelos'],
  [/\bamig[oa]s?\b/, 'amigos'],
  [/chocolate|churro/, 'churros'],
  [/restaurante|\bcomida\b|\bcenar?\b/, 'restaurante'],
  [/\bcompras?\b|\bcomprar\b/, 'comprar'],
  [/\bviaje\b/, 'viaje'],
  [/\bfiesta\b/, 'fiesta'],
  [/compost/, 'compost'],
  [/adaptacion|\bcole\b|colegio/, 'cole']
];

// Días especiales: salen en la tira de la semana y en la cuenta atrás de noches.
const ESPECIALES = ['cumple', 'papanoel', 'reyes', 'cabalgata', 'uvas', 'festival', 'excursion', 'navidad', 'carnaval',
  'cine', 'circo', 'zoo', 'granja', 'playa', 'nieve', 'fiesta', 'viaje'];

// Un pictograma se puede forzar escribiendo #nombre en el título o la descripción de la cita (p. ej. #cine).
const CONOCIDOS = [...new Set([...REGLAS.map((r) => r[1]), ...REGLAS_LLEVAR.map((r) => r[1])])];

// Lo que entiende la primera versión de la web; lo demás se le manda como estrella.
const PICTOS_V1 = ['piscina', 'gotas', 'papanoel', 'uvas', 'festival', 'cumple', 'dentista', 'otorrino', 'ingles', 'robot', 'excursion',
  'mae', 'logopeda', 'psicomotricidad', 'optometrista', 'reunion', 'libre', 'medico', 'cole', 'especial'];

// Lo que va entre paréntesis en el título se muestra como nombre (p. ej. «PISCINA (MARIA)» -> «María»)
// solo en citas con una persona, y salvo estas palabras, que no son personas.
const CON_PERSONA = ['logopeda', 'psicomotricidad', 'optometrista', 'ingles', 'robot', 'piscina', 'mae', 'dentista', 'otorrino', 'medico',
  'musica', 'bailar', 'futbol', 'pintar', 'reunion', 'peluqueria', 'amigos', 'especial'];
const NO_SON_NOMBRES = ['cole', 'colegio', 'casa', 'online', 'clase', 'desayuno', 'comida', 'merienda', 'cena', 'manana', 'tarde', 'noche',
  'revision', 'recuperacion', 'opcional', 'todos', 'familia'];
const ACENTOS = { maria: 'María', ines: 'Inés', angela: 'Ángela', monica: 'Mónica', sofia: 'Sofía', ruben: 'Rubén', jose: 'José', ivan: 'Iván' };

function doGet() {
  return ContentService.createTextOutput('no');
}

function doPost(e) {
  try {
    const cuerpo = (e && e.postData && e.postData.contents) || '';
    if (cuerpo.length > MAX_CUERPO) return respuesta_({ ok: false });
    let datos;
    try { datos = JSON.parse(cuerpo); } catch (err) { return respuesta_({ ok: false }); }
    const clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
    if (!clave || !datos || typeof datos.clave !== 'string' || !igualesSeguro_(datos.clave, clave)) {
      Utilities.sleep(1000);
      return respuesta_({ ok: false });
    }
    const semana = semana_();
    return respuesta_(datos.v === 2 ? semana : comoV1_(semana));
  } catch (err) {
    console.error(err);
    return respuesta_({ ok: false, error: 'interno' });
  }
}

/* ---------- Agenda de la semana ---------- */

function semana_() {
  const hoy = fecha_(new Date());
  const cache = CacheService.getScriptCache();
  const enCache = cache.get('semana3-' + hoy);
  let datos;
  if (enCache) {
    datos = JSON.parse(enCache);
  } else {
    datos = leerCalendarios_(hoy);
    try { cache.put('semana3-' + hoy, JSON.stringify(datos), 60); } catch (err) { console.warn('Sin caché: ' + err.message); }
  }
  return paraLaTablet_(datos, Date.now());
}

// Uso interno (con horas). Nunca se devuelve tal cual: ver paraLaTablet_.
function leerCalendarios_(hoy) {
  const dias = [];
  for (let i = 0; i <= DIAS_CUENTA_ATRAS; i++) {
    const d = sumarDias_(hoy, i);
    dias.push({ d, ini: medianoche_(d).getTime(), fin: medianoche_(sumarDias_(d, 1)).getTime(), irati: [], julen: [] });
  }
  Object.keys(CALENDARIOS).forEach((nino) => {
    const idCalendario = PropertiesService.getScriptProperties().getProperty(CALENDARIOS[nino]);
    const cal = idCalendario ? CalendarApp.getCalendarById(idCalendario) : null;
    if (!cal) throw new Error('Calendario no disponible: ' + nino);
    cal.getEvents(new Date(dias[0].ini), new Date(dias[dias.length - 1].fin)).forEach((ev) => {
      if (ev.getMyStatus && ev.getMyStatus() === CalendarApp.GuestStatus.NO) return;
      const ini = ev.getStartTime().getTime();
      const fin = Math.max(ev.getEndTime().getTime(), ini + 1);
      const todoElDia = ev.isAllDayEvent();
      const hora = Number(Utilities.formatDate(new Date(ini), ZONA, 'H'));
      const cosas = cosas_(ev.getTitle(), ev.getDescription());
      dias.forEach((dia) => {
        if (ini >= dia.fin || fin <= dia.ini) return;
        cosas.forEach((c, k) => {
          const t = c.llevar ? 'mochila' : (todoElDia || ini < dia.ini) ? 'dia'
            : hora >= HORA_NOCHE ? 'noche' : hora >= HORA_TARDE ? 'tarde' : 'manana';
          dia[nino].push({ i: id_(ev.getId() + '|' + dia.d + '|' + ini + '|' + k), p: c.p, n: c.n, t, ini, fin });
        });
      });
    });
  });
  ponerCole_(dias);
  const orden = { mochila: 0, dia: 1, manana: 2, tarde: 2, noche: 2 };
  dias.forEach((dia) => Object.keys(CALENDARIOS).forEach((nino) => {
    dia[nino] = dia[nino].sort((a, b) => (orden[a.t] - orden[b.t]) || (a.ini - b.ini) || (b.fin - a.fin)).slice(0, MAX_CITAS);
  }));
  return { hoy, dias };
}

// Hay cole de lunes a viernes, salvo los días con «No hay cole» en el calendario de la familia
// (o «vacaciones», «festivo»… en el del niño). Si no se puede leer el de la familia, no se dice nada del cole.
function ponerCole_(dias) {
  const id = PropertiesService.getScriptProperties().getProperty(CAL_FAMILIA);
  const cal = id ? CalendarApp.getCalendarById(id) : null;
  if (!cal) { console.warn('Calendario de la familia no disponible: no se muestran los días de cole'); return; }
  const sinCole = cal.getEvents(new Date(dias[0].ini), new Date(dias[dias.length - 1].fin))
    .filter((ev) => /\bno hay cole\b/.test(plano_(ev.getTitle())))
    .map((ev) => (ev.isAllDayEvent()
      ? { ini: ev.getAllDayStartDate().getTime(), fin: ev.getAllDayEndDate().getTime() }
      : { ini: ev.getStartTime().getTime(), fin: ev.getEndTime().getTime() }));
  dias.forEach((dia) => {
    const semana = new Date(dia.d + 'T12:00:00Z').getUTCDay();
    const entrada = Utilities.parseDate(dia.d + ' ' + HORA_ENTRADA + ':00:00', ZONA, 'yyyy-MM-dd H:mm:ss').getTime();
    const salida = Utilities.parseDate(dia.d + ' ' + HORA_SALIDA + ':00:00', ZONA, 'yyyy-MM-dd H:mm:ss').getTime();
    const abierto = semana >= 1 && semana <= 5 && !sinCole.some((x) => x.ini < salida && x.fin > entrada);
    dia.cole = {};
    Object.keys(CALENDARIOS).forEach((nino) => {
      const hay = abierto && !dia[nino].some((c) => c.p === 'libre' && c.t === 'dia');
      dia.cole[nino] = hay;
      if (hay && !dia[nino].some((c) => c.p === 'cole' && c.t !== 'mochila')) {
        dia[nino].push({ i: id_('cole|' + nino + '|' + dia.d), p: 'cole', n: '', t: 'manana', ini: entrada, fin: salida });
      }
    });
  });
}

// Solo se envía a la tablet: identificador opaco, pictograma, parte del día y estado (0 falta, 1 ahora, 2 ya pasó). Sin horas.
function paraLaTablet_(datos, ahora) {
  const ninos = Object.keys(CALENDARIOS);
  const salida = { ok: true, v: 2, dia: datos.hoy, dias: [], pronto: {} };
  datos.dias.slice(0, DIAS_AGENDA).forEach((dia) => {
    const o = { d: dia.d };
    if (dia.cole) o.cole = { irati: dia.cole.irati, julen: dia.cole.julen };
    ninos.forEach((nino) => {
      o[nino] = dia[nino].map((c) => {
        let e = 0;
        if (c.t === 'mochila') e = ahora >= dia.ini + HORA_MOCHILA * 3600000 ? 2 : 0;
        else if (c.t !== 'dia') e = c.fin <= ahora ? 2 : c.ini <= ahora ? 1 : 0;
        const x = { i: c.i, p: c.p, t: c.t, e };
        if (c.n) x.n = c.n;
        return x;
      });
    });
    salida.dias.push(o);
  });
  ninos.forEach((nino) => {
    for (let k = 1; k < datos.dias.length; k++) {
      const c = datos.dias[k][nino].find((x) => x.t !== 'mochila' && ESPECIALES.includes(x.p));
      if (c) { salida.pronto[nino] = { p: c.p, noches: k }; break; }
    }
  });
  return salida;
}

// La primera versión de la web solo sabe pintar el día de hoy.
function comoV1_(semana) {
  const ninos = {};
  Object.keys(CALENDARIOS).forEach((nino) => {
    ninos[nino] = semana.dias[0][nino].map((c) => {
      const o = { p: PICTOS_V1.includes(c.p) ? c.p : 'especial', hecho: c.e === 2 };
      if (c.n) o.n = c.n;
      return o;
    });
  });
  return { ok: true, dia: semana.dia, ninos };
}

/* ---------- De la cita al pictograma ---------- */

// Una cita puede dar dos dibujos: «Visita de Papá Noel — llevar jersey navideño» = Papá Noel + jersey en la mochila.
function cosas_(titulo, descripcion) {
  const t = String(titulo || '');
  const forzado = forzado_(t + ' ' + String(descripcion || ''));
  if (forzado) return [{ p: forzado, n: nombre_(t, forzado), llevar: /\bllevar\b/.test(plano_(t)) }];
  const partes = /\bllevar\b/.test(plano_(t)) ? t.split(/\s+[—–-]\s+|\s*;\s*/).filter((x) => x.trim()) : [t];
  return partes.slice(0, 3).map((parte) => {
    const x = plano_(parte);
    if (/\bllevar\b/.test(x)) return { p: primera_(REGLAS_LLEVAR, x) || 'mochila', n: '', llevar: true };
    let p = primera_(REGLAS, x);
    if (!p) {
      console.log('Cita sin pictograma: ' + parte);   // para ampliar las reglas (solo lo ve el propietario)
      p = 'especial';
    }
    return { p, n: nombre_(parte, p), llevar: false };
  });
}

function forzado_(texto) {
  const m = plano_(texto).match(/(?:^|[\s>])#([a-z]{3,20})\b/);
  return m && CONOCIDOS.includes(m[1]) ? m[1] : '';
}

function primera_(reglas, texto) {
  for (const [re, p] of reglas) if (re.test(texto)) return p;
  return '';
}

function plano_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function nombre_(titulo, p) {
  if (!CON_PERSONA.includes(p)) return '';
  const m = String(titulo || '').match(/\(([^)]{2,30})\)/);
  if (!m) return '';
  const nombre = plano_(m[1]).trim();
  if (!/^[a-z ]{2,20}$/.test(nombre) || NO_SON_NOMBRES.includes(nombre)) return '';
  return nombre.split(/\s+/).map((x) => ACENTOS[x] || (x.charAt(0).toUpperCase() + x.slice(1))).join(' ');
}

/* ---------- Utilidades ---------- */

function fecha_(d) { return Utilities.formatDate(d, ZONA, 'yyyy-MM-dd'); }

function medianoche_(dia) { return Utilities.parseDate(dia + ' 00:00:00', ZONA, 'yyyy-MM-dd HH:mm:ss'); }

function sumarDias_(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

// Identificador opaco y estable, para que la tablet recuerde qué se ha marcado sin conocer la cita.
function id_(texto) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto).slice(0, 8)
    .map((b) => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function igualesSeguro_(a, b) {
  const ha = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, a);
  const hb = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, b);
  let dif = 0;
  for (let i = 0; i < ha.length; i++) dif |= ha[i] ^ hb[i];
  return dif === 0;
}

function respuesta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Ejecutar UNA vez a mano: crea la clave y la escribe en el registro (solo la ve el propietario). Si se repite, la anterior deja de valer. */
function generarClave() {
  const bytes = [];
  for (let i = 0; i < 4; i++) bytes.push(...Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()));
  const clave = Utilities.base64EncodeWebSafe(bytes).replace(/[^A-Za-z0-9]/g, '').slice(0, 64);
  PropertiesService.getScriptProperties().setProperty('CLAVE', clave);
  console.log('Enlace para la tablet (no lo compartas): https://clbrs.github.io/agenda-pictos/#clave=' + clave);
}

/** Prueba: muestra en el registro la semana tal como la recibe la tablet. */
function probar() {
  console.log(JSON.stringify(semana_()));
}
