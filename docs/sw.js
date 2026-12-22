const CACHE = "lista-v5";
const ARCHIVOS = ["./", "estilos.css?v=5", "config.js?v=5", "catalogo.js?v=5", "diccionario.js?v=5", "medicamentos.js?v=5", "clasificar.js?v=5", "app.js?v=5", "baloo.woff2", "manifest.webmanifest", "icono-192.png"];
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
