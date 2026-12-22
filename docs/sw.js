const CACHE = "lista-v6";
const ARCHIVOS = ["./", "estilos.css?v=6", "config.js?v=6", "catalogo.js?v=6", "diccionario.js?v=6", "medicamentos.js?v=6", "clasificar.js?v=6", "app.js?v=6", "baloo.woff2", "manifest.webmanifest", "icono-192.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("lista-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Primero la red, para recibir mejoras; si no hay señal, la copia guardada.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copia))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("./"))));
});
