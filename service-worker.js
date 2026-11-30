// TripCash — Offline-Cache. Bei Änderungen an den App-Dateien CACHE_NAME
// hochzählen, damit Geräte die neue Version laden statt einer alten Kopie.
var CACHE_NAME = "tripcash-cache-v37";
var CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./excel.js",
  "./scan.js",
  "./stats.js",
  "./ui.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png",
  "./apple-touch-icon.png",
  "./vendor/xlsx.core.min.js"
];
// Scanner-Dateien (~9 MB) liegen in einem eigenen Cache, der Updates überlebt
var OCR_CACHE = "tripcash-ocr-v2";
var FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(CORE_ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME && k !== OCR_CACHE; }).map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  var sameOrigin = url.origin === self.location.origin;
  var isFont = FONT_HOSTS.indexOf(url.hostname) !== -1;

  // Wechselkurs-APIs u. Ä. nie cachen — die App speichert die Kurse selbst.
  if (!sameOrigin && !isFont) return;

  // Scanner: einmal laden, dann immer aus dem Cache
  if (sameOrigin && url.pathname.indexOf("/vendor/ocr/") !== -1) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          if (res && res.ok) { var c = res.clone(); caches.open(OCR_CACHE).then(function (cache) { cache.put(req, c); }); }
          return res;
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: sameOrigin }).then(function (cached) {
      var networkFetch = fetch(req)
        .then(function (response) {
          // Schriften kommen als "opaque" Antwort (Status 0) — trotzdem cachen
          if (response && (response.ok || (isFont && response.type === "opaque"))) {
            var copy = response.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
          }
          return response;
        })
        .catch(function () { return cached; });
      return cached || networkFetch;
    })
  );
});
