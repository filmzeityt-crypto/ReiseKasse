/* TripCash — Polarsteps-Import (v70).
   Liest den Datenexport von Polarsteps („Download my data“): entweder die ganze ZIP
   oder einzeln trip.json + locations.json aus dem Ordner der Reise.
   Gespeichert wird pro TripCash-Reise eine schlanke Route (state.track):
   Steps (Orte mit Datum) + ausgedünnte GPS-Punkte. Daraus: Route auf der Karte,
   Kosten pro Ort, GPS-Kilometer und fehlende Orte bei Ausgaben ergänzen. */

(function () {
  "use strict";
  var R = window.Reisekasse;
  function K() { return window.TripCashKit; }
  function en() { return K().isEn(); }
  function L(de, e) { return en() ? e : de; }

  var st = { busy: false, err: "", choose: null, done: null };

  /* ---------- Lesen ---------- */
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise(function (res, rej) {
      var sc = document.createElement("script");
      sc.src = "vendor/xlsx.core.min.js";
      sc.onload = function () { window.XLSX ? res(window.XLSX) : rej(new Error("xlsx")); };
      sc.onerror = function () { rej(new Error("xlsx")); };
      document.head.appendChild(sc);
    });
  }
  function readBuf(file) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(new Uint8Array(r.result)); };
      r.onerror = function () { rej(r.error || new Error("read")); };
      r.readAsArrayBuffer(file);
    });
  }
  function text(u8) { return new TextDecoder("utf-8").decode(u8); }
  function isZip(u8) { return u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4b; }

  // Bereich einer Datei lesen, ohne die ganze Datei in den Speicher zu holen
  function readSlice(file, start, end) { return readBuf(file.slice(start, end)); }
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 16777216; }
  function u64(b, o) { return u32(b, o) + u32(b, o + 4) * 4294967296; }
  function inflateRaw(u8) {
    if (typeof DecompressionStream === "undefined") return Promise.reject(new Error("no-inflate"));
    var ds = new DecompressionStream("deflate-raw");
    var out = new Blob([u8]).stream().pipeThrough(ds);
    return new Response(out).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  // ZIP gezielt lesen: Inhaltsverzeichnis am Ende → nur trip.json / locations.json entpacken.
  // So gehen auch Exporte mit vielen GB Fotos (inkl. ZIP64), ohne die Fotos anzufassen.
  function zipJson(file) {
    var size = file.size, tailLen = Math.min(size, 65557 + 20);
    return readSlice(file, size - tailLen, size).then(function (t) {
      var e = -1;
      for (var i = t.length - 22; i >= 0; i--) if (t[i] === 0x50 && t[i + 1] === 0x4b && t[i + 2] === 0x05 && t[i + 3] === 0x06) { e = i; break; }
      if (e < 0) throw new Error("zip-eocd");
      var cdSize = u32(t, e + 12), cdOff = u32(t, e + 16);
      var z64 = cdOff === 0xffffffff || cdSize === 0xffffffff || u16(t, e + 10) === 0xffff;
      var p = Promise.resolve();
      if (z64) {
        var loc = e - 20;
        if (loc < 0 || u32(t, loc) !== 0x07064b50) throw new Error("zip64-locator");
        var recOff = u64(t, loc + 8);
        p = readSlice(file, recOff, recOff + 56).then(function (r) {
          if (u32(r, 0) !== 0x06064b50) throw new Error("zip64-eocd");
          cdSize = u64(r, 40); cdOff = u64(r, 48);
        });
      }
      return p.then(function () { return readSlice(file, cdOff, cdOff + cdSize); });
    }).then(function (cd) {
      var want = [], o = 0;
      while (o + 46 <= cd.length && u32(cd, o) === 0x02014b50) {
        var method = u16(cd, o + 10), csz = u32(cd, o + 20), usz = u32(cd, o + 24);
        var nl = u16(cd, o + 28), xl = u16(cd, o + 30), cl = u16(cd, o + 32), lho = u32(cd, o + 42);
        var name = text(cd.subarray(o + 46, o + 46 + nl));
        // ZIP64-Zusatzfeld: echte Größen/Position, wo 0xFFFFFFFF steht
        var x = o + 46 + nl, xe = x + xl;
        while (x + 4 <= xe) {
          var id = u16(cd, x), len = u16(cd, x + 2), q = x + 4;
          if (id === 1) {
            if (usz === 0xffffffff) { usz = u64(cd, q); q += 8; }
            if (csz === 0xffffffff) { csz = u64(cd, q); q += 8; }
            if (lho === 0xffffffff) { lho = u64(cd, q); }
          }
          x += 4 + len;
        }
        var m = /(?:^|\/)(trip|locations)\.json$/i.exec(name);
        if (m && csz < 300 * 1048576) want.push({ name: name, kind: m[1].toLowerCase(), method: method, csz: csz, lho: lho });
        o += 46 + nl + xl + cl;
      }
      if (!want.length) return [];
      var out = [];
      return want.reduce(function (pp, w) {
        return pp.then(function () {
          return readSlice(file, w.lho, w.lho + 30).then(function (h) {
            if (u32(h, 0) !== 0x04034b50) return;
            var start = w.lho + 30 + u16(h, 26) + u16(h, 28);
            return readSlice(file, start, start + w.csz).then(function (raw) {
              return w.method === 0 ? raw : w.method === 8 ? inflateRaw(raw) : null;
            }).then(function (u8) {
              if (!u8) return;
              try { out.push({ folder: w.name.replace(/\/?[^\/]+$/, ""), kind: w.kind, json: JSON.parse(text(u8)) }); } catch (e) {}
            });
          });
        });
      }, Promise.resolve()).then(function () { return out; });
    });
  }

  // Alle Dateien → [{ folder, kind: "trip"|"locations", json }]
  function collectJson(files) {
    var out = [];
    return Array.prototype.reduce.call(files, function (p, f) {
      return p.then(function () {
        return readSlice(f, 0, 4).then(function (head) {
          if (isZip(head)) {
            // Erst gezielt lesen (schnell, auch bei vielen GB); klappt das nicht, kleine ZIPs komplett lesen
            return zipJson(f).catch(function () { return null; }).then(function (items) {
              if (items && items.length) { out.push.apply(out, items); return; }
              if (f.size > 400 * 1048576) throw new Error("zip-too-big");
              return readBuf(f).then(function (u8) {
                return loadXLSX().then(function (X) {
                  var z = X.CFB.read(u8, { type: "array" });
                  z.FullPaths.forEach(function (path, i) {
                    var m = /(?:^|\/)([^\/]*)\/?(trip|locations)\.json$/i.exec(path);
                    var fi = z.FileIndex[i];
                    if (!m || !fi || !fi.content || !fi.content.length) return;
                    try { out.push({ folder: path.replace(/\/?[^\/]+$/, ""), kind: m[2].toLowerCase(), json: JSON.parse(text(fi.content)) }); } catch (e) {}
                  });
                });
              });
            });
          }
          return readBuf(f).then(function (u8) {
            try {
              var j = JSON.parse(text(u8));
              var kind = j && (j.all_steps || j.steps) ? "trip" : j && (j.locations || Array.isArray(j)) ? "locations" : null;
              if (kind) out.push({ folder: "", kind: kind, json: j, file: f.name });
            } catch (e) {}
          });
        });
      });
    }, Promise.resolve()).then(function () { return out; });
  }

  function num(v) { var n = typeof v === "string" ? parseFloat(v) : v; return typeof n === "number" && isFinite(n) ? n : null; }
  function tsec(v) {
    if (v == null) return null;
    if (typeof v === "number") return v > 1e12 ? v / 1000 : v;
    var t = Date.parse(v); return isNaN(t) ? null : t / 1000;
  }
  function isoOf(sec) { return window.tcISO(new Date(sec * 1000)); }
  function hav(a, b) {
    var r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
  }

  function parseTrip(j) {
    var steps = (j.all_steps || j.steps || []).map(function (s) {
      var loc = s.location || {};
      var lat = num(loc.lat != null ? loc.lat : s.lat), lng = num(loc.lon != null ? loc.lon : loc.lng != null ? loc.lng : s.lon);
      var t = tsec(s.start_time != null ? s.start_time : s.creation_time != null ? s.creation_time : s.time);
      if (lat == null || lng == null || t == null) return null;
      var name = s.display_name || s.name || loc.name || loc.locality || loc.detail || "";
      return { n: String(name).trim().slice(0, 60), c: String(loc.country_code || loc.country || "").toUpperCase().slice(0, 2), lat: +lat.toFixed(5), lng: +lng.toFixed(5), t: Math.round(t), d: isoOf(t) };
    }).filter(Boolean).sort(function (a, b) { return a.t - b.t; });
    return { name: String(j.name || j.display_name || "Polarsteps").slice(0, 60), start: tsec(j.start_date), end: tsec(j.end_date), steps: steps };
  }
  function parseLocations(j) {
    var arr = Array.isArray(j) ? j : (j.locations || []);
    return arr.map(function (p) {
      var lat = num(p.lat), lng = num(p.lon != null ? p.lon : p.lng), t = tsec(p.time != null ? p.time : p.timestamp);
      return lat == null || lng == null || t == null ? null : [lat, lng, t];
    }).filter(Boolean).sort(function (a, b) { return a[2] - b[2]; });
  }
  // GPS-Punkte ausdünnen: neuer Punkt erst ab 300 m oder 2 h Abstand, höchstens ~4000
  // GPS-Spur detailliert behalten: Douglas-Peucker mit ~12 m Toleranz (Kurven/Serpentinen bleiben,
  // gerade Stücke werden ausgedünnt). Nur wenn es extrem viel ist, Toleranz schrittweise erhöhen.
  function simplify(pts, epsKm) {
    var n = pts.length; if (n < 3) return pts.slice();
    var lat0 = pts[0][0] * Math.PI / 180, kx = 111.32 * Math.cos(lat0), ky = 110.57;
    var keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
    var stack = [[0, n - 1]], e2 = epsKm * epsKm;
    while (stack.length) {
      var seg = stack.pop(), i0 = seg[0], i1 = seg[1];
      var ax = pts[i0][1] * kx, ay = pts[i0][0] * ky, bx = pts[i1][1] * kx, by = pts[i1][0] * ky;
      var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, best = -1, bd = 0;
      for (var i = i0 + 1; i < i1; i++) {
        var px = pts[i][1] * kx - ax, py = pts[i][0] * ky - ay, d;
        if (L2 === 0) d = px * px + py * py;
        else { var t = Math.max(0, Math.min(1, (px * dx + py * dy) / L2)), qx = px - t * dx, qy = py - t * dy; d = qx * qx + qy * qy; }
        if (d > bd) { bd = d; best = i; }
      }
      if (best > 0 && bd > e2) { keep[best] = 1; stack.push([i0, best], [best, i1]); }
    }
    var out = []; for (var j = 0; j < n; j++) if (keep[j]) out.push(pts[j]);
    return out;
  }
  function thin(pts) {
    // erst Stillstand weg (Punkte unter 15 m Abstand), dann Kurven-genau vereinfachen
    var dense = [], last = null;
    pts.forEach(function (p) { if (!last || hav(last, p) > 0.015 || p[2] - last[2] > 3 * 3600) { dense.push(p); last = p; } });
    var eps = 0.012, out = simplify(dense, eps);
    while (out.length > 25000 && eps < 1) { eps *= 1.6; out = simplify(dense, eps); }
    if (out.length > 25000) { var st2 = out.length / 25000, o2 = []; for (var i = 0; i < out.length; i += st2) o2.push(out[Math.floor(i)]); o2.push(out[out.length - 1]); out = o2; }
    return out.map(function (p) { return [+p[0].toFixed(5), +p[1].toFixed(5), Math.round(p[2])]; });
  }
  // Kompakt speichern (wie Google-Polyline): Breite, Länge (1e-5°) und Zeit (Minuten) als Differenzen
  function encNum(v, out) { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 0x20) { out.push(String.fromCharCode((0x20 | (v & 0x1f)) + 63)); v >>= 5; } out.push(String.fromCharCode(v + 63)); }
  function encode(pts) {
    var out = [], pl = 0, pg = 0, pt = 0;
    pts.forEach(function (p) {
      var la = Math.round(p[0] * 1e5), lg = Math.round(p[1] * 1e5), tm = Math.round(p[2] / 60);
      encNum(la - pl, out); encNum(lg - pg, out); encNum(tm - pt, out); pl = la; pg = lg; pt = tm;
    });
    return out.join("");
  }
  function decode(str) {
    var pts = [], i = 0, v = [0, 0, 0];
    while (i < str.length) {
      for (var k = 0; k < 3; k++) {
        var b, sh = 0, r = 0;
        do { b = str.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20);
        v[k] += (r & 1) ? ~(r >> 1) : (r >> 1);
      }
      pts.push([v[0] / 1e5, v[1] / 1e5, v[2] * 60]);
    }
    return pts;
  }


  // Reisen aus den Dateien zusammensetzen (trip.json + locations.json aus demselben Ordner)
  function buildTrips(items) {
    var byF = {};
    items.forEach(function (it) { var b = byF[it.folder] || (byF[it.folder] = {}); b[it.kind] = it.json; });
    // Einzeln gewählte Dateien ohne Ordner: eine trip.json + eine locations.json gehören zusammen
    var trips = [];
    Object.keys(byF).forEach(function (f) {
      var b = byF[f];
      if (!b.trip) return;
      var t = parseTrip(b.trip);
      t.pts = b.locations ? thin(parseLocations(b.locations)) : [];
      if (t.steps.length || t.pts.length) trips.push(t);
    });
    if (trips.length === 1 && !trips[0].pts.length) {
      var lone = items.filter(function (it) { return it.kind === "locations"; });
      if (lone.length === 1) trips[0].pts = thin(parseLocations(lone[0].json));
    }
    return trips;
  }

  // Die Polarsteps-Reise, die am besten zur TripCash-Reise passt (meiste Überschneidung)
  function bestMatch(trips) {
    var s = R.getState(), a = s.trip.startDate || "0000", b = s.trip.endDate || "9999";
    var dates = s.expenses.map(function (e) { return e.date; }).sort();
    if (dates.length) { if (dates[0] < a) a = dates[0]; if (!s.trip.endDate) b = dates[dates.length - 1] > R.todayISO() ? dates[dates.length - 1] : R.todayISO(); }
    var best = null, bestN = -1;
    trips.forEach(function (t) {
      var n = t.steps.filter(function (x) { return x.d >= a && x.d <= b; }).length + t.pts.filter(function (p) { var d = isoOf(p[2]); return d >= a && d <= b; }).length / 50;
      if (n > bestN) { bestN = n; best = t; }
    });
    return bestN > 0 ? best : null;
  }

  function save(t) {
    R.setTrack({ source: "polarsteps", name: t.name, importedAt: Date.now(), steps: t.steps, enc: encode(t.pts), n: t.pts.length });
    cache = null;
  }

  function handleFiles(files) {
    if (!files || !files.length) return;
    st.busy = true; st.err = ""; st.choose = null; st.done = null; K().rerenderSheet("polar");
    collectJson(files).then(function (items) {
      var trips = buildTrips(items);
      st.busy = false;
      if (!trips.length) {
        st.err = L("In der Datei war keine Polarsteps-Reise. Nimm die ZIP aus „Download my data“ oder die Dateien trip.json und locations.json aus dem Ordner deiner Reise.",
          "No Polarsteps trip found in that file. Use the ZIP from “Download my data” or the files trip.json and locations.json from your trip's folder.");
      } else if (trips.length === 1) { save(trips[0]); st.done = true; }
      else {
        var m = bestMatch(trips);
        st.choose = trips.sort(function (a, b) { return (b === m) - (a === m) || (b.steps[0] ? b.steps[0].t : 0) - (a.steps[0] ? a.steps[0].t : 0); });
      }
      K().rerenderSheet("polar");
    }).catch(function () {
      st.busy = false;
      st.err = L("Die Datei konnte nicht gelesen werden. Ist die ZIP sehr groß (viele Fotos)? Dann die ZIP in „Eigene Dateien“ entpacken und nur trip.json und locations.json auswählen.",
        "Couldn't read the file. Is the ZIP very big (lots of photos)? Then unzip it in “My Files” and pick only trip.json and locations.json.");
      K().rerenderSheet("polar");
    });
  }

  /* ---------- Auswerten ---------- */
  // Gespeicherte Route mit entpackten GPS-Punkten (einmal pro Import entpackt, dann gemerkt)
  var cache = null;
  function track() {
    var t = R.getTrack ? R.getTrack() : null;
    if (!t) return null;
    if (t.pts) return t; // altes Format (v70–v74)
    if (cache && cache.src === t) return cache.val;
    var val = Object.assign({}, t, { pts: t.enc ? decode(t.enc) : [] });
    cache = { src: t, val: val };
    return val;
  }
  // Step, an dem man an einem Tag „war“: letzter Step mit Datum ≤ Tag (nicht länger als 14 Tage her)
  function stepAt(date) {
    var t = track(); if (!t || !t.steps.length) return null;
    var hit = null;
    for (var i = 0; i < t.steps.length; i++) { if (t.steps[i].d <= date) hit = t.steps[i]; else break; }
    if (!hit || K().daysBetween(hit.d, date) > 14) return null;
    return hit;
  }
  function gpsKm(from, to) {
    var t = track(); if (!t || t.pts.length < 2) return 0;
    var km = 0;
    for (var i = 1; i < t.pts.length; i++) {
      var d = isoOf(t.pts[i][2]);
      if ((from && d < from) || (to && d > to)) continue;
      var x = hav(t.pts[i - 1], t.pts[i]);
      if (x < 400) km += x; // Flüge/Sprünge über 400 km zwischen zwei Punkten nicht als Fahrt zählen
    }
    return km;
  }
  // Kosten pro Aufenthalt: Ausgaben vom Step-Tag bis vor den nächsten Step
  function stays() {
    var t = track(); if (!t || !t.steps.length) return [];
    var s = R.getState(), k = K(), today = R.todayISO();
    var ex = s.expenses.filter(function (e) { return k.isExpense(e) && !e.reimbursed && !e.prepaid; });
    var out = [];
    t.steps.forEach(function (stp, i) {
      var next = t.steps[i + 1], to = next ? next.d : (s.trip.endDate && s.trip.endDate < today ? s.trip.endDate : today);
      var last = out[out.length - 1];
      if (last && last.n === stp.n) { last.to = to; return; }
      out.push({ n: stp.n || "?", c: stp.c, from: stp.d, to: to, lat: stp.lat, lng: stp.lng, sum: 0, cnt: 0 });
    });
    out.forEach(function (o, i) {
      var end = out[i + 1] ? out[i + 1].from : null;
      o.days = Math.max(1, k.daysBetween(o.from, end || o.to) + (end ? 0 : 1));
      ex.forEach(function (e) { if (e.date >= o.from && (end ? e.date < end : e.date <= o.to)) { o.sum += R.convertExpense(e); o.cnt++; } });
      o.avg = o.sum / o.days;
    });
    return out;
  }
  function missingPlaces() {
    var s = R.getState(), k = K();
    return s.expenses.filter(function (e) { return k.isExpense(e) && !String(e.place || "").trim() && !(e.geo && e.geo.length === 2) && stepAt(e.date); });
  }
  function fillPlaces() {
    var list = missingPlaces();
    list.forEach(function (e) { var stp = stepAt(e.date); R.updateExpense(e.id, { place: stp.n, geo: [stp.lat, stp.lng] }); });
    return list.length;
  }

  /* ---------- Fenster ---------- */
  function fileInput() { return '<input type="file" class="polar-input" accept=".zip,.json,application/zip,application/json" multiple hidden />'; }
  function howTo() {
    return '<ol class="ps-how">' + (en()
      ? "<li><b>On a computer</b> (or in the browser, not the app): open <b>polarsteps.com</b> and log in.</li><li>Click your profile → <b>Settings</b> → scroll to <b>Privacy</b> → <b>“Download my data”</b> → <b>“Download a copy of your data”</b> → <b>“Start my archive”</b>.</li><li>Polarsteps emails you a <b>download link</b> (can take a while). Open the email on your phone and download the ZIP.</li><li>Here tap <b>Choose file</b> → pick the ZIP (in “Downloads”). TripCash finds your trip in it.</li><li><b>ZIP too big</b> (lots of photos)? In “My Files” tap the ZIP → <b>Extract</b>. Then open the folder <b>trip → (your trip)</b> and pick only <b>trip.json</b> and <b>locations.json</b>.</li>"
      : "<li><b>Am Computer</b> (oder im Handy-Browser, nicht in der App): <b>polarsteps.com</b> öffnen und einloggen.</li><li>Oben aufs Profil → <b>Einstellungen</b> → runter zu <b>Datenschutz/Privacy</b> → <b>„Download my data“</b> → <b>„Download a copy of your data“</b> → <b>„Start my archive“</b>.</li><li>Polarsteps schickt dir eine <b>Mail mit Download-Link</b> (kann etwas dauern). Die Mail am Handy öffnen und die ZIP herunterladen.</li><li>Hier auf <b>Datei wählen</b> → die ZIP antippen (liegt unter „Downloads“). TripCash sucht sich deine Reise selbst raus.</li><li><b>ZIP zu groß</b> (viele Fotos)? In „Eigene Dateien“ die ZIP antippen → <b>Entpacken</b>. Dann den Ordner <b>trip → (deine Reise)</b> öffnen und nur <b>trip.json</b> und <b>locations.json</b> auswählen.</li>") +
      "</ol>" + '<p class="hint">' + L("Die Knöpfe bei Polarsteps können leicht anders heißen. Fotos werden nicht übernommen — nur Orte, Daten und die Route.", "Polarsteps' buttons may be named slightly differently. Photos aren't imported — only places, dates and the route.") + "</p>" +
      '<button class="btn ghost sm" data-a="guide" data-v="polar" style="margin-bottom:12px">📖 ' + L("Bild-Anleitung ansehen", "Show picture guide") + "</button>";
  }
  function sheetBody() {
    var k = K(), t = track(), h = '<div class="ps" translate="no">';
    if (st.busy) return h + '<div class="ps-busy">⏳ ' + L("Polarsteps-Daten werden gelesen …", "Reading your Polarsteps data …") + "</div></div>";
    if (st.err) h += '<div class="notice warn"><div class="grow">' + k.esc(st.err) + "</div></div>";
    if (st.choose) {
      h += '<p class="hint">' + L("Im Export sind mehrere Reisen. Welche gehört zu dieser TripCash-Reise?", "Your export has several trips. Which one belongs to this TripCash trip?") + '</p><div class="group">' +
        st.choose.map(function (tr, i) {
          var a = tr.steps[0], b = tr.steps[tr.steps.length - 1];
          return '<button class="item" data-a="ps-pick" data-v="' + i + '"><span class="ic">🧭</span><span class="grow">' + k.esc(tr.name) + "<small>" + (a ? k.dDE(a.d, true) + " – " + k.dDE(b.d, true) + " · " : "") + tr.steps.length + L(" Orte", " places") + (i === 0 ? " · " + L("passt am besten", "best match") : "") + "</small></span>" + k.icon("chev", 18) + "</button>";
        }).join("") + "</div>";
      return h + "</div>";
    }
    if (!t) {
      h += '<div class="ps-hero"><span>🧭</span><div><b>' + L("Deine Polarsteps-Route in TripCash", "Your Polarsteps route in TripCash") + "</b><span>" +
        L("Echte Route auf der Karte, Kosten pro Ort, GPS-Kilometer — und Ausgaben ohne Ort bekommen automatisch den Ort vom selben Tag.", "Your real route on the map, cost per place, GPS kilometres — and expenses without a place get the place from that day automatically.") + "</span></div></div>" + howTo() +
        '<label class="btn">' + k.icon("upload", 18) + " " + L("Datei wählen", "Choose file") + fileInput() + "</label>";
      return h + "</div>";
    }
    var sy = stays(), s = R.getState(), first = t.steps[0], last = t.steps[t.steps.length - 1];
    var countries = {}; t.steps.forEach(function (x) { if (x.c) countries[x.c] = 1; });
    var tFrom = s.trip.startDate || (first && first.d), km = gpsKm(tFrom, null), kmAll = gpsKm(null, null), miss = missingPlaces().length;
    if (st.done) h += '<div class="ps-ok">✓ ' + L("Polarsteps-Route übernommen", "Polarsteps route imported") + "</div>";
    h += '<div class="ps-hero"><span>🧭</span><div><b>' + k.esc(t.name) + "</b><span>" + (first ? k.dDE(first.d, true) + " – " + k.dDE(last.d, true) : "") + "</span></div></div>";
    h += '<div class="km-kpis ps-kpis"><div><span>' + L("Orte", "Places") + "</span><b>" + sy.length + "</b><small>" + t.steps.length + " Steps · " + Object.keys(countries).length + L(" Länder", " countries") + "</small></div>" +
      "<div><span>" + L("GPS-Strecke", "GPS distance") + "</span><b>" + (t.pts.length > 1 ? k.kmFmt(km) : "—") + "</b><small>" + (t.pts.length > 1 ? (kmAll - km > 5 ? L("seit Reisebeginn · gesamt ", "since trip start · total ") + k.kmFmt(kmAll) : L("ohne Flüge", "without flights")) : L("keine locations.json", "no locations.json")) + "</small></div></div>";
    if (miss) h += '<div class="notice ps-fill"><span class="inst-ic">📍</span><div class="grow"><b>' + miss + L(" Ausgaben ohne Ort", " expenses without a place") + '</b><span class="hint">' +
      L("Sie bekommen den Polarsteps-Ort vom selben Tag — dann tauchen sie auch auf der Karte und unter „Nach Ort“ auf.", "They get the Polarsteps place from that day — then they show up on the map and under “By place” too.") + '</span><div style="margin-top:10px"><button class="btn sm" data-a="ps-fill">' + L("Orte ergänzen", "Fill in places") + "</button></div></div></div>";
    h += '<div class="nt-sec">' + L("Kosten pro Ort", "Cost per place") + "</div>" + '<div class="ps-stays">' + sy.slice().reverse().map(function (o) {
      return '<div class="ps-stay"><span class="grow"><b>' + k.esc(o.n) + "</b><small>" + k.dDE(o.from) + (o.days > 1 ? " · " + o.days + L(" Tage", " days") : "") + (o.cnt ? " · " + o.cnt + L(" Ausgaben", " expenses") : "") + '</small></span><span class="ps-amt"><b>' + k.money(o.sum) + "</b>" + (o.days > 1 && o.sum > 0 ? "<small>Ø " + k.money(o.avg) + L("/Tag", "/day") + "</small>" : "") + "</span></div>";
    }).join("") + "</div>";
    h += '<div class="btn-row" style="margin-top:14px"><button class="btn" data-a="ps-map">' + k.icon("pin", 18) + " " + L("Route auf der Karte", "Route on the map") + '</button></div>' +
      '<div class="btn-row" style="margin-top:8px"><label class="btn ghost sm">' + k.icon("upload", 16) + " " + L("Neu importieren", "Import again") + fileInput() + '</label><button class="btn ghost sm" data-a="ps-del">' + k.icon("trash", 16) + " " + L("Entfernen", "Remove") + "</button></div>" +
      '<p class="hint" style="margin-top:12px">' + L("Neu importieren ersetzt die Route (zum Beispiel nach ein paar Wochen mit frischem Export). Deine Ausgaben bleiben unverändert.", "Importing again replaces the route (e.g. after a few weeks with a fresh export). Your expenses stay as they are.") + "</p>";
    return h + "</div>";
  }

  document.addEventListener("change", function (evt) {
    var t = evt.target;
    if (!t.classList || !t.classList.contains("polar-input")) return;
    var files = Array.prototype.slice.call(t.files || []); handleFiles(files); t.value = "";
  });
  document.addEventListener("click", function (evt) {
    var el = evt.target.closest && evt.target.closest("[data-a]");
    if (!el) return;
    var a = el.getAttribute("data-a"), k = K();
    if (a === "ps-pick" && st.choose) { save(st.choose[+el.getAttribute("data-v")]); st.choose = null; st.done = true; k.rerenderSheet("polar"); }
    else if (a === "ps-fill") { var n = fillPlaces(); st.done = null; k.toast(n + L(" Orte ergänzt 📍", " places filled in 📍")); }
    else if (a === "ps-del") { if (confirm(L("Polarsteps-Route aus dieser Reise entfernen? Deine Ausgaben bleiben.", "Remove the Polarsteps route from this trip? Your expenses stay."))) { R.setTrack(null); st.done = null; k.rerenderSheet("polar"); } }
  });

  window.TripCashPolar = {
    open: function () { st.err = ""; st.choose = null; st.done = null; },
    sheetBody: sheetBody, stays: stays, gpsKm: gpsKm, stepAt: stepAt, track: track, _enc: encode, _dec: decode, _thin: thin,
    _parse: function (items) { return buildTrips(items); }
  };
})();
