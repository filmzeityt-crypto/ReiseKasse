// TripCash — Offline-Cache. Bei Änderungen an den App-Dateien CACHE_NAME
// hochzählen, damit Geräte die neue Version laden statt einer alten Kopie.
var CACHE_NAME = "tripcash-cache-v77";
var CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./i18n.js",
  "./excel.js",
  "./scan.js",
  "./stats.js",
  "./ui.js",
  "./polarsteps.js",
  "./guides.js",
  "./share.js",
  "./manifest.json",
  "./news.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png",
  "./apple-touch-icon.png",
  "./icons/sc-today.png",
  "./icons/sc-add.png",
  "./icons/sc-fuel.png",
  "./icons/sc-km.png",
  "./vendor/xlsx.core.min.js",
  "./map.js",
  "./vendor/leaflet/leaflet.js",
  "./vendor/leaflet/leaflet.css",
  "./vendor/geo/world-land.json",
  "./vendor/geo/nz.json",
  "./vendor/geo/nz-places.json"
];
// Kartenkacheln, die man sich angesehen hat (für offline), max. ~3000 Stück
var TILE_CACHE = "tripcash-tiles-v1";
var TILE_MAX = 3000;
// Scanner-Dateien (~9 MB) liegen in einem eigenen Cache, der Updates überlebt
var OCR_CACHE = "tripcash-ocr-v2";
// Fotos für TripCash Wrapped (vendor/wrapped/) — nicht bei der Installation, sondern beim ersten Öffnen
// des Rückblicks geladen. Eigener Cache, der App-Updates überlebt. Neue Bilder → Nummer hochzählen.
var WRAP_CACHE = "tripcash-wrapped-v1";
var FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // cache: "reload" = am HTTP-Cache von GitHub Pages (bis 10 Min.) vorbei, immer frische Dateien
      return cache.addAll(CORE_ASSETS.map(function (u) { return new Request(u, { cache: "reload" }); }));
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME && k !== OCR_CACHE && k !== TILE_CACHE && k !== WRAP_CACHE; }).map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

var trimCount = 0;
function trimTiles(cache) {
  if (++trimCount % 50) return; // nur gelegentlich aufräumen
  cache.keys().then(function (keys) {
    var extra = keys.length - TILE_MAX;
    for (var i = 0; i < extra; i++) cache.delete(keys[i]);
  });
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  var sameOrigin = url.origin === self.location.origin;
  var isFont = FONT_HOSTS.indexOf(url.hostname) !== -1;

  // OpenStreetMap-Kacheln: erst Cache, sonst Netz (und merken)
  if (url.hostname === "tile.openstreetmap.org") {
    event.respondWith(
      caches.open(TILE_CACHE).then(function (cache) {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && (res.ok || res.type === "opaque")) {
              cache.put(req, res.clone()).then(function () { trimTiles(cache); });
            }
            return res;
          });
        });
      })
    );
    return;
  }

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

  // Wrapped-Fotos: einmal laden, dann immer aus dem eigenen Cache
  if (sameOrigin && url.pathname.indexOf("/vendor/wrapped/") !== -1) {
    event.respondWith(
      caches.open(WRAP_CACHE).then(function (cache) {
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || fetch(req).then(function (res) {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          });
        });
      })
    );
    return;
  }

  // App-Dateien (Seite, JS, CSS, Manifest): mit Internet immer die neueste Version,
  // offline aus dem Speicher. Große, unveränderliche Dateien (vendor/) weiter aus dem Speicher.
  var isAppFile = sameOrigin && (req.mode === "navigate" || /\/(index\.html)?$|\.(js|css|json)$/.test(url.pathname)) && url.pathname.indexOf("/vendor/") === -1;
  if (isAppFile) {
    event.respondWith(
      fetch(req, { cache: "no-cache" }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match("./index.html");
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
