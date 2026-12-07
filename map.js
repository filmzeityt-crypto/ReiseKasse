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
  var lastView = {};      // id -> { c: [lat, lng], z } — Ansicht über Neuzeichnen hinweg merken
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

  /* ---- Ortsverzeichnis Neuseeland (GeoNames, CC-BY 4.0 + Touristenziele) ---- */
  var places = null, placesP = null, placeKeys = null;
  function normPlace(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
  }
  function loadPlaces() {
    if (places) return Promise.resolve(places);
    if (placesP) return placesP;
    placesP = fetch(BASE + "vendor/geo/nz-places.json").then(function (r) { return r.json(); }).then(function (p) {
      places = p;
      placeKeys = Object.keys(p).filter(function (k) { return k.length >= 4; }).sort(function (a, b) { return b.length - a.length; });
      return p;
    }).catch(function (e) { placesP = null; throw e; });
    return placesP;
  }
  // Findet einen bekannten Ort im Text ("Countdown Queenstown", "12 Gorge Rd, Queenstown") → { name, lat, lng }
  // Stadtteile und Einkaufszentren, die auf Bons statt der Stadt stehen → Stadt
  var SUBURBS = {
    auckland: ["mount roskill", "mt roskill", "roskill", "mount eden", "mount albert", "mount wellington", "newmarket", "parnell", "remuera", "onehunga", "penrose", "ellerslie",
      "sylvia park", "st lukes", "glen innes", "panmure", "otahuhu", "manukau", "botany", "east tamaki", "howick", "pakuranga", "henderson", "new lynn", "lynnmall", "westgate",
      "glenfield", "wairau", "northcote", "birkenhead", "milford", "devonport", "grey lynn", "kingsland", "sandringham", "avondale", "blockhouse bay", "lynfield", "three kings",
      "royal oak", "epsom", "greenlane", "mangere", "papatoetoe", "flat bush", "te atatu", "massey", "hobsonville", "silverdale", "browns bay", "britomart", "wynyard", "k road",
      "karangahape", "queen st", "albany", "takapuna", "ponsonby", "papakura"],
    wellington: ["te aro", "kilbirnie", "johnsonville", "karori", "miramar", "newtown", "lambton quay", "courtenay place", "thorndon", "tawa", "kelburn"],
    christchurch: ["riccarton", "hornby", "papanui", "northlands", "merivale", "sydenham", "addington", "shirley", "the palms", "eastgate", "barrington", "bush inn", "sockburn", "linwood", "sumner", "halswell"],
    hamilton: ["te rapa", "frankton", "chartwell", "the base", "rototuna", "hillcrest"],
    tauranga: ["papamoa", "bayfair", "greerton", "bethlehem", "mount maunganui", "mt maunganui"],
    dunedin: ["mosgiel", "meridian mall", "south dunedin", "andersons bay"],
    queenstown: ["frankton", "remarkables park", "five mile", "arrowtown"]
  };
  var SUB_LIST = [];
  Object.keys(SUBURBS).forEach(function (c) { SUBURBS[c].forEach(function (sb) { SUB_LIST.push([sb, c]); }); });
  SUB_LIST.sort(function (a, b) { return b[0].length - a[0].length; });
  // Größere Orte: auch mit einem Lesefehler erkennen ("Aucklend", "Queenstovn")
  var BIG = ["auckland", "wellington", "christchurch", "hamilton", "tauranga", "dunedin", "queenstown", "rotorua", "napier", "hastings", "nelson", "taupo",
    "whangarei", "invercargill", "palmerston north", "new plymouth", "gisborne", "wanaka", "blenheim", "timaru", "greymouth", "kaikoura", "picton", "te anau", "paihia", "hokitika", "whanganui", "masterton", "oamaru", "westport"];
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var best = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function hit(k, sub) { var d = places[k]; return d ? { key: k, lat: d[0], lng: d[1], suburb: sub || "" } : null; }

  // Eigene Orte (vom Nutzer auf der Karte gesetzt), nachgeschlagene Orte (OpenStreetMap) und bekannte Arbeitsorte
  // Terrakiwi / Prokiwi: große Kiwi-Packhäuser/Plantagen-Betriebe bei Te Puke — genaue Stelle unbekannt, daher Te Puke
  // Arbeitsorte (ungefähr): Terrakiwi/Prokiwi/Pieters — Kiwi-Region Te Puke (keine Adresse gefunden; Pieters lag zeitlich
  // zwischen Prokiwi und Terrakiwi). Deep Creek Fruits: Kirschplantage am Lindis River, Deep Creek Road bei Tarras (Central Otago).
  var WORK_PLACES = {
    "terrakiwi": { lat: -37.778, lng: 176.33, near: "Te Puke" }, "terra kiwi": { lat: -37.778, lng: 176.33, near: "Te Puke" },
    "prokiwi": { lat: -37.778, lng: 176.33, near: "Te Puke" }, "pro kiwi": { lat: -37.778, lng: 176.33, near: "Te Puke" },
    "pieters horticulture": { lat: -37.778, lng: 176.33, near: "Te Puke" },
    "deep creek fruits": { lat: -44.833, lng: 169.417, near: "Tarras" }, "deep creek": { lat: -44.833, lng: 169.417, near: "Tarras" }, "dcf": { lat: -44.833, lng: 169.417, near: "Tarras" }
  };
  // Kein Ort: Ort-Spalte für Notizen benutzt
  var NOT_A_PLACE = /^(arbeitslos|zuhause|home|unterwegs|krank|frei|ruhetag|-|–|\?)\b|arbeitslos/i;
  function normKey(t) { return normPlace(t).replace(/[^a-z0-9' -]/g, " ").replace(/\s+/g, " ").trim(); }
  function userPlace(text) {
    var R = window.Reisekasse; if (!R || !R.getSettings) return null;
    var st = R.getSettings(), k = normKey(text);
    var own = st.placeAliases || {}, gc = st.geoCache || {};
    if (own[k]) return { key: k, lat: own[k][0], lng: own[k][1], own: true, label: text };
    for (var name in own) if (name.length >= 4 && (" " + k + " ").indexOf(" " + name + " ") !== -1) return { key: name, lat: own[name][0], lng: own[name][1], own: true, label: name };
    if (gc[k] && gc[k].length === 2) return { key: k, lat: gc[k][0], lng: gc[k][1], looked: true, label: text };
    return null;
  }
  function findPlace(text) {
    if (!places || !text) return null;
    var up = userPlace(text);
    if (up) return up;
    var kk = normKey(text);
    var wkeys = Object.keys(WORK_PLACES).sort(function (a, b) { return b.length - a.length; });
    for (var w = 0; w < wkeys.length; w++) { var wp = wkeys[w]; if ((" " + kk + " ").indexOf(" " + wp + " ") !== -1) return { key: WORK_PLACES[wp].near.toLowerCase(), lat: WORK_PLACES[wp].lat, lng: WORK_PLACES[wp].lng, work: wp, near: WORK_PLACES[wp].near }; }
    var t = " " + normPlace(text).replace(/[^a-z0-9' -]/g, " ").replace(/\s+/g, " ") + " ";
    if (places[t.trim()]) return hit(t.trim());
    var tm = t.replace(/ mt /g, " mount ");
    var found = null;
    for (var i = 0; i < placeKeys.length; i++) {
      var k = placeKeys[i];
      if (t.indexOf(" " + k + " ") !== -1 || tm.indexOf(" " + k + " ") !== -1) { found = k; break; }
    }
    // Stadtteil → Stadt ("Mt Roskill, Auckland" bleibt "Mt Roskill, Auckland", nicht nur "Auckland")
    for (var s = 0; s < SUB_LIST.length; s++) {
      if (t.indexOf(" " + SUB_LIST[s][0] + " ") !== -1 && (!found || found === SUB_LIST[s][1])) return hit(SUB_LIST[s][1], SUB_LIST[s][0]);
    }
    if (found) return hit(found);
    // Lesefehler: Wort(e) mit höchstens 1 (ab 8 Buchstaben 2) falschen Zeichen
    var words = t.trim().split(" ");
    for (var b = 0; b < BIG.length; b++) {
      var name = BIG[b], n = name.split(" ").length, max = name.length >= 8 ? 2 : 1;
      if (name.length < 5) continue;
      for (var w = 0; w + n <= words.length; w++) {
        var cand = words.slice(w, w + n).join(" ");
        if (Math.abs(cand.length - name.length) <= max && cand[0] === name[0] && lev(cand, name, max) <= max) return hit(name);
      }
    }
    return null;
  }
  function titleCase(k) { return k.replace(/(^|[\s-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); }

  function loadGeo() {
    if (geoP) return geoP;
    geoP = Promise.all([
      fetch(BASE + "vendor/geo/world-land.json").then(function (r) { return r.json(); }),
      loadPlaces().catch(function () { return null; }),
      fetch(BASE + "vendor/geo/nz.json").then(function (r) { return r.json(); })
    ]).then(function (res) {
      var world = res[0], nz = res[2];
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
      var pos = e.geo && e.geo.length === 2 ? e.geo : null;
      if (!pos) { var f = findPlace(e.place); if (f) pos = [f.lat, f.lng]; }
      if (!pos) return;
      var key = pos[0].toFixed(3) + "," + pos[1].toFixed(3);
      if (!by[key]) { by[key] = { lat: 0, lng: 0, n: 0, total: 0, entries: [], first: e.date, place: "" }; list.push(by[key]); }
      var g = by[key];
      g.lat += pos[0]; g.lng += pos[1]; g.n++;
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
      (g.n > 1 ? '<b class="mk-n">' + g.n + "</b>" : "") +
      '<b class="mk-amt">' + shortMoney(g.total) + "</b></span>";
    return L.divIcon({ className: "mk-wrap", html: html, iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2] });
  }

  function shortMoney(v) {
    var R = window.Reisekasse, base = R.getState().trip.baseCurrency;
    var loc = window.TripCashI18n ? window.TripCashI18n.locale() : "de-DE";
    try { return new Intl.NumberFormat(loc, { style: "currency", currency: base, maximumFractionDigits: v < 100 ? 2 : 0, minimumFractionDigits: v < 100 ? 2 : 0 }).format(v); }
    catch (e) { return Math.round(v) + " " + base; }
  }

  function popupHtml(g) {
    var R = window.Reisekasse, K = window.TripCashKit;
    var rows = g.entries.map(function (e, i) {
      return '<div class="mp-row' + (i >= 6 ? " mp-x" : "") + '"><i style="background:' + R.catColor(e.category) + '"></i><span' + (e.note ? ' translate="no"' : "") + ">" + esc(e.note || e.sub || R.catFor(e.category).label) +
        '<small>' + K.dDE(e.date) + "</small></span><b>" + K.money(e.amount, e.currency) + "</b></div>";
    }).join("");
    return '<div class="mp"><div class="mp-head"><b' + (g.place ? ' translate="no"' : "") + ">" + esc(g.place || "Ort") + "</b><span>" + g.n + (g.n === 1 ? " Ausgabe" : " Ausgaben") + " · " + K.money(g.total) + "</span></div>" +
      '<div class="mp-rows">' + rows + "</div>" + (g.entries.length > 6 ? '<button class="mp-more" type="button" onclick="event.stopPropagation();this.parentNode.classList.add(\'all\')">' + (K.isEn() ? "Show all " + g.entries.length : "Alle " + g.entries.length + " zeigen") + "</button>" : "") + "</div>";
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
      var trk = opts.track && opts.track.steps ? opts.track : null;
      var trkPts = trk ? (trk.pts && trk.pts.length > 1 ? trk.pts.map(function (p) { return [p[0], p[1]]; }) : trk.steps.map(function (x) { return [x.lat, x.lng]; })) : [];
      function fit() {
        if (opts.picker && opts.picker.lat != null) { map.setView([opts.picker.lat, opts.picker.lng], 13); return; }
        var all = pts.concat(trkPts);
        if (all.length === 1) { map.setView(all[0], 12); return; }
        if (all.length > 1) { map.fitBounds(L.latLngBounds(all), { padding: [40, 40], maxZoom: 14 }); return; }
        if (opts.fitTo === "nz") map.fitBounds([[-47.5, 166], [-34, 178.8]], { padding: [10, 10] });
        else map.setView([20, 10], 2);
      }
      var keep = opts.keepView && lastView[id];
      if (keep) map.setView(keep.c, keep.z, { animate: false }); else fit(); // Ausschnitt MUSS vor dem Hinzufügen von Linien/Flächen stehen

      // Offline-Grundkarte in eigener Ebene UNTER den Kacheln (tilePane = 200),
      // damit Straßen und Ortsnamen von OpenStreetMap sichtbar bleiben
      map.createPane("basePane");
      map.getPane("basePane").style.zIndex = 150;
      map.getPane("basePane").style.pointerEvents = "none";
      var baseRenderer = L.svg({ pane: "basePane", padding: 0.5 });
      L.geoJSON(geo.world, { pane: "basePane", renderer: baseRenderer, style: { className: "land", weight: 0.6 }, interactive: false }).addTo(map);
      L.geoJSON(geo.nz, { pane: "basePane", renderer: baseRenderer, style: { className: "land", weight: 0.8 }, interactive: false }).addTo(map);
      // Detail-Kacheln (online; offline aus dem Cache, sonst transparent)
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, maxNativeZoom: 19, className: "osm", crossOrigin: true,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        errorTileUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
      }).addTo(map);

      // Polarsteps-Route: echte GPS-Spur (türkis) + Steps als kleine Punkte
      if (trkPts.length > 1) {
        L.polyline(trkPts, { className: "trk-casing", weight: 6, interactive: false }).addTo(map);
        L.polyline(trkPts, { className: "trk-line", weight: 3, interactive: false }).addTo(map);
      }
      if (trk) trk.steps.forEach(function (x) {
        var cm = L.circleMarker([x.lat, x.lng], { radius: 4, className: "trk-step", interactive: interactive });
        if (interactive) cm.bindTooltip(esc(x.n || "") + " · " + window.TripCashKit.dDE(x.d), { direction: "top", className: "trk-tip" });
        cm.addTo(map);
      });
      // Route: dunkle Kontur + gelbe gestrichelte Linie (aus den Ausgaben; bei Polarsteps-Route nur dezent)
      if (pts.length > 1 && !trkPts.length) {
        L.polyline(pts, { className: "route-casing", weight: 6, interactive: false }).addTo(map);
        L.polyline(pts, { className: "route-line", weight: 3, dashArray: "2 8", interactive: false }).addTo(map);
      }
      // Heatmap: weiche Kreise, Größe und Farbe nach Betrag (mehrere übereinander = heißer)
      if (opts.heat && groups.length) {
        var hmax = Math.max.apply(null, groups.map(function (g) { return g.total; }).concat([1]));
        groups.slice().sort(function (a, b) { return a.total - b.total; }).forEach(function (g) {
          var f = Math.sqrt(g.total / hmax);
          var col = f > 0.75 ? "#d7263d" : f > 0.5 ? "#f46036" : f > 0.3 ? "#f9a03f" : "#ffc629";
          [3, 2, 1].forEach(function (ring) {
            var cm = L.circleMarker([g.lat, g.lng], { radius: (14 + 46 * f) * ring / 2, stroke: false, fillColor: col, fillOpacity: ring === 1 ? 0.5 : ring === 2 ? 0.22 : 0.1, interactive: interactive && ring === 1, className: "heat" }).addTo(map);
            // Kern antippbar: gleiche Liste wie bei den Markierungen
            if (interactive && ring === 1) cm.bindPopup(popupHtml(g), { className: "mpop", maxWidth: 280, minWidth: 220, autoPanPadding: [20, 80] });
          });
        });
      }
      groups.forEach(function (g) {
        if (opts.heat) return; // Heatmap: keine Markierungen, die Flecken sprechen für sich
        var m = L.marker([g.lat, g.lng], { icon: markerIcon(L, g, maxTotal), keyboard: interactive, riseOnHover: true, opacity: opts.heat ? 0.9 : 1 }).addTo(map);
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
      setTimeout(function () {
        if (!maps[id] || maps[id].map !== map) return;
        map.invalidateSize();
        if (!keep) fit();
      }, 80);
      return maps[id];
    });
  }

  function destroy(id) {
    if (id == null) { Object.keys(maps).forEach(destroy); return; }
    if (maps[id]) {
      try { var c = maps[id].map.getCenter(); lastView[id] = { c: [c.lat, c.lng], z: maps[id].map.getZoom() }; } catch (e) {}
      try { maps[id].map.remove(); } catch (e) {}
      delete maps[id];
    }
  }

  // Einfache Punktkarte (z. B. Campingplätze): Emoji-Markierungen mit Popup, „Du“-Punkt in der Mitte
  function mountPoints(id, el, opts) {
    opts = opts || {};
    destroy(id);
    return Promise.all([loadLib(), loadGeo()]).then(function (res) {
      var L = res[0], geo = res[1];
      if (!el.isConnected) return null;
      var map = L.map(el, { zoomControl: true, attributionControl: true, minZoom: 4, maxZoom: 18, zoomSnap: 0.5, tap: false });
      map.attributionControl.setPrefix(false);
      map.createPane("basePane"); map.getPane("basePane").style.zIndex = 150; map.getPane("basePane").style.pointerEvents = "none";
      var rr = L.svg({ pane: "basePane", padding: 0.5 });
      L.geoJSON(geo.nz, { pane: "basePane", renderer: rr, style: { className: "land", weight: 0.8 }, interactive: false }).addTo(map);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, className: "osm", crossOrigin: true,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        errorTileUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" }).addTo(map);
      var pts = [];
      (opts.points || []).forEach(function (p) {
        var ic = L.divIcon({ className: "mk-wrap", html: '<span class="cmk ' + (p.cls || "") + '">' + (p.emoji || "•") + "</span>", iconSize: [30, 30], iconAnchor: [15, 15] });
        var m = L.marker([p.lat, p.lng], { icon: ic }).addTo(map);
        if (p.html) m.bindPopup(p.html, { className: "mpop", maxWidth: 260, minWidth: 180, autoPanPadding: [20, 60] });
        pts.push([p.lat, p.lng]);
      });
      if (opts.center) {
        L.circleMarker([opts.center.lat, opts.center.lng], { radius: 8, color: "#fff", weight: 3, fillColor: "#3d7fd6", fillOpacity: 1 }).addTo(map).bindPopup(esc(opts.center.label || ""));
        pts.push([opts.center.lat, opts.center.lng]);
      }
      function fit() {
        if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 13 });
        else if (pts.length) map.setView(pts[0], 11);
        else map.fitBounds([[-47.5, 166], [-34, 178.8]]);
      }
      fit();
      maps[id] = { map: map, fit: fit, count: pts.length };
      setTimeout(function () { if (maps[id] && maps[id].map === map) { map.invalidateSize(); fit(); } }, 80);
      return maps[id];
    });
  }

  window.TripCashMap = {
    mountPoints: mountPoints,
    mount: mount,
    destroy: destroy,
    get: function (id) { return maps[id] || null; },
    forget: function (id) { delete lastView[id]; },
    zoom: function (id, d) { var m = maps[id]; if (m) m.map.setZoom(m.map.getZoom() + d); },
    fit: function (id) { var m = maps[id]; if (m) m.fit(); },
    locate: function (id) {
      var m = maps[id];
      if (!m || !navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(function (p) { m.map.setView([p.coords.latitude, p.coords.longitude], 15); }, function () {}, { timeout: 8000 });
    },
    preload: function () { return Promise.all([loadLib(), loadGeo()]).catch(function () {}); },
    loadPlaces: loadPlaces,
    findPlace: findPlace,
    placeName: function (text) {
      var f = findPlace(text);
      if (!f) return "";
      return f.suburb ? titleCase(f.suburb.replace(/^mount /, "mt ")).replace(/^Mt /, "Mt ") + ", " + titleCase(f.key) : titleCase(f.key);
    },
    hasPosition: function (e) { return !!((e.geo && e.geo.length === 2) || findPlace(e.place)); },
    normKey: function (t) { return normKey(t); },
    isNotAPlace: function (t) { return NOT_A_PLACE.test(String(t || "").trim()); },
    // Orte aus den Einträgen, die (noch) keine Position haben — mit Anzahl
    unknownPlaces: function (entries) {
      var c = {}, label = {};
      (entries || []).forEach(function (e) {
        if (!e.place || (e.geo && e.geo.length === 2) || NOT_A_PLACE.test(e.place) || findPlace(e.place)) return;
        var k = normKey(e.place); if (!k) return;
        c[k] = (c[k] || 0) + 1; label[k] = label[k] || e.place;
      });
      return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).map(function (k) { return { key: k, label: label[k], n: c[k] }; });
    },
    // Wird bei Terrakiwi/Prokiwi nur ungefähr (Te Puke) angezeigt?
    approxWork: function (text) { var f = places && findPlace(text); return f && f.work ? f.near : ""; }
  };
})();
