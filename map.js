/* TripCash — Karte der Ausgaben.
   - Leaflet (vendor/leaflet), wird erst beim Öffnen geladen
   - Offline-Grundkarte: Küstenlinien der Welt (~11 km genau) und Neuseeland
     (~100 m genau) als GeoJSON — funktioniert komplett ohne Netz
   - Mit Internet: OpenStreetMap-Kacheln bis Straßenebene (Zoom 18), im
     TripCash-Look eingefärbt; angesehene Kacheln speichert der Service Worker
   - Marker = Piktogramm der Kategorie, Größe = Betrag; Einträge am selben Ort
     (~100 m) werden zusammengefasst; gestrichelte Linie = Route nach Datum */

(function () {
  "use strict";

  var BASE = (function () {
    var u = window.location.href.split("#")[0].split("?")[0];
    return u.slice(0, u.lastIndexOf("/") + 1);
  })();
  var libP = null, geoP = null;
  var maps = {};          // id -> { map, layers }
  var NZ_BOX = [165, -48, 179.5, -33.5];

  function loadLib() {
    if (window.L) return Promise.resolve(window.L);
    if (libP) return libP;
    libP = new Promise(function (resolve, reject) {
      var css = document.createElement("link");
      css.rel = "stylesheet"; css.href = BASE + "vendor/leaflet/leaflet.css";
      document.head.appendChild(css);
      var sc = document.createElement("script");
      sc.src = BASE + "vendor/leaflet/leaflet.js";
      sc.onload = function () { window.L ? resolve(window.L) : reject(new Error("no leaflet")); };
      sc.onerror = function () { libP = null; reject(new Error("leaflet load failed")); };
      document.head.appendChild(sc);
    });
    return libP;
  }

  function inBox(ring, box) {
    for (var i = 0; i < ring.length; i++) {
      var p = ring[i];
      if (p[0] < box[0] || p[0] > box[2] || p[1] < box[1] || p[1] > box[3]) return false;
    }
    return true;
  }

  function loadGeo() {
    if (geoP) return geoP;
    geoP = Promise.all([
      fetch(BASE + "vendor/geo/world-land.json").then(function (r) { return r.json(); }),
      fetch(BASE + "vendor/geo/nz.json").then(function (r) { return r.json(); })
    ]).then(function (res) {
      var world = res[0], nz = res[1];
      // Grobe Neuseeland-Umrisse aus der Weltkarte entfernen — die genauen liegen darüber
      world.features.forEach(function (f) {
        var g = f.geometry;
        if (g.type === "MultiPolygon") g.coordinates = g.coordinates.filter(function (poly) { return !inBox(poly[0], NZ_BOX); });
      });
      return { world: world, nz: nz };
    }).catch(function (e) { geoP = null; throw e; });
    return geoP;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Einträge mit Standort zu Orten (~100 m) zusammenfassen
  function groupEntries(entries) {
    var R = window.Reisekasse, by = {}, list = [];
    entries.forEach(function (e) {
      if (!e.geo || e.geo.length !== 2) return;
      var key = e.geo[0].toFixed(3) + "," + e.geo[1].toFixed(3);
      if (!by[key]) { by[key] = { lat: 0, lng: 0, n: 0, total: 0, entries: [], first: e.date, place: "" }; list.push(by[key]); }
      var g = by[key];
      g.lat += e.geo[0]; g.lng += e.geo[1]; g.n++;
      g.total += R.convertExpense(e);
      g.entries.push(e);
      if (e.date < g.first) g.first = e.date;
      if (!g.place && e.place) g.place = e.place;
    });
    list.forEach(function (g) {
      g.lat /= g.n; g.lng /= g.n;
      g.entries.sort(function (a, b) { return R.convertExpense(b) - R.convertExpense(a); });
      g.cat = g.entries[0].category;
    });
    list.sort(function (a, b) { return a.first < b.first ? -1 : a.first > b.first ? 1 : 0; });
    return list;
  }

  function markerIcon(L, g, maxTotal) {
    var R = window.Reisekasse, K = window.TripCashKit;
    var size = Math.round(30 + 16 * Math.sqrt(g.total / (maxTotal || 1)));
    var c = R.catFor(g.cat);
    var html = '<span class="mk" style="width:' + size + "px;height:" + size + "px;background:" + R.catColor(c.id) + '">' +
      K.icon(c.icon, Math.round(size * 0.52), "#fff") +
      (g.n > 1 ? '<b class="mk-n">' + g.n + "</b>" : "") + "</span>";
    return L.divIcon({ className: "mk-wrap", html: html, iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2] });
  }

  function popupHtml(g) {
    var R = window.Reisekasse, K = window.TripCashKit;
    var rows = g.entries.slice(0, 6).map(function (e) {
      return '<div class="mp-row"><i style="background:' + R.catColor(e.category) + '"></i><span' + (e.note ? ' translate="no"' : "") + ">" + esc(e.note || e.sub || R.catFor(e.category).label) +
        '<small>' + K.dDE(e.date) + "</small></span><b>" + K.money(e.amount, e.currency) + "</b></div>";
    }).join("");
    return '<div class="mp"><div class="mp-head"><b' + (g.place ? ' translate="no"' : "") + ">" + esc(g.place || "Ort") + "</b><span>" + g.n + (g.n === 1 ? " Ausgabe" : " Ausgaben") + " · " + K.money(g.total) + "</span></div>" +
      rows + (g.entries.length > 6 ? '<div class="mp-more">… und ' + (g.entries.length - 6) + " weitere</div>" : "") + "</div>";
  }

  /* opts: { entries, interactive, picker: {lat,lng,onPick}, fitTo: "nz" } */
  function mount(id, el, opts) {
    opts = opts || {};
    destroy(id);
    return Promise.all([loadLib(), loadGeo()]).then(function (res) {
      var L = res[0], geo = res[1];
      if (!el.isConnected) return null;
      var interactive = opts.interactive !== false;
      var map = L.map(el, {
        zoomControl: false, attributionControl: true, minZoom: 2, maxZoom: 18, zoomSnap: 0.5,
        worldCopyJump: true, dragging: interactive, touchZoom: interactive, scrollWheelZoom: interactive,
        doubleClickZoom: interactive, boxZoom: false, keyboard: interactive, tap: false
      });
      map.attributionControl.setPrefix(false);

      var groups = groupEntries(opts.entries || []);
      var maxTotal = Math.max.apply(null, groups.map(function (g) { return g.total; }).concat([1]));
      var pts = groups.map(function (g) { return [g.lat, g.lng]; });
      function fit() {
        if (opts.picker && opts.picker.lat != null) { map.setView([opts.picker.lat, opts.picker.lng], 13); return; }
        if (pts.length === 1) { map.setView(pts[0], 12); return; }
        if (pts.length > 1) { map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 14 }); return; }
        if (opts.fitTo === "nz") map.fitBounds([[-47.5, 166], [-34, 178.8]], { padding: [10, 10] });
        else map.setView([20, 10], 2);
      }
      fit(); // Ausschnitt MUSS vor dem Hinzufügen von Linien/Flächen stehen

      // Offline-Grundkarte
      L.geoJSON(geo.world, { style: { className: "land", weight: 0.6 }, interactive: false }).addTo(map);
      L.geoJSON(geo.nz, { style: { className: "land", weight: 0.8 }, interactive: false }).addTo(map);
      // Detail-Kacheln (online; offline aus dem Cache, sonst transparent)
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, maxNativeZoom: 19, className: "osm", crossOrigin: true,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        errorTileUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
      }).addTo(map);

      // Route: dunkle Kontur + gelbe gestrichelte Linie
      if (pts.length > 1) {
        L.polyline(pts, { className: "route-casing", weight: 6, interactive: false }).addTo(map);
        L.polyline(pts, { className: "route-line", weight: 3, dashArray: "2 8", interactive: false }).addTo(map);
      }
      groups.forEach(function (g) {
        var m = L.marker([g.lat, g.lng], { icon: markerIcon(L, g, maxTotal), keyboard: interactive, riseOnHover: true }).addTo(map);
        if (interactive) m.bindPopup(popupHtml(g), { className: "mpop", maxWidth: 280, minWidth: 220, autoPanPadding: [20, 80] });
      });

      // Ort wählen (für Einträge ohne GPS)
      var pick = null;
      if (opts.picker) {
        var pIcon = L.divIcon({ className: "mk-wrap", html: '<span class="mk mk-pick"></span>', iconSize: [28, 28], iconAnchor: [14, 28] });
        if (opts.picker.lat != null) pick = L.marker([opts.picker.lat, opts.picker.lng], { icon: pIcon }).addTo(map);
        map.on("click", function (ev) {
          if (pick) pick.setLatLng(ev.latlng); else pick = L.marker(ev.latlng, { icon: pIcon }).addTo(map);
          opts.picker.onPick(ev.latlng.lat, ev.latlng.lng);
        });
      }

      maps[id] = { map: map, fit: fit, count: groups.length };
      setTimeout(function () { map.invalidateSize(); fit(); }, 80);
      return maps[id];
    });
  }

  function destroy(id) {
    if (id == null) { Object.keys(maps).forEach(destroy); return; }
    if (maps[id]) { try { maps[id].map.remove(); } catch (e) {} delete maps[id]; }
  }

  window.TripCashMap = {
    mount: mount,
    destroy: destroy,
    get: function (id) { return maps[id] || null; },
    zoom: function (id, d) { var m = maps[id]; if (m) m.map.setZoom(m.map.getZoom() + d); },
    fit: function (id) { var m = maps[id]; if (m) m.fit(); },
    locate: function (id) {
      var m = maps[id];
      if (!m || !navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(function (p) { m.map.setView([p.coords.latitude, p.coords.longitude], 15); }, function () {}, { timeout: 8000 });
    },
    preload: function () { return Promise.all([loadLib(), loadGeo()]).catch(function () {}); }
  };
})();
