/* SystemOdont — guarda SÓ a página "Sem conexão" (offline.html).
   Quando alguém abre o site sem internet, ela aparece no lugar do
   dinossauro do navegador. Todo o resto vem sempre da internet. */
const CACHE = "systemodont-offline-v1";
const PAGINA = "/offline.html";

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(PAGINA, { cache: "reload" }))));
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((nome) => nome !== CACHE).map((nome) => caches.delete(nome))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  if (evento.request.mode !== "navigate") return; // só abertura de página
  evento.respondWith(
    fetch(evento.request).catch(() => caches.open(CACHE).then((cache) => cache.match(PAGINA))),
  );
});
