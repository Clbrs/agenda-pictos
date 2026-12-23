/* Service worker: la agenda se abre sin conexión. La agenda en sí (Apps Script) nunca se guarda aquí. */
'use strict';
const VERSION = 'agenda-pictos-v3';
const PICTOS = ['abuelos','amigos','aro','bailar','biblioteca','bici','cabalgata','campana','carnaval','casa','chocolate','churros','cine',
  'circo','coche','cole','compost','comprar','cumple_nina','cumple_nino','dentista','excursion','festival','fiesta','foto',
  'fruta','futbol','gorro','gotas','granja','gusanitos','hablar','ingles','jarabe','jersey','jugar','libro',
  'mae','medico','mochila','montana','museo','musica','navidad','nieve','ojo','otorrino','papanoel','parque',
  'pelo_nina','pelo_nino','pintar','piscina','playa','regalo','restaurante','reunion','reyes','robot','saltar','uvas',
  'zoo'].map((n) => 'pictos/' + n + '.png');
const FICHEROS = ['./', 'index.html', 'estilos.css?v=3', 'app.js?v=3', 'manifest.webmanifest', 'iconos/icono-192.png', 'iconos/icono-512.png',
  'fuentes/fredoka-latin-500-normal.woff2', 'fuentes/fredoka-latin-700-normal.woff2', ...PICTOS];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHEROS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;   // el Apps Script va siempre a la red
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok) { const c = r.clone(); caches.open(VERSION).then((x) => x.put('index.html', c)); }
      return r;
    }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
