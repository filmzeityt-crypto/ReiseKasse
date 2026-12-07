/* TripCash — Reise-Poster (PNG, 1080×1920) und PDF-Reisebericht (v69).
   Alles wird auf dem Handy gezeichnet (Canvas), kein Server, keine Fremd-Bibliothek:
   Das PDF besteht aus A4-Seiten, die als JPEG in eine kleine, selbst geschriebene
   PDF-Datei gepackt werden — klappt so auf jedem Android-Handy, auch offline. */

(function () {
  "use strict";
  var R = window.Reisekasse;
  function K() { return window.TripCashKit; }
  function en() { return K().isEn(); }
  function L(de, e) { return en() ? e : de; }

  var st = { style: null, url: null, blob: null, busy: false, err: false, pdf: null, pdfBusy: false, pdfErr: false, gen: 0 };

  /* ---------- Hilfen ---------- */
  function base() { return R.getState().trip.baseCurrency; }
  function loc() { return window.TripCashI18n ? window.TripCashI18n.locale() : "de-DE"; }
  function m0(n) {
    try { return new Intl.NumberFormat(loc(), { style: "currency", currency: base(), maximumFractionDigits: 0 }).format(Math.round(n || 0)); }
    catch (e) { return Math.round(n || 0) + " " + base(); }
  }
  function m2(n, cur) { return R.fmtMoney(n || 0, cur || base()); }
  function num(n) { return Math.round(n).toLocaleString(loc()); }
  function catLabel(id) { return K().tr(R.catFor(id).label); }
  function addD(iso, n) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
  function fileBase() { return (R.getState().trip.name || (en() ? "Trip" : "Reise")).replace(/[^\wÀ-ſ -]/g, "").trim() || "TripCash"; }
  function brandName() { return R.getSettings().nzMode ? "YourTripNZ" : "TripCash"; }

  /* ---------- Daten sammeln ---------- */
  function collect() {
    var s = R.getState(), k = K();
    var d = R.computeDerived("all", false);
    var ex = s.expenses.filter(function (e) { return k.isExpense(e) && !e.reimbursed; });
    var conv = function (e) { return R.convertExpense(e); };
    var byDay = {}, dayTop = {}, months = {}, monthCats = {}, subs = {};
    ex.forEach(function (e) {
      var v = conv(e), mo = e.date.slice(0, 7);
      months[mo] = (months[mo] || 0) + v;
      var mc = monthCats[mo] || (monthCats[mo] = {}); mc[e.category] = (mc[e.category] || 0) + v;
      if (e.sub) { var sk = e.category + "|" + e.sub; var sb = subs[sk] || (subs[sk] = { cat: e.category, sub: e.sub, v: 0, n: 0 }); sb.v += v; sb.n++; }
      if (e.prepaid) return;
      byDay[e.date] = (byDay[e.date] || 0) + v;
      if (!dayTop[e.date] || v > dayTop[e.date].v) dayTop[e.date] = { v: v, e: e };
    });
    var dates = Object.keys(byDay).sort();
    var all = ex.map(function (e) { return e.date; }).sort();
    var today = R.todayISO();
    var start = s.trip.startDate && (!dates.length || s.trip.startDate < dates[0]) ? s.trip.startDate : (dates[0] || all[0] || today);
    var end = s.trip.endDate && s.trip.endDate < today ? s.trip.endDate : today;
    if (dates.length && dates[dates.length - 1] > end) end = dates[dates.length - 1];
    // Teuerster Tag
    var top = null;
    dates.forEach(function (dt) { if (!top || byDay[dt] > top.v) top = { date: dt, v: byDay[dt], e: dayTop[dt].e }; });
    // Günstigste ganze Woche (Mo–So) im Reisezeitraum
    var cheap = null, ws = start, g = 0;
    while (k.weekday(ws) !== 1 && g++ < 7) ws = addD(ws, 1);
    for (g = 0; ws && addD(ws, 6) <= end && g < 200; ws = addD(ws, 7), g++) {
      var sum = 0, logged = 0; for (var i = 0; i < 7; i++) { var dv = byDay[addD(ws, i)]; if (dv > 0) { sum += dv; logged++; } }
      if (logged >= 4 && (!cheap || sum < cheap.v)) cheap = { from: ws, v: sum };
    }
    // Lieblingsladen: häufigste Beschreibung bei Essen/Einkauf (sonst überall)
    function favOf(list) {
      var c = {};
      list.forEach(function (e) {
        var n = String(e.note || "").trim(); if (n.length < 2) return;
        var key = n.toLowerCase().replace(/[’']/g, "").replace(/\s+/g, " ");
        var x = c[key] || (c[key] = { name: n, n: 0, v: 0 }); x.n++; x.v += conv(e);
      });
      var best = null; Object.keys(c).forEach(function (key) { var x = c[key]; if (x.n >= 2 && (!best || x.n > best.n || (x.n === best.n && x.v > best.v))) best = x; });
      return best;
    }
    var fav = favOf(ex.filter(function (e) { return e.category === "essen" || e.category === "einkauf"; })) || favOf(ex);
    // Route: Orte in zeitlicher Reihenfolge
    var M = window.TripCashMap, stops = [], seen = {}, placeN = 0, visits = {};
    s.expenses.slice().filter(function (e) { return k.isExpense(e) && (e.place || (e.geo && e.geo.length === 2)); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0); })
      .forEach(function (e) {
        var f = M && M.findPlace && e.place ? M.findPlace(e.place) : null;
        var pos = e.geo && e.geo.length === 2 ? e.geo : f ? [f.lat, f.lng] : null;
        if (!pos) return;
        var name = f && M.placeName ? M.placeName(e.place) : (e.place || "");
        if (f && f.near) name = f.near;
        var key = f ? f.key : Math.round(pos[0] * 20) + "," + Math.round(pos[1] * 20);
        visits[key] = (visits[key] || 0) + 1;
        if (!seen[key]) { seen[key] = { name: name, lat: pos[0], lng: pos[1] }; placeN++; }
        if (!stops.length || stops[stops.length - 1].key !== key) stops.push({ key: key, name: seen[key].name, lat: pos[0], lng: pos[1] });
      });
    // Polarsteps: echte Orte + GPS-Spur ersetzen die Orte aus den Ausgaben
    var trk = window.TripCashPolar ? window.TripCashPolar.track() : (R.getTrack ? R.getTrack() : null), routePts = null, gps = 0;
    if (trk && trk.steps && trk.steps.length) {
      var inR = trk.steps.filter(function (x) { return x.d >= start && x.d <= end; });
      var use = inR.length ? inR : trk.steps;
      stops = []; seen = {}; placeN = 0; visits = {};
      use.forEach(function (x, i) {
        var key = (x.n || "").toLowerCase() || x.lat.toFixed(2) + "," + x.lng.toFixed(2);
        var nx = use[i + 1], days = nx ? Math.max(1, k.daysBetween(x.d, nx.d)) : 1;
        visits[key] = (visits[key] || 0) + days;
        if (!seen[key]) { seen[key] = { name: x.n || "?", lat: x.lat, lng: x.lng }; placeN++; }
        if (!stops.length || stops[stops.length - 1].key !== key) stops.push({ key: key, name: seen[key].name, lat: x.lat, lng: x.lng });
      });
      if (trk.pts && trk.pts.length > 1) {
        var t0 = new Date(start + "T00:00:00").getTime() / 1000, t1 = new Date(end + "T23:59:59").getTime() / 1000;
        var pr = trk.pts.filter(function (p) { return p[2] >= t0 && p[2] <= t1; });
        if (pr.length < 2) pr = trk.pts;
        var stepN = Math.max(1, Math.ceil(pr.length / 600));
        routePts = pr.filter(function (p, i) { return i % stepN === 0 || i === pr.length - 1; }).map(function (p) { return { lat: p[0], lng: p[1] }; });
      }
      if (window.TripCashPolar) gps = window.TripCashPolar.gpsKm(start, end);
    }
    // Kilometer
    var km = k.kmOn() ? k.kmStats(s) : null;
    if (km && !(km.total > 0)) km = null;
    // Arbeit & Lohn
    var pay = R.payList ? R.payList() : [], earned = 0, wage = 0, refund = 0, other = 0, emps = {}, empOrder = [];
    pay.forEach(function (p) {
      var v = R.payToBase(p); earned += v;
      if (p.kind === "wage") {
        wage += v; var nm = p.employer || "–";
        if (!emps[nm]) { emps[nm] = { name: nm, v: 0, n: 0, h: 0 }; empOrder.push(nm); }
        emps[nm].v += v; emps[nm].n++; emps[nm].h += p.hours > 0 ? p.hours : 0;
      } else if (p.kind === "refund") refund += v; else other += v;
    });
    var cats = d.byCat.slice().sort(function (a, b) { return b.value - a.value; });
    var catN = {}; ex.forEach(function (e) { catN[e.category] = (catN[e.category] || 0) + 1; });
    return {
      s: s, d: d, ex: ex, byDay: byDay, start: start, end: end, today: today, top: top, cheap: cheap, fav: fav,
      stops: stops, places: seen, placeN: placeN, visits: visits, km: km, routePts: routePts, gps: gps, polar: !!routePts || !!(trk && trk.steps && trk.steps.length), cats: cats, catN: catN, months: months, monthCats: monthCats,
      subs: Object.keys(subs).map(function (x) { return subs[x]; }).sort(function (a, b) { return b.v - a.v; }),
      pay: pay, earned: earned, wage: wage, refund: refund, other: other, emps: empOrder.map(function (n) { return emps[n]; }).sort(function (a, b) { return b.v - a.v; }),
      balance: earned - d.totalBase
    };
  }
  function rangeTxt(c) {
    var k = K();
    return k.dDE(c.start, true) + " – " + (c.end === c.today && !(c.s.trip.endDate && c.s.trip.endDate <= c.today) ? L("heute", "today") : k.dDE(c.end, true));
  }
  function dayCount(c) { return c.d.dayCount; }

  /* ---------- Highlights (Poster + PDF) ---------- */
  function highlights(c) {
    var k = K(), h = [];
    if (c.earned > 0) h.push({ ic: "💼", label: L("Verdient", "Earned"), value: m0(c.earned), sub: L("Bilanz ", "Balance ") + (c.balance >= 0 ? "+" : "−") + m0(Math.abs(c.balance)), good: c.balance >= 0 });
    if (c.km) h.push({ ic: "🚐", label: L("Gefahren", "Driven"), value: k.kmFmt(c.km.total), sub: "Ø " + k.kmFmt(c.km.perDay) + L(" pro Tag", " a day") });
    else if (c.gps > 5) h.push({ ic: "🚐", label: L("Unterwegs (GPS)", "Travelled (GPS)"), value: k.kmFmt(c.gps), sub: "Ø " + k.kmFmt(c.gps / dayCount(c)) + L(" pro Tag", " a day") });
    if (c.top) h.push({ ic: "🔥", label: L("Teuerster Tag", "Priciest day"), value: m0(c.top.v), sub: k.dDE(c.top.date, true) + " · " + (c.top.e.note || c.top.e.sub || catLabel(c.top.e.category)) });
    if (c.cheap) h.push({ ic: "🌿", label: L("Günstigste Woche", "Cheapest week"), value: m0(c.cheap.v), sub: L("ab ", "from ") + k.dDE(c.cheap.from, true) });
    if (c.fav) h.push({ ic: "🛒", label: L("Lieblingsladen", "Favourite shop"), value: c.fav.name, sub: c.fav.n + "× · " + m0(c.fav.v) });
    if (c.placeN > 1) h.push({ ic: "📍", label: L("Orte", "Places"), value: String(c.placeN), sub: c.stops[0].name + " → " + c.stops[c.stops.length - 1].name });
    return h;
  }

  /* ---------- Zeichnen ---------- */
  var DISP = '"Bricolage Grotesque", system-ui, sans-serif', BODY = '"Hanken Grotesk", system-ui, sans-serif';
  var PAL = {
    dark: { bg: "#0E2240", panel: "#16305A", ink: "#FFFFFF", muted: "#A9B8CF", big: "#FFC629", gold: "#FFC629", land: "#1D3B66", landLine: "#2E5591", route: "#FFC629", dot: "#FFFFFF", good: "#5BD6A0", bad: "#FF8A80", track: "rgba(255,255,255,0.10)" },
    light: { bg: "#F6F1E6", panel: "#FFFFFF", ink: "#0E2240", muted: "#5D6D86", big: "#0E2240", gold: "#FFC629", land: "#DCE6F1", landLine: "#B9CBE0", route: "#E8590C", dot: "#0E2240", good: "#0F8A5F", bad: "#C62828", track: "rgba(14,34,64,0.08)" }
  };
  function font(x, w, size, fam) { x.font = w + " " + size + "px " + (fam || BODY); }
  // Text so verkleinern, dass er passt — notfalls mit „…“ kürzen
  function fit(x, text, maxW, w, size, fam, min) {
    text = String(text == null ? "" : text);
    var sz = size; font(x, w, sz, fam);
    while (x.measureText(text).width > maxW && sz > (min || size * 0.6)) { sz -= 2; font(x, w, sz, fam); }
    if (x.measureText(text).width > maxW) {
      while (text.length > 1 && x.measureText(text + "…").width > maxW) text = text.slice(0, -1);
      text = text.replace(/\s+$/, "") + "…";
    }
    return text;
  }
  function txt(x, text, X, Y, maxW, w, size, color, fam, align) {
    var t = fit(x, text, maxW, w, size, fam);
    x.fillStyle = color; x.textAlign = align || "left"; x.fillText(t, X, Y); x.textAlign = "left";
  }
  function rrect(x, X, Y, w, h, r) {
    x.beginPath();
    if (x.roundRect) x.roundRect(X, Y, w, h, r);
    else { x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  }
  // Mehrzeiliger Text, gibt die neue Y-Position zurück
  function wrap(x, text, X, Y, maxW, lh, maxLines, color) {
    var words = String(text).split(" "), line = "", lines = [];
    words.forEach(function (wd) {
      var t = line ? line + " " + wd : wd;
      if (x.measureText(t).width > maxW && line) { lines.push(line); line = wd; } else line = t;
    });
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + " …"; }
    x.fillStyle = color;
    lines.forEach(function (l, i) { x.fillText(l, X, Y + i * lh); });
    return Y + lines.length * lh;
  }
  function logo(x, X, Y, sz, P) {
    x.fillStyle = "#FFC629"; rrect(x, X, Y, sz, sz, sz * 0.28); x.fill();
    var u = sz / 64;
    x.strokeStyle = "#1C1500"; x.lineWidth = 4 * u; x.lineJoin = "round";
    rrect(x, X + 14 * u, Y + 18 * u, 36 * u, 28 * u, 5 * u); x.stroke();
    x.beginPath(); x.moveTo(X + 14 * u, Y + 27 * u); x.lineTo(X + 50 * u, Y + 27 * u); x.stroke();
    x.fillStyle = "#1C1500"; x.beginPath(); x.arc(X + 42 * u, Y + 37 * u, 2.6 * u, 0, 7); x.fill();
  }

  // Neuseeland-Umriss aus vendor/geo/nz.json (Hauptinseln + größere Inseln, ohne Chatham/Subantarktis)
  var nzP = null;
  function loadNZ() {
    if (nzP) return nzP;
    nzP = fetch("vendor/geo/nz.json").then(function (r) { return r.json(); }).then(function (j) {
      var rings = [];
      (j.features || []).forEach(function (f) {
        var g = f.geometry || {}, polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
        polys.forEach(function (p) {
          var ring = p[0]; if (!ring || ring.length < 12) return;
          var lo = 999, hi = -999, la = 999, lh = -999;
          ring.forEach(function (pt) { lo = Math.min(lo, pt[0]); hi = Math.max(hi, pt[0]); la = Math.min(la, pt[1]); lh = Math.max(lh, pt[1]); });
          if (lo < 166 || hi > 179 || la < -47.6 || lh > -34) return;
          if ((hi - lo) * (lh - la) < 0.004) return;
          rings.push(ring);
        });
      });
      return rings;
    }).catch(function () { nzP = null; return null; });
    return nzP;
  }
  function inNZ(p) { return p.lng > 166 && p.lng < 179 && p.lat > -47.6 && p.lat < -34; }
  function mapUsable(c, rings) {
    if (!rings || !c.stops.length) return false;
    var ok = 0; c.stops.forEach(function (p) { if (inNZ(p)) ok++; });
    return ok >= 1 && ok >= c.stops.length * 0.6;
  }
  // Karte in ein Rechteck zeichnen (Umriss + Route + Orte)
  function drawMap(x, rings, c, X, Y, W, H, P, labelSize) {
    var lon0 = 166.3, lon1 = 178.7, lat0 = -47.4, lat1 = -34.3, kx = Math.cos(41 * Math.PI / 180);
    var gw = (lon1 - lon0) * kx, gh = lat1 - lat0, sc = Math.min(W / gw, H / gh);
    var ox = X + (W - gw * sc) / 2, oy = Y + (H - gh * sc) / 2;
    function px(lng, lat) { return [ox + (lng - lon0) * kx * sc, oy + (lat1 - lat) * sc]; }
    x.fillStyle = P.land; x.strokeStyle = P.landLine; x.lineWidth = 2; x.lineJoin = "round";
    rings.forEach(function (ring) {
      x.beginPath();
      ring.forEach(function (pt, i) { var q = px(pt[0], pt[1]); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); });
      x.closePath(); x.fill(); x.stroke();
    });
    var pts = c.stops.filter(inNZ);
    if (!pts.length) return;
    // Route: echte GPS-Spur (Polarsteps) durchgezogen, sonst gepunktet zwischen den Orten
    var rp = c.routePts ? c.routePts.filter(inNZ) : null;
    if (rp && rp.length > 1) {
      x.strokeStyle = P.route; x.lineWidth = Math.max(2.5, sc * 0.07); x.lineCap = "round"; x.lineJoin = "round"; x.globalAlpha = 0.95;
      x.beginPath(); rp.forEach(function (p, i) { var q = px(p.lng, p.lat); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); x.stroke();
      x.globalAlpha = 1;
    } else if (pts.length > 1) {
      x.strokeStyle = P.route; x.lineWidth = Math.max(3, sc * 0.09); x.lineCap = "round"; x.globalAlpha = 0.9;
      x.setLineDash([x.lineWidth * 0.1, x.lineWidth * 2.2]);
      x.beginPath(); pts.forEach(function (p, i) { var q = px(p.lng, p.lat); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); x.stroke();
      x.setLineDash([]); x.globalAlpha = 1;
    }
    // Orte (je öfter, desto größer)
    var keys = Object.keys(c.places), maxV = 1;
    keys.forEach(function (k2) { maxV = Math.max(maxV, c.visits[k2] || 1); });
    keys.forEach(function (k2) {
      var p = c.places[k2]; if (!inNZ(p)) return;
      var q = px(p.lng, p.lat), r = Math.max(4, sc * 0.11) * (0.8 + 0.9 * Math.sqrt((c.visits[k2] || 1) / maxV));
      x.fillStyle = P.dot; x.globalAlpha = 0.85; x.beginPath(); x.arc(q[0], q[1], r, 0, 7); x.fill(); x.globalAlpha = 1;
    });
    // Start und aktueller/letzter Ort
    var first = pts[0], last = pts[pts.length - 1];
    function marker(p, fill, label) {
      var q = px(p.lng, p.lat), r = Math.max(9, sc * 0.22);
      x.fillStyle = fill; x.strokeStyle = P.bg; x.lineWidth = r * 0.45;
      x.beginPath(); x.arc(q[0], q[1], r, 0, 7); x.stroke(); x.fill();
      font(x, 700, labelSize); var t = fit(x, label, W * 0.62, 700, labelSize);
      var tw = x.measureText(t).width, right = q[0] + r + 10 + tw < X + W;
      var tx = right ? q[0] + r + 10 : q[0] - r - 10 - tw, ty = q[1] + labelSize * 0.35;
      tx = Math.max(X, Math.min(tx, X + W - tw));
      x.lineWidth = labelSize * 0.32; x.strokeStyle = P.bg; x.lineJoin = "round"; x.strokeText(t, tx, ty);
      x.fillStyle = P.ink; x.fillText(t, tx, ty);
    }
    if (pts.length > 1 && first.key !== last.key) marker(first, P.good, "🏁 " + first.name);
    marker(last, P.gold, "📍 " + last.name);
  }

  /* ---------- Poster 1080×1920 ---------- */
  function drawPoster(c, rings, style) {
    var P = PAL[style], k = K(), W = 1080, H = 1920, M = 72;
    var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    var x = cv.getContext("2d");
    x.textBaseline = "alphabetic";
    x.fillStyle = P.bg; x.fillRect(0, 0, W, H);
    // Kopf
    x.fillStyle = P.muted; font(x, 700, 30); x.fillText((en() ? "MY TRIP IN NUMBERS" : "MEINE REISE IN ZAHLEN").split("").join(String.fromCharCode(8202)), M, 112);
    txt(x, c.s.trip.name || L("Meine Reise", "My trip"), M, 206, W - 2 * M, 800, 92, P.ink, DISP);
    txt(x, rangeTxt(c) + " · " + dayCount(c) + " " + L("Tage", "days"), M, 262, W - 2 * M, 600, 34, P.muted);
    // Rollbahn
    x.fillStyle = P.panel; x.fillRect(0, 304, W, 16);
    x.fillStyle = style === "dark" ? "rgba(255,255,255,0.35)" : "rgba(14,34,64,0.25)";
    for (var i = 40; i < W; i += 60) x.fillRect(i, 310, 32, 4);
    // Summe
    txt(x, L("Ausgegeben", "Spent"), M, 400, 600, 600, 36, P.muted);
    if (style === "light") { x.fillStyle = P.gold; x.fillRect(M - 6, 540, Math.min(W - 2 * M, 40 + (function () { font(x, 800, 150, DISP); return x.measureText(fit(x, m0(c.d.totalBase), W - 2 * M, 800, 150, DISP)).width; })()), 16); }
    txt(x, m0(c.d.totalBase), M - 4, 530, W - 2 * M, 800, 150, P.big, DISP);
    var kp = [[L("Ø pro Tag", "Ø a day"), m0(c.d.avgPerDay)], [L("Einträge", "Entries"), num(c.ex.length)], c.placeN ? [L("Orte", "Places"), num(c.placeN)] : [L("Kategorien", "Categories"), String(c.cats.length)]];
    kp.forEach(function (q, j) {
      var sx = M + j * 320;
      txt(x, q[0], sx, 616, 300, 600, 32, P.muted);
      txt(x, q[1], sx, 680, 300, 700, 54, P.ink, DISP);
    });
    // Mitte: Karte + Kategorien
    var top = 736, midH = 560, useMap = mapUsable(c, rings);
    var cx = useMap ? 520 : M, cw = W - M - cx;
    if (useMap) {
      x.fillStyle = P.panel; rrect(x, M - 12, top - 12, 432, midH + 24, 28); x.fill();
      drawMap(x, rings, c, M, top, 408, midH, P, 26);
    }
    txt(x, L("Wofür das Geld ging", "Where the money went"), cx, top + 30, cw, 700, 32, P.muted);
    var cats = c.cats.slice(0, 6), mx = cats.length ? cats[0].value : 1, rowH = 80;
    cats.forEach(function (ct, j) {
      var y = top + 80 + j * rowH, cat = R.catFor(ct.id), col = style === "dark" ? cat.dark : cat.color;
      font(x, 600, 26); var amt = m0(ct.value) + " · " + Math.round(ct.value / (c.d.totalBase || 1) * 100) + " %", aw = Math.min(x.measureText(amt).width, cw * 0.5);
      txt(x, cat.emoji + " " + k.tr(cat.label), cx, y + 28, cw - aw - 16, 700, 32, P.ink);
      txt(x, amt, cx + cw, y + 28, cw * 0.5, 600, 26, P.muted, BODY, "right");
      x.fillStyle = P.track; rrect(x, cx, y + 42, cw, 20, 10); x.fill();
      x.fillStyle = col; rrect(x, cx, y + 42, Math.max(20, cw * ct.value / mx), 20, 10); x.fill();
    });
    // Highlights 2×3
    var hl = highlights(c).slice(0, 6), hy = top + midH + 44, tw = (W - 2 * M - 24) / 2, th = 118;
    hl.forEach(function (h, j) {
      var tx = M + (j % 2) * (tw + 24), ty = hy + Math.floor(j / 2) * (th + 16);
      x.fillStyle = P.panel; rrect(x, tx, ty, tw, th, 24); x.fill();
      font(x, 400, 42); x.fillStyle = P.ink; x.fillText(h.ic, tx + 22, ty + 72);
      txt(x, h.label, tx + 90, ty + 36, tw - 110, 600, 25, P.muted);
      txt(x, h.value, tx + 90, ty + 77, tw - 110, 800, 38, P.ink, DISP);
      txt(x, h.sub, tx + 90, ty + 105, tw - 110, 600, 22, h.good === true ? P.good : h.good === false ? P.bad : P.muted);
    });
    // Fuß
    logo(x, M, H - 128, 64, P);
    txt(x, brandName(), M + 84, H - 82, 400, 800, 42, P.ink, DISP);
    txt(x, L("Reisekasse · offline", "travel money · offline"), W - M, H - 84, 460, 600, 28, P.muted, BODY, "right");
    return cv;
  }

  /* ---------- PDF: Seiten als Anzeigelisten, dann JPEG ---------- */
  var PW = 1240, PH = 1754, PM = 84;
  function makeDoc(c) {
    var meas = document.createElement("canvas").getContext("2d");
    var pages = [], ops = null, y = 0, section = "";
    var P = PAL.light;
    function page(title) {
      ops = []; pages.push(ops); section = title || section;
      var sec = section;
      ops.push(function (x) {
        x.fillStyle = "#FFFFFF"; x.fillRect(0, 0, PW, PH);
        if (x.__first) return;
        x.fillStyle = "#0E2240"; x.fillRect(0, 0, PW, 12);
        txt(x, (c.s.trip.name || "") + "  ·  " + sec, PM, 72, PW - 2 * PM - 200, 700, 24, P.muted);
      });
      y = 130;
    }
    function need(h) { if (y + h > PH - 110) page(); }
    function op(f) { ops.push(f); }
    function h2(t) {
      need(90);
      var yy = y + 46; op(function (x) { txt(x, t, PM, yy, PW - 2 * PM, 800, 40, "#0E2240", DISP); x.fillStyle = "#FFC629"; x.fillRect(PM, yy + 14, 64, 6); });
      y += 84;
    }
    function kpis(list) {
      var cols = 3, w = (PW - 2 * PM - 2 * 20) / cols, h = 118;
      for (var i = 0; i < list.length; i += cols) {
        need(h + 20);
        list.slice(i, i + cols).forEach(function (q, j) {
          var X = PM + j * (w + 20), Y = y;
          op(function (x) {
            x.fillStyle = "#F3F0E8"; rrect(x, X, Y, w, h, 18); x.fill();
            txt(x, q[0], X + 22, Y + 40, w - 44, 600, 24, P.muted);
            txt(x, q[1], X + 22, Y + 86, w - 44, 800, 40, q[2] || "#0E2240", DISP);
          });
        });
        y += h + 20;
      }
      y += 10;
    }
    // Tabelle: cols [{t, w, align}], rows [[...]] — Zellen mit {t, color, bold, dot}
    function table(cols, rows, opt) {
      opt = opt || {};
      var rh = opt.rh || 44, tw = PW - 2 * PM;
      function head() {
        var Y = y;
        op(function (x) {
          var cx = PM;
          cols.forEach(function (col) {
            var w = col.w * tw;
            txt(x, col.t, col.align === "right" ? cx + w - 8 : cx + 8, Y + 30, w - 16, 700, 21, P.muted, BODY, col.align);
            cx += w;
          });
          x.fillStyle = "#D9D3C4"; x.fillRect(PM, Y + 44, tw, 2);
        });
        y += 52;
      }
      // Kurze Tabelle, die nicht mehr ganz passt: lieber komplett auf die nächste Seite
      var full = 52 + rows.length * rh;
      if (rows.length <= 16 && y + full > PH - 110 && full < PH - 260) page();
      need(52 + rh); head();
      rows.forEach(function (r, ri) {
        if (y + rh > PH - 110) { page(); head(); }
        var Y = y, zebra = ri % 2 === 1 && !r.band;
        op(function (x) {
          if (r.band) { x.fillStyle = "#EEF2F8"; x.fillRect(PM, Y, tw, rh); }
          else if (zebra) { x.fillStyle = "#FAF8F3"; x.fillRect(PM, Y, tw, rh); }
          var cx = PM;
          cols.forEach(function (col, ci) {
            var w = col.w * tw, cell = r[ci], o = typeof cell === "object" && cell ? cell : { t: cell };
            var tx = col.align === "right" ? cx + w - 8 : cx + 8, mw = w - 16;
            if (o.dot) { x.fillStyle = o.dot; x.beginPath(); x.arc(cx + 16, Y + rh / 2, 8, 0, 7); x.fill(); tx += 18; mw -= 18; }
            if (o.bar) {
              x.fillStyle = "#EEEAE0"; rrect(x, cx + 8, Y + rh / 2 - 9, w - 16, 18, 9); x.fill();
              var bx = cx + 8;
              o.bar.forEach(function (sg) { var bw = (w - 16) * sg.f; if (bw <= 0) return; x.fillStyle = sg.c; x.fillRect(bx, Y + rh / 2 - 9, bw, 18); bx += bw; });
            } else if (o.t != null && o.t !== "") {
              txt(x, o.t, tx, Y + rh / 2 + 8, mw, o.bold || r.band ? 700 : 500, opt.fs || 22, o.color || "#1B2536", BODY, col.align);
            }
            cx += w;
          });
        });
        y += rh;
      });
      y += 24;
    }
    function para(t, size, color) {
      var lh = size * 1.4, lines = 0;
      meas.font = "500 " + size + "px " + BODY;
      var words = String(t).split(" "), line = "", all = [];
      words.forEach(function (wd) { var tt = line ? line + " " + wd : wd; if (meas.measureText(tt).width > PW - 2 * PM && line) { all.push(line); line = wd; } else line = tt; });
      if (line) all.push(line);
      all.forEach(function (l) { need(lh); var Y = y; op(function (x) { font(x, 500, size); x.fillStyle = color || "#1B2536"; x.fillText(l, PM, Y + size); }); y += lh; lines++; });
      y += 12;
    }
    return { page: page, need: need, op: op, h2: h2, kpis: kpis, table: table, para: para, pages: pages, getY: function () { return y; }, setY: function (v) { y = v; } };
  }

  function buildReport(c, rings) {
    var k = K(), doc = makeDoc(c), d = c.d, P = PAL.light;
    // ----- Seite 1: Übersicht
    doc.page(L("Übersicht", "Overview"));
    doc.op(function (x) {
      x.fillStyle = "#0E2240"; x.fillRect(0, 0, PW, 330);
      logo(x, PM, 64, 72, P);
      txt(x, (en() ? "TRIP REPORT" : "REISEBERICHT") + " · " + brandName(), PM + 96, 112, 700, 700, 26, "#A9B8CF");
      txt(x, c.s.trip.name || L("Meine Reise", "My trip"), PM, 220, PW - 2 * PM, 800, 76, "#FFFFFF", DISP);
      txt(x, rangeTxt(c) + " · " + dayCount(c) + " " + L("Tage", "days") + " · " + L("Basis ", "Base ") + base(), PM, 280, PW - 2 * PM, 600, 28, "#A9B8CF");
    });
    doc.setY(380);
    var kp = [[L("Ausgegeben", "Spent"), m2(d.totalBase)], [L("Ø pro Tag", "Ø a day"), m2(d.avgPerDay)], [L("Einträge", "Entries"), num(c.ex.length)]];
    if (c.s.trip.budget > 0) kp.push([L("Budget", "Budget"), Math.round(d.totalBase / c.s.trip.budget * 100) + " % " + L("von ", "of ") + m0(c.s.trip.budget), d.totalBase > c.s.trip.budget ? P.bad : null]);
    if (d.prepaidTotal > 0) kp.push([L("Vorab bezahlt", "Prepaid"), m2(d.prepaidTotal)]);
    if (c.earned > 0) { kp.push([L("Verdient", "Earned"), m2(c.earned)]); kp.push([L("Bilanz", "Balance"), (c.balance >= 0 ? "+" : "−") + m2(Math.abs(c.balance)), c.balance >= 0 ? P.good : P.bad]); }
    if (c.km) kp.push([L("Gefahren", "Driven"), k.kmFmt(c.km.total)]);
    if (c.placeN) kp.push([L("Orte", "Places"), num(c.placeN)]);
    doc.kpis(kp);
    // Verdient, km und Orte stehen schon oben in den Kacheln
    var hl = highlights(c).filter(function (h) { return ["💼", "🚐", "📍"].indexOf(h.ic) === -1; }), useMap = mapUsable(c, rings);
    if (useMap || hl.length) {
      var Y0 = doc.getY() + 10, mapW = useMap ? 470 : 0, mapH = 640;
      doc.need(mapH + 40);
      Y0 = doc.getY() + 10;
      if (useMap) doc.op(function (x) { x.fillStyle = "#EEF2F8"; rrect(x, PM, Y0, mapW, mapH, 24); x.fill(); drawMap(x, rings, c, PM + 16, Y0 + 16, mapW - 32, mapH - 32, PAL.light, 22); });
      var hx = PM + (useMap ? mapW + 30 : 0), hw = PW - PM - hx;
      doc.op(function (x) {
        txt(x, "Highlights", hx, Y0 + 34, hw, 800, 32, "#0E2240", DISP);
        hl.slice(0, 6).forEach(function (h, j) {
          var ty = Y0 + 64 + j * 96;
          x.fillStyle = "#F3F0E8"; rrect(x, hx, ty, hw, 84, 16); x.fill();
          font(x, 400, 34); x.fillStyle = "#000"; x.fillText(h.ic, hx + 16, ty + 54);
          txt(x, h.label, hx + 70, ty + 30, hw - 90, 600, 21, P.muted);
          txt(x, h.value + "  ·  " + h.sub, hx + 70, ty + 64, hw - 90, 700, 26, "#0E2240");
        });
      });
      doc.setY(Y0 + Math.max(mapH, 64 + Math.min(6, hl.length) * 96) + 30);
    }
    if (c.stops.length > 1) {
      doc.h2(L("Route", "Route"));
      var names = []; c.stops.forEach(function (p) { if (names[names.length - 1] !== p.name) names.push(p.name); });
      doc.para(names.join(" → "), 22, "#1B2536");
    }
    // ----- Kategorien
    doc.page(L("Kategorien", "Categories"));
    doc.h2(L("Nach Kategorie", "By category"));
    var tot = d.totalBase || 1;
    doc.need(420);
    var Yd = doc.getY();
    doc.op(function (x) {
      var cx = PM + 190, cy = Yd + 190, a0 = -Math.PI / 2;
      c.cats.forEach(function (ct) {
        var a1 = a0 + ct.value / tot * Math.PI * 2;
        x.fillStyle = R.catFor(ct.id).color; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, 180, a0, a1); x.closePath(); x.fill();
        x.strokeStyle = "#FFFFFF"; x.lineWidth = 4; x.stroke();
        a0 = a1;
      });
      x.fillStyle = "#FFFFFF"; x.beginPath(); x.arc(cx, cy, 104, 0, 7); x.fill();
      txt(x, m0(d.totalBase), cx, cy + 4, 190, 800, 36, "#0E2240", DISP, "center");
      txt(x, L("gesamt", "total"), cx, cy + 40, 190, 600, 22, P.muted, BODY, "center");
      c.cats.forEach(function (ct, j) {
        var cat = R.catFor(ct.id), ly = Yd + 40 + j * 56, lx = PM + 430;
        x.fillStyle = cat.color; rrect(x, lx, ly - 22, 26, 26, 7); x.fill();
        txt(x, cat.emoji + " " + k.tr(cat.label), lx + 42, ly, 300, 700, 26, "#1B2536");
        txt(x, m2(ct.value), PW - PM - 110, ly, 200, 700, 26, "#1B2536", BODY, "right");
        txt(x, Math.round(ct.value / tot * 100) + " %", PW - PM, ly, 100, 600, 24, P.muted, BODY, "right");
      });
    });
    doc.setY(Yd + Math.max(400, 40 + c.cats.length * 56) + 20);
    doc.table([{ t: L("Kategorie", "Category"), w: 0.34 }, { t: L("Einträge", "Entries"), w: 0.14, align: "right" }, { t: L("Betrag", "Amount"), w: 0.2, align: "right" }, { t: L("Anteil", "Share"), w: 0.12, align: "right" }, { t: L("Ø pro Tag", "Ø a day"), w: 0.2, align: "right" }],
      c.cats.map(function (ct) { return [{ t: k.tr(R.catFor(ct.id).label), dot: R.catFor(ct.id).color, bold: true }, num(c.catN[ct.id] || 0), m2(ct.value), Math.round(ct.value / tot * 100) + " %", m2(ct.value / dayCount(c))]; }));
    if (c.subs.length) {
      doc.h2(L("Genauer hingeschaut", "A closer look"));
      doc.table([{ t: L("Unterkategorie", "Subcategory"), w: 0.46 }, { t: L("Einträge", "Entries"), w: 0.2, align: "right" }, { t: L("Betrag", "Amount"), w: 0.34, align: "right" }],
        c.subs.slice(0, 16).map(function (sb) { return [{ t: k.tr(sb.sub) + " · " + catLabel(sb.cat), dot: R.catFor(sb.cat).color }, num(sb.n), m2(sb.v)]; }));
    }
    var big = c.ex.slice().sort(function (a, b) { return R.convertExpense(b) - R.convertExpense(a); }).slice(0, 10);
    if (big.length) {
      doc.h2(L("Die größten Ausgaben", "Biggest expenses"));
      doc.table([{ t: L("Datum", "Date"), w: 0.16 }, { t: L("Was", "What"), w: 0.6 }, { t: L("Betrag", "Amount"), w: 0.24, align: "right" }],
        big.map(function (e) { return [k.dDE(e.date, true), { t: [e.note || e.sub || catLabel(e.category), e.place].filter(Boolean).join(" · "), dot: R.catFor(e.category).color }, { t: m2(R.convertExpense(e)), bold: true }]; }));
    }
    // ----- Monate
    var mos = Object.keys(c.months).sort();
    if (mos.length) {
      doc.page(L("Monate", "Months"));
      doc.h2(L("Pro Monat", "Per month"));
      var mmax = Math.max.apply(null, mos.map(function (m) { return c.months[m]; }).concat([1]));
      doc.table([{ t: L("Monat", "Month"), w: 0.24 }, { t: "", w: 0.34 }, { t: L("Betrag", "Amount"), w: 0.2, align: "right" }, { t: L("Ø pro Tag", "Ø a day"), w: 0.22, align: "right" }],
        mos.map(function (m) {
          var first = m + "-01", dim = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(), last = m + "-" + ("0" + dim).slice(-2);
          var a = first < c.start ? c.start : first, b = last > c.end ? c.end : last, days = Math.max(1, k.daysBetween(a, b) + 1);
          var mc = c.monthCats[m] || {}, segs = R.CATEGORIES.map(function (ct) { return { c: ct.color, f: (mc[ct.id] || 0) / mmax }; });
          return [{ t: k.monthName(m), bold: true }, { bar: segs }, m2(c.months[m]), m2(c.months[m] / days)];
        }), { rh: 54 });
      // Wochentage
      var wd = [0, 0, 0, 0, 0, 0, 0], wn = [0, 0, 0, 0, 0, 0, 0];
      for (var dd = c.start, g = 0; dd <= c.end && g < 1200; dd = addD(dd, 1), g++) { var w = k.weekday(dd); wd[w] += c.byDay[dd] || 0; wn[w]++; }
      var order = [1, 2, 3, 4, 5, 6, 0], wmax = Math.max.apply(null, order.map(function (i) { return wn[i] ? wd[i] / wn[i] : 0; }).concat([1]));
      doc.h2(L("Ø nach Wochentag", "Ø by weekday"));
      doc.table([{ t: L("Tag", "Day"), w: 0.24 }, { t: "", w: 0.5 }, { t: L("Ø", "Ø"), w: 0.26, align: "right" }],
        order.map(function (i) { var v = wn[i] ? wd[i] / wn[i] : 0; return [{ t: en() ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i] : k.WD_LONG[i], bold: true }, { bar: [{ c: "#16305A", f: v / wmax }] }, m2(v)]; }));
    }
    // ----- Arbeit & Lohn
    if (c.pay.length) {
      doc.page(L("Arbeit & Lohn", "Work & pay"));
      doc.h2(L("Arbeit & Lohn", "Work & pay"));
      var pk = [[L("Verdient gesamt", "Earned in total"), m2(c.earned)], [L("Ausgegeben", "Spent"), m2(d.totalBase)], [L("Bilanz", "Balance"), (c.balance >= 0 ? "+" : "−") + m2(Math.abs(c.balance)), c.balance >= 0 ? P.good : P.bad]];
      if (c.wage) pk.push([L("Lohn", "Wages"), m2(c.wage)]);
      if (c.refund) pk.push([L("Steuer zurück", "Tax back"), m2(c.refund)]);
      if (c.other) pk.push([L("Sonstiges", "Other"), m2(c.other)]);
      doc.kpis(pk);
      if (c.emps.length) {
        doc.h2(L("Pro Job", "Per job"));
        doc.table([{ t: L("Arbeitgeber", "Employer"), w: 0.4 }, { t: L("Zahlungen", "Payments"), w: 0.16, align: "right" }, { t: L("Stunden", "Hours"), w: 0.16, align: "right" }, { t: L("Verdient", "Earned"), w: 0.28, align: "right" }],
          c.emps.map(function (e) { return [{ t: e.name, bold: true }, num(e.n), e.h ? num(e.h) : "–", m2(e.v)]; }));
      }
      doc.h2(L("Alle Zahlungen", "All payments"));
      var kindTxt = { wage: L("Lohn", "Wage"), refund: L("Steuer zurück", "Tax back"), other: L("Sonstiges", "Other") };
      doc.table([{ t: L("Zeitraum", "Period"), w: 0.3 }, { t: L("Von", "From"), w: 0.3 }, { t: L("Art", "Kind"), w: 0.14 }, { t: L("Std.", "Hrs"), w: 0.08, align: "right" }, { t: L("Betrag", "Amount"), w: 0.18, align: "right" }],
        c.pay.slice().reverse().map(function (p) {
          var per = p.from && p.to && p.from !== p.to ? k.dDE(p.from, true) + " – " + k.dDE(p.to, true) : k.dDE(p.date, true);
          return [per, p.employer || p.note || "–", kindTxt[p.kind] || "", p.hours > 0 ? num(p.hours) : "", { t: m2(p.amount, p.currency), bold: true }];
        }), { rh: 40, fs: 20 });
    }
    // ----- Kilometer
    if (c.km) {
      var km = c.km;
      doc.page(L("Kilometer", "Kilometres"));
      doc.h2(L("Kilometer", "Kilometres"));
      var kk = [[L("Gefahren", "Driven"), k.kmFmt(km.total)], [L("Ø pro Tag", "Ø a day"), k.kmFmt(km.perDay)], [L("Tacho", "Odometer"), k.kmFmt(km.first.km) + " → " + num(km.last.km)]];
      if (km.fuel > 0) kk.push([L("Sprit", "Fuel"), m2(km.fuel)]);
      if (km.costKm > 0) kk.push([L("Sprit pro km", "Fuel per km"), m2(km.costKm)]);
      doc.kpis(kk);
      var kmMo = {}; km.days.forEach(function (x) { var m = x.date.slice(0, 7); kmMo[m] = (kmMo[m] || 0) + x.km; });
      var kms = Object.keys(kmMo).sort(), kmax = Math.max.apply(null, kms.map(function (m) { return kmMo[m]; }).concat([1]));
      if (kms.length) {
        doc.h2(L("Pro Monat", "Per month"));
        doc.table([{ t: L("Monat", "Month"), w: 0.26 }, { t: "", w: 0.5 }, { t: "km", w: 0.24, align: "right" }],
          kms.map(function (m) { return [{ t: k.monthName(m), bold: true }, { bar: [{ c: "#257de0", f: kmMo[m] / kmax }] }, k.kmFmt(kmMo[m])]; }));
      }
    }
    // ----- Alle Ausgaben
    doc.page(L("Alle Ausgaben", "All expenses"));
    doc.h2(L("Alle Ausgaben", "All expenses") + " (" + num(c.ex.length) + ")");
    var byDate = {}, ds = [];
    c.ex.forEach(function (e) { if (!byDate[e.date]) { byDate[e.date] = []; ds.push(e.date); } byDate[e.date].push(e); });
    ds.sort();
    var rows = [];
    ds.forEach(function (dt) {
      var sum = 0; byDate[dt].forEach(function (e) { sum += R.convertExpense(e); });
      var r = ["", { t: k.WD[k.weekday(dt)] + ", " + k.dDE(dt, true) }, "", "", { t: m2(sum) }]; r.band = true; rows.push(r);
      byDate[dt].forEach(function (e) {
        var cat = R.catFor(e.category);
        var what = [e.note || e.sub || k.tr(cat.label), e.place].filter(Boolean).join(" · ") + (e.prepaid ? L(" · vorab", " · prepaid") : "") + (e.cash ? L(" · bar", " · cash") : "");
        rows.push([{ t: "", dot: cat.color }, what, k.tr(cat.label), e.currency !== base() ? m2(e.amount, e.currency) : "", m2(R.convertExpense(e))]);
      });
    });
    doc.table([{ t: "", w: 0.05 }, { t: L("Was · Wo", "What · Where"), w: 0.47 }, { t: L("Kategorie", "Category"), w: 0.17 }, { t: L("Original", "Original"), w: 0.14, align: "right" }, { t: base(), w: 0.17, align: "right" }], rows, { rh: 34, fs: 19 });
    doc.para(L("Erstellt mit ", "Made with ") + brandName() + " · " + new Date().toLocaleDateString(loc()) + L(" · alle Daten nur auf dem Handy", " · all data stays on the phone"), 20, P.muted);
    return doc.pages;
  }

  function renderPages(pages, title) {
    var cv = document.createElement("canvas"); cv.width = PW; cv.height = PH;
    var x = cv.getContext("2d"), out = [], n = pages.length, i = 0;
    function next() {
      if (i >= n) return Promise.resolve(out);
      var ops = pages[i];
      x.setTransform(1, 0, 0, 1, 0, 0); x.textBaseline = "alphabetic"; x.globalAlpha = 1;
      x.__first = i === 0;
      ops.forEach(function (f) { f(x); });
      txt(x, brandName() + " · " + L("Seite ", "Page ") + (i + 1) + " / " + n, PW - PM, PH - 52, 500, 600, 20, "#8A94A6", BODY, "right");
      x.fillStyle = "#FFC629"; x.fillRect(PM, PH - 66, 40, 5);
      i++;
      return new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res(b) : rej(new Error("jpeg")); }, "image/jpeg", 0.8); })
        .then(function (b) { return b.arrayBuffer(); })
        .then(function (buf) { out.push(new Uint8Array(buf)); return new Promise(function (r) { setTimeout(r, 0); }); })
        .then(next);
    }
    return next().then(function (jpgs) { return pdfFile(jpgs, PW, PH, title); });
  }

  // Minimales PDF 1.4: pro Seite ein JPEG-Bild über die ganze A4-Seite
  function pdfFile(jpgs, w, h, title) {
    var enc = new TextEncoder(), parts = [], pos = 0, offs = [];
    function add(v) { var b = typeof v === "string" ? enc.encode(v) : v; parts.push(b); pos += b.length; }
    function hexStr(s) { var o = "<FEFF"; for (var i = 0; i < s.length; i++) o += ("000" + s.charCodeAt(i).toString(16)).slice(-4); return o + ">"; }
    var n = jpgs.length, total = 3 + n * 3;
    add("%PDF-1.4\n"); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
    function obj(id, s) { offs[id] = pos; add(id + " 0 obj\n" + s + "\nendobj\n"); }
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    var kids = []; for (var i = 0; i < n; i++) kids.push((4 + i * 3) + " 0 R");
    obj(2, "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + n + " >>");
    var now = new Date(), pad = function (v) { return ("0" + v).slice(-2); };
    obj(3, "<< /Title " + hexStr(title) + " /Producer (TripCash) /CreationDate (D:" + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + pad(now.getHours()) + pad(now.getMinutes()) + ") >>");
    var A4W = 595.28, A4H = 841.89;
    jpgs.forEach(function (jp, i) {
      var pid = 4 + i * 3, cid = pid + 1, iid = pid + 2;
      obj(pid, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + A4W + " " + A4H + "] /Resources << /XObject << /Im0 " + iid + " 0 R >> >> /Contents " + cid + " 0 R >>");
      var cs = "q " + A4W + " 0 0 " + A4H + " 0 0 cm /Im0 Do Q";
      obj(cid, "<< /Length " + cs.length + " >>\nstream\n" + cs + "\nendstream");
      offs[iid] = pos;
      add(iid + " 0 obj\n<< /Type /XObject /Subtype /Image /Width " + w + " /Height " + h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jp.length + " >>\nstream\n");
      add(jp); add("\nendstream\nendobj\n");
    });
    var xref = pos, x = "xref\n0 " + (total + 1) + "\n0000000000 65535 f \n";
    for (var j = 1; j <= total; j++) x += ("0000000000" + offs[j]).slice(-10) + " 00000 n \n";
    add(x + "trailer\n<< /Size " + (total + 1) + " /Root 1 0 R /Info 3 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    return new Blob(parts, { type: "application/pdf" });
  }

  /* ---------- Ablauf ---------- */
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var t = new Promise(function (r) { setTimeout(r, 1500); });
    return Promise.race([Promise.all([document.fonts.load('800 80px "Bricolage Grotesque"'), document.fonts.load('600 30px "Hanken Grotesk"'), document.fonts.load('700 30px "Hanken Grotesk"')]).catch(function () {}), t]);
  }
  function prep() {
    var M = window.TripCashMap;
    return Promise.all([fontsReady(), loadNZ(), M && M.loadPlaces ? M.loadPlaces().catch(function () {}) : null]).then(function (r) { return r[1]; });
  }
  function defStyle() { return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"; }
  function makePoster() {
    var gen = ++st.gen, style = st.style || defStyle();
    st.busy = true; st.err = false;
    return prep().then(function (rings) {
      var cv = drawPoster(collect(), rings, style);
      return new Promise(function (res) { cv.toBlob(res, "image/png"); });
    }).then(function (blob) {
      if (gen !== st.gen) return;
      if (!blob) throw new Error("png");
      if (st.url) URL.revokeObjectURL(st.url);
      st.blob = blob; st.url = URL.createObjectURL(blob); st.busy = false;
      paint();
    }).catch(function () { if (gen === st.gen) { st.busy = false; st.err = true; paint(); } });
  }
  function makePdf() {
    if (st.pdfBusy) return;
    st.pdfBusy = true; st.pdfErr = false; st.pdf = null; paint();
    var title = (R.getState().trip.name || "TripCash") + " — " + L("Reisebericht", "Trip report");
    prep().then(function (rings) {
      var pages = buildReport(collect(), rings);
      return renderPages(pages, title).then(function (blob) { st.pdf = { blob: blob, pages: pages.length }; });
    }).catch(function () { st.pdfErr = true; }).then(function () { st.pdfBusy = false; paint(); });
  }
  function sizeTxt(b) { var mb = b.size / 1048576; return mb >= 1 ? mb.toFixed(1).replace(".", en() ? "." : ",") + " MB" : Math.max(1, Math.round(b.size / 1024)) + " KB"; }
  // Nur den Inhalt des offenen Fensters auffrischen (kein komplettes Neuzeichnen)
  function paint() {
    var body = document.querySelector(".sheet-body .tp-wrap");
    if (body) body.outerHTML = inner();
  }

  function inner() {
    var k = K(), e = en(), style = st.style || defStyle();
    var prev = st.url && !st.busy ? '<img class="tp-img" src="' + st.url + '" alt="' + (e ? "Trip poster" : "Reise-Poster") + '" />'
      : '<div class="tp-img tp-wait"><span>' + (st.err ? (e ? "Couldn't draw the poster." : "Poster konnte nicht gezeichnet werden.") : (e ? "Drawing your poster …" : "Poster wird gezeichnet …")) + "</span></div>";
    var pdfBtn = st.pdfBusy ? '<button class="btn ghost" disabled>⏳ ' + (e ? "Building the PDF …" : "PDF wird erstellt …") + "</button>"
      : st.pdf ? '<div class="tp-ready"><b>✓ ' + (e ? "PDF ready" : "PDF fertig") + "</b> · " + st.pdf.pages + (e ? " pages · " : " Seiten · ") + sizeTxt(st.pdf.blob) + "</div>" +
        '<div class="btn-row"><button class="btn" data-a="tp-pdf-share">📤 ' + (e ? "Share PDF" : "PDF teilen") + '</button><button class="btn ghost" data-a="tp-pdf-save">' + k.icon("download", 18) + " " + (e ? "Save" : "Speichern") + "</button></div>"
      : '<button class="btn ghost" data-a="tp-pdf">📄 ' + (e ? "Create PDF trip report" : "PDF-Reisebericht erstellen") + "</button>";
    var parts = [e ? "overview & map" : "Übersicht & Karte", e ? "categories" : "Kategorien", e ? "months" : "Monate"];
    if (R.payList && R.payList().length) parts.push(e ? "work & pay" : "Arbeit & Lohn");
    if (k.kmOn() && R.odoList().length > 1) parts.push(e ? "kilometres" : "Kilometer");
    parts.push(e ? "every expense" : "alle Ausgaben");
    return '<div class="tp-wrap" translate="no">' +
      '<button class="btn dark tp-wr" data-a="wrapped-open">' + (wrappedReady() ? "✨ " : "🔒 ") + brandName() + " Wrapped " + (wrappedReady() ? (e ? "— your trip recap" : "— dein Reise-Rückblick") : (e ? "— import Polarsteps first" : "— erst Polarsteps importieren")) + "</button>" +
      '<div class="seg tp-seg"><button class="' + (style === "dark" ? "on" : "") + '" data-a="tp-style" data-v="dark">🌙 ' + (e ? "Dark" : "Dunkel") + '</button><button class="' + (style === "light" ? "on" : "") + '" data-a="tp-style" data-v="light">☀️ ' + (e ? "Light" : "Hell") + "</button></div>" +
      '<div class="tp-prev">' + prev + "</div>" +
      '<button class="btn" data-a="tp-poster"' + (st.url && !st.busy ? "" : " disabled") + ">📤 " + (e ? "Share poster" : "Poster teilen") + "</button>" +
      '<p class="hint tp-hint">' + (e ? "Story format 1080 × 1920 — for WhatsApp, Instagram or the family." : "Story-Format 1080 × 1920 — für WhatsApp, Instagram oder die Familie.") + "</p>" +
      '<div class="tp-sec">' + (e ? "PDF trip report" : "PDF-Reisebericht") + "</div>" +
      '<p class="hint tp-hint">' + (e ? "Several A4 pages: " : "Mehrere A4-Seiten: ") + parts.join(" · ") + ".</p>" + pdfBtn +
      (st.pdfErr ? '<p class="hint" style="color:var(--bad)">' + (e ? "Something went wrong — please try again." : "Da ging was schief — bitte nochmal versuchen.") + "</p>" : "") +
      '<p class="hint tp-hint" style="margin-top:14px">🔒 ' + (e ? "Everything is made on your phone — nothing goes to a server." : "Alles wird auf dem Handy erstellt — nichts geht an einen Server.") +
      ' <button class="linkbtn" data-a="report">' + (e ? "Print view" : "Druckansicht") + "</button></p>" +
      "</div>";
  }

  document.addEventListener("click", function (evt) {
    var el = evt.target.closest && evt.target.closest("[data-a]");
    if (!el) return;
    var a = el.getAttribute("data-a"), k = K();
    if (a === "tp-style") { st.style = el.getAttribute("data-v"); st.busy = true; paint(); makePoster(); }
    else if (a === "tp-poster" && st.blob) {
      k.saveFile(st.blob, fileBase() + (en() ? " poster.png" : " Poster.png")).then(function (ok) { if (ok) k.toast(en() ? "🖼️ Poster ready" : "🖼️ Poster ist fertig"); });
    }
    else if (a === "tp-pdf") makePdf();
    else if (a === "tp-pdf-share" && st.pdf) k.saveFile(st.pdf.blob, fileBase() + (en() ? " trip report.pdf" : " Reisebericht.pdf"));
    else if (a === "tp-pdf-save" && st.pdf) k.download(st.pdf.blob, fileBase() + (en() ? " trip report.pdf" : " Reisebericht.pdf"));
  });

  /* ---------- TripCash Wrapped: Kiwi-Roadtrip-Comic ----------
     Jede Folie ist eine gezeichnete NZ-Szene (SVG, Ebenen mit Parallaxe), sein Estima
     fährt durchs Bild, ein Kiwi kommentiert frech. Die Zahlen stehen in Comic-Kästen.
     Läuft nach DUR ms von selbst weiter; Tippen rechts = weiter, links = zurück, halten = Pause. */
  var wr = null; // { slides, i, poster }
  var DUR = 8000;
  function wEsc(t) { return K().esc(t); }
  function cnt(v, fmt, d) { return '<span class="w-cnt" data-count="' + v + '" data-fmt="' + fmt + '" data-delay="' + (d || 0) + '">' + fmtCnt(0, fmt) + "</span>"; }
  function fmtCnt(v, fmt) { return fmt === "money" ? m0(v) : fmt === "km" ? K().kmFmt(v) : num(v); }
  function rng(seed) { var s = seed % 2147483647 || 7; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }

  /* --- Szenen-Bausteine (viewBox 0 0 400 800, unten bündig) --- */
  var SKY = {
    dawn: ["#ff9a8b", "#ffc9a0", "#fff0c9"], day: ["#3fa9f5", "#9fd6ff", "#e6f6ff"], storm: ["#232a36", "#3e4758", "#6b7486"],
    dusk: ["#35286e", "#e8657a", "#ffc070"], night: ["#070b24", "#16225a", "#33468a"], autumn: ["#5fb4f2", "#bfe2ff", "#fff1d6"]
  };
  function mountains(y, h, n, col, snow, seed) {
    var r = rng(seed), step = 440 / n, pts = [];
    for (var i = 0; i <= n * 2; i++) {
      var x = -20 + i * step / 2, yy = i % 2 ? y - h * (0.55 + 0.45 * r()) : y - h * 0.18 * r();
      pts.push([x, yy]);
    }
    var d = "M-20 800 L" + pts.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" L") + " L420 800 Z";
    var caps = "";
    if (snow) for (var j = 1; j < pts.length - 1; j += 2) {
      var p = pts[j], a = pts[j - 1], b = pts[j + 1], f = 0.3;
      var l = [p[0] + (a[0] - p[0]) * f, p[1] + (a[1] - p[1]) * f], rr = [p[0] + (b[0] - p[0]) * f, p[1] + (b[1] - p[1]) * f];
      caps += "M" + p[0].toFixed(1) + " " + p[1].toFixed(1) + " L" + rr[0].toFixed(1) + " " + rr[1].toFixed(1) + " L" + ((p[0] + rr[0]) / 2 + 4).toFixed(1) + " " + (rr[1] - 6).toFixed(1) +
        " L" + p[0].toFixed(1) + " " + (rr[1] + 3).toFixed(1) + " L" + ((p[0] + l[0]) / 2 - 3).toFixed(1) + " " + (l[1] - 5).toFixed(1) + " L" + l[0].toFixed(1) + " " + l[1].toFixed(1) + " Z";
    }
    return '<path d="' + d + '" fill="' + col + '" stroke="#1b1b1b" stroke-width="2.5" stroke-linejoin="round"/>' + (caps ? '<path d="' + caps + '" fill="#fff" stroke="#1b1b1b" stroke-width="2" stroke-linejoin="round"/>' : "");
  }
  function hills(y, amp, col, seed) {
    var r = rng(seed), d = "M-30 800 L-30 " + y, x = -30, step = 90;
    while (x < 430) { d += " Q" + (x + step / 2) + " " + (y - amp * (0.3 + 0.7 * r())).toFixed(1) + " " + (x + step) + " " + (y + (r() - 0.5) * amp * 0.3).toFixed(1); x += step; }
    return '<path d="' + d + ' L430 800 Z" fill="' + col + '" stroke="#1b1b1b" stroke-width="2.5"/>';
  }
  function cloud(x, y, s, t, d) {
    return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')"><g class="sc-cl" style="--t:' + t + "s;--d:" + d + 's"><path d="M0 30 Q-4 12 14 12 Q18 -4 38 2 Q50 -10 64 6 Q84 4 82 22 Q92 30 80 36 L6 36 Q-6 36 0 30 Z" fill="#fff" stroke="#1b1b1b" stroke-width="2.5"/></g></g>';
  }
  function fern(x, y, s, flip) {
    var leaves = "";
    for (var i = 0; i < 7; i++) { var ly = -8 - i * 9, w = 16 - i * 1.8; leaves += '<path d="M0 ' + ly + " q" + (-w) + " -2 " + (-w - 4) + " -10 M0 " + ly + " q" + w + " -2 " + (w + 4) + ' -10"/>'; }
    return '<g transform="translate(' + x + " " + y + ") scale(" + (flip ? -s : s) + " " + s + ')" stroke="#1f5d2a" stroke-width="3" fill="none" stroke-linecap="round"><path d="M0 0 Q-2 -40 6 -70 Q10 -80 4 -84" stroke-width="3.5"/>' + leaves + "</g>";
  }
  function sheep(x, y, s, d) {
    return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')"><g class="sc-bob" style="--d:' + d + 's"><path d="M-10 0 v12 M10 0 v12 M-4 0 v12 M4 0 v12" stroke="#1b1b1b" stroke-width="3"/>' +
      '<path d="M-22 -4 q-6 -12 4 -16 q2 -12 14 -8 q8 -10 18 -2 q12 -4 12 8 q10 6 2 16 q-4 8 -14 4 q-8 6 -18 0 q-12 4 -18 -2 z" fill="#fff" stroke="#1b1b1b" stroke-width="2.5"/>' +
      '<ellipse cx="26" cy="-10" rx="8" ry="10" fill="#1b1b1b"/><circle cx="29" cy="-12" r="1.6" fill="#fff"/></g></g>';
  }
  function tree(x, y, s, col, fruit, fr) {
    var dots = "";
    if (fruit) { var r = rng(Math.round(x * 7 + y)); for (var i = 0; i < 7; i++) dots += '<circle cx="' + (-16 + r() * 32).toFixed(1) + '" cy="' + (-58 + r() * 30).toFixed(1) + '" r="' + fr + '" fill="' + fruit + '" stroke="#1b1b1b" stroke-width="1.2"/>'; }
    return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')"><rect x="-4" y="-30" width="8" height="30" fill="#7a4e2d" stroke="#1b1b1b" stroke-width="2"/><ellipse cx="0" cy="-46" rx="26" ry="22" fill="' + col + '" stroke="#1b1b1b" stroke-width="2.5"/>' + dots + "</g>";
  }
  function poplar(x, y, s, col) {
    return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')"><rect x="-3" y="-20" width="6" height="20" fill="#6b4226" stroke="#1b1b1b" stroke-width="2"/><ellipse cx="0" cy="-62" rx="15" ry="46" fill="' + col + '" stroke="#1b1b1b" stroke-width="2.5"/></g>';
  }
  // Toyota Estima (Ei-Form) mit Surfbrett — fährt nach rechts
  function van(mode) {
    var wheel = function (cx) { return '<g transform="translate(' + cx + ' 46)"><g class="sc-wh"><circle r="10" fill="#222" stroke="#1b1b1b" stroke-width="2"/><circle r="4.5" fill="#c9d1da"/><path d="M-4 0 H4 M0 -4 V4" stroke="#555" stroke-width="1.6"/></g></g>'; };
    return '<g transform="translate(' + (mode === "park" ? 206 : 140) + ' 646) scale(1.25)"><g class="sc-v ' + mode + '"><g class="sc-vb">' +
      '<path d="M40 2 L36 -4 M90 2 L94 -4" stroke="#1b1b1b" stroke-width="2.5"/><rect x="24" y="-9" width="84" height="7" rx="3.5" fill="#ffc629" stroke="#1b1b1b" stroke-width="2.2"/>' +
      '<path d="M6 38 L6 26 Q8 10 30 6 L84 3 Q104 3 116 16 L126 28 Q131 32 131 38 L131 42 Q131 46 125 46 L10 46 Q6 46 6 42 Z" fill="#e4eaf1" stroke="#1b1b1b" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<path d="M7 35 H130" stroke="#20a39e" stroke-width="5"/>' +
      '<path d="M18 24 Q20 13 34 11 L82 9 Q98 9 106 18 L113 25 Z" fill="#2c3e57" stroke="#1b1b1b" stroke-width="2.2" stroke-linejoin="round"/><path d="M50 10 V25 M80 9 V25" stroke="#1b1b1b" stroke-width="2"/><path d="M26 15 L36 13" stroke="#fff" stroke-width="2" opacity=".6"/>' +
      '<ellipse cx="125" cy="31" rx="4" ry="3" fill="#ffe066" stroke="#1b1b1b" stroke-width="1.5"/><rect x="5" y="28" width="4" height="6" fill="#e63946"/>' +
      (mode !== "park" ? '<path class="sc-puff" d="M0 42 q-8 -6 -14 0 q-6 -8 -12 0" fill="#fff" stroke="#1b1b1b" stroke-width="1.8"/>' : "") +
      wheel(34) + wheel(104) + "</g></g></g>";
  }
  function stars(n, seed) {
    var r = rng(seed), h = "";
    for (var i = 0; i < n; i++) h += '<circle class="sc-tw" cx="' + (r() * 400).toFixed(1) + '" cy="' + (r() * 420).toFixed(1) + '" r="' + (0.8 + r() * 1.8).toFixed(1) + '" fill="#fff" style="--d:' + (-r() * 3).toFixed(2) + 's"/>';
    return h;
  }
  function scene(o) {
    var sk = SKY[o.sky] || SKY.day, drive = o.van === "drive" || o.van === "in", h = "";
    h += '<defs><linearGradient id="wsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + sk[0] + '"/><stop offset=".55" stop-color="' + sk[1] + '"/><stop offset="1" stop-color="' + sk[2] + '"/></linearGradient>' +
      '<radialGradient id="wglow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs>';
    h += '<rect width="400" height="800" fill="url(#wsky)"/>';
    if (o.sky === "night") h += stars(70, 11) + '<circle cx="315" cy="120" r="30" fill="#fdf6d8" stroke="#1b1b1b" stroke-width="2.5"/><circle cx="305" cy="112" r="5" fill="#e9dfb4"/><circle cx="324" cy="130" r="7" fill="#e9dfb4"/>';
    else if (o.sky === "dusk") h += '<circle cx="270" cy="440" r="90" fill="url(#wglow)"/><circle cx="270" cy="440" r="44" fill="#ffb347" stroke="#1b1b1b" stroke-width="2.5"/>';
    else if (o.sky !== "storm") h += '<circle cx="318" cy="130" r="80" fill="url(#wglow)"/><g class="sc-sun"><circle cx="318" cy="130" r="36" fill="#ffd84d" stroke="#1b1b1b" stroke-width="2.5"/></g>';
    if (o.sky !== "night") {
      var cc = o.sky === "storm" ? 6 : 3;
      for (var c = 0; c < cc; c++) h += cloud(-60 + c * 130, 70 + (c % 3) * 70, o.sky === "storm" ? 1.6 : 1.1, 40 + c * 9, -c * 13);
    }
    h += '<g class="' + (drive ? "sc-p1" : "") + '">' + mountains(o.mY || 540, o.mH || 170, o.mN || 4, o.mC || "#7d8fb3", o.snow !== false, (o.seed || 1) * 3) + "</g>";
    if (o.lake) h += '<rect x="-10" y="575" width="420" height="80" fill="#3d8ed6" stroke="#1b1b1b" stroke-width="2.5"/><g class="sc-wave"><path d="M-40 598 q10 -6 20 0 t20 0 t20 0 M60 618 q10 -6 20 0 t20 0 t20 0 M200 602 q10 -6 20 0 t20 0 t20 0 M300 626 q10 -6 20 0 t20 0 t20 0" stroke="#bfe3ff" stroke-width="3" fill="none" stroke-linecap="round"/></g>';
    else h += '<g class="' + (drive ? "sc-p2" : "") + '">' + hills(o.hY || 610, 50, o.hC || "#5aa95f", (o.seed || 1) * 5) + "</g>";
    // Extras hinter der Straße
    if (o.extra === "sheep") h += sheep(70, 640, 1, 0) + sheep(150, 625, 0.8, -0.6) + sheep(320, 638, 1.1, -1.1);
    if (o.extra === "orchard") { for (var t = 0; t < 6; t++) h += tree(20 + t * 72, 622, 0.8, "#3e8e41", o.fruit || "#8d6e3f", 3.2); for (var t2 = 0; t2 < 5; t2++) h += tree(50 + t2 * 80, 668, 1.05, "#4caf50", o.fruit || "#8d6e3f", 3.6); }
    if (o.extra === "poplar") { var pc = ["#f4a259", "#e9c46a", "#e76f51", "#f4a259", "#e9c46a"]; for (var pp = 0; pp < 5; pp++) h += poplar(30 + pp * 86, 662, 0.9 + (pp % 2) * 0.2, pc[pp]); }
    if (o.extra === "shop") {
      var nm = String(o.shop || "SHOP").toUpperCase().slice(0, 18);
      h += '<g transform="translate(18 0)"><rect x="0" y="520" width="200" height="150" fill="#f7ead0" stroke="#1b1b1b" stroke-width="2.8"/><rect x="-8" y="508" width="216" height="16" fill="#c94f3d" stroke="#1b1b1b" stroke-width="2.5"/>' +
        '<rect x="12" y="470" width="176" height="44" rx="6" fill="#ffd400" stroke="#1b1b1b" stroke-width="3"/><text x="100" y="501" text-anchor="middle" font-family="Bricolage Grotesque, system-ui, sans-serif" font-weight="800" font-size="24" fill="#1b1b1b"' + (nm.length > 10 ? ' textLength="160" lengthAdjust="spacingAndGlyphs"' : "") + ">" + wEsc(nm) + "</text>" +
        '<g>' + [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return '<rect x="' + (i * 25) + '" y="524" width="25" height="18" fill="' + (i % 2 ? "#fff" : "#e63946") + '" stroke="#1b1b1b" stroke-width="1.5"/>'; }).join("") + "</g>" +
        '<rect x="80" y="590" width="40" height="80" fill="#8ecae6" stroke="#1b1b1b" stroke-width="2.5"/><rect x="16" y="560" width="50" height="40" fill="#bde0fe" stroke="#1b1b1b" stroke-width="2.5"/><rect x="134" y="560" width="50" height="40" fill="#bde0fe" stroke="#1b1b1b" stroke-width="2.5"/>' +
        '<text x="140" y="585" font-size="18">🛒</text></g>';
    }
    if (o.extra === "fire") {
      h += '<g transform="translate(64 0)"><circle cx="120" cy="655" r="70" fill="url(#wglow)" class="sc-glow"/><path d="M96 668 L144 656 M98 656 L142 670" stroke="#6b4226" stroke-width="9" stroke-linecap="round"/><path d="M96 668 L144 656 M98 656 L142 670" stroke="#1b1b1b" stroke-width="1.5" fill="none"/>' +
        '<g class="sc-fl"><path d="M106 660 Q100 640 112 624 Q114 640 120 632 Q122 614 132 606 Q130 626 138 640 Q140 656 132 662 Z" fill="#ff7b00" stroke="#1b1b1b" stroke-width="2.2"/><path d="M114 660 Q112 648 120 640 Q122 650 128 646 Q130 656 126 662 Z" fill="#ffd400"/></g></g>';
    }
    // Straße + Gras + Farn
    h += '<rect x="-10" y="660" width="420" height="34" fill="' + (o.gC || "#4f9d4a") + '" stroke="#1b1b1b" stroke-width="2.5"/>';
    h += '<rect x="-10" y="692" width="420" height="120" fill="#3b3f46" stroke="#1b1b1b" stroke-width="2.5"/><line x1="-60" y1="748" x2="460" y2="748" stroke="#f2f2f2" stroke-width="6" stroke-dasharray="28 22" class="' + (drive ? "sc-dash" : "") + '"/>';
    h += '<g class="' + (drive ? "sc-p3" : "") + '">' + fern(14, 694, 0.75) + fern(392, 694, 0.85, true) + "</g>";
    if (o.van) h += van(o.van);
    if (o.extra === "rain") {
      var r = rng(5), rain = "";
      for (var i = 0; i < 70; i++) { var rx = r() * 440, ry = r() * 700 - 60; rain += '<line class="sc-rd" x1="' + rx.toFixed(0) + '" y1="' + ry.toFixed(0) + '" x2="' + (rx - 5).toFixed(0) + '" y2="' + (ry + 18).toFixed(0) + '" style="--d:' + (-r() * 0.7).toFixed(2) + 's"/>'; }
      h += '<g stroke="#cfe3ff" stroke-width="2.5" stroke-linecap="round" opacity=".75">' + rain + "</g>";
      h += '<polygon class="sc-bolt" points="250,140 222,250 246,250 214,360 290,220 262,220 286,140" fill="#ffe14d" stroke="#1b1b1b" stroke-width="3"/><rect class="sc-flash" width="400" height="800" fill="#fff"/>';
    }
    return '<svg class="sc" viewBox="0 0 400 800" preserveAspectRatio="xMidYMax slice">' + h + "</svg>";
  }
  function kiwi(text, d) {
    return '<div class="kw w-pop" style="--d:' + (d || 1.4) + 's"><span class="kw-b"><img class="kw-3d" src="' + WDIR + 'kiwi.webp" alt=""><svg class="kw-svg" viewBox="0 0 104 84"><path d="M78 30 Q94 40 100 60" stroke="#e8c07a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M78 30 Q94 40 100 60" stroke="#1b1b1b" stroke-width="1" fill="none"/>' +
      '<path d="M38 64 L36 79 M30 79 H42 M54 64 L56 79 M50 79 H62" stroke="#e8a85a" stroke-width="3.5" stroke-linecap="round"/>' +
      '<ellipse cx="44" cy="44" rx="32" ry="25" fill="#8a5a33" stroke="#1b1b1b" stroke-width="2.8"/><path d="M24 40 q4 4 8 0 M34 52 q4 4 8 0 M48 36 q4 4 8 0 M52 52 q4 4 8 0 M22 54 q4 4 8 0" stroke="#5c3a1f" stroke-width="2" fill="none"/>' +
      '<circle cx="70" cy="30" r="13" fill="#8a5a33" stroke="#1b1b1b" stroke-width="2.8"/><circle cx="74" cy="27" r="3" fill="#1b1b1b"/><circle cx="75" cy="26" r="1" fill="#fff"/><ellipse cx="66" cy="35" rx="3" ry="1.8" fill="#ff8fa3" opacity=".7"/></svg></span>' +
      '<div class="kw-t">' + text + "</div></div>";
  }
  function panel(cap, body, rot) {
    return '<div class="cp w-slam" style="--rot:' + (rot || -1.2) + 'deg">' + (cap ? '<div class="cp-cap">' + cap + "</div>" : "") + body + "</div>";
  }
  function inn(html, d, cls) { return '<div class="w-in' + (cls ? " " + cls : "") + '" style="--d:' + (d || 0) + 's">' + html + "</div>"; }

  // NZ-Karte (Comic-Stil) mit sich zeichnender Route und fahrendem Camper
  function nzSvg(c, rings, W, H, van2) {
    var lon0 = 166.3, lon1 = 178.7, lat0 = -47.4, lat1 = -34.3, kx = Math.cos(41 * Math.PI / 180);
    var gw = (lon1 - lon0) * kx, gh = lat1 - lat0, sc = Math.min(W / gw, H / gh), ox = (W - gw * sc) / 2, oy = (H - gh * sc) / 2;
    function px(lng, lat) { return [ox + (lng - lon0) * kx * sc, oy + (lat1 - lat) * sc]; }
    var land = rings.map(function (ring) {
      var d = "", lx = -99, ly = -99;
      ring.forEach(function (pt, i) { var q = px(pt[0], pt[1]); if (i && Math.abs(q[0] - lx) + Math.abs(q[1] - ly) < 1.2) return; d += (d ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); lx = q[0]; ly = q[1]; });
      return d + "Z";
    }).join("");
    var pts = c.stops.filter(inNZ), rp = c.routePts && c.routePts.filter(inNZ).length > 1 ? c.routePts.filter(inNZ) : pts;
    var route = rp.map(function (p, i) { var q = px(p.lng, p.lat); return (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); }).join("");
    var keys = Object.keys(c.places).filter(function (k2) { return inNZ(c.places[k2]); });
    var dots = keys.map(function (k2, i) { var p = c.places[k2], q = px(p.lng, p.lat); return '<circle class="w-dot" cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="3.6" style="--d:' + (0.6 + i * 2.4 / Math.max(1, keys.length)).toFixed(2) + 's"/>'; }).join("");
    var last = pts.length ? px(pts[pts.length - 1].lng, pts[pts.length - 1].lat) : null;
    return '<svg class="w-map" viewBox="0 0 ' + W + " " + H + '"><path class="w-land" d="' + land + '"/>' +
      (pts.length > 1 ? '<path id="wroute" class="w-route" pathLength="1" d="' + route + '"/>' : "") + dots +
      (last ? '<circle class="w-ping" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="8"/>' : "") +
      (van2 && pts.length > 1 ? '<text font-size="20" text-anchor="middle" dy="7">🚐<animateMotion dur="3.4s" begin="0.3s" fill="freeze" calcMode="paced"><mpath href="#wroute"/></animateMotion></text>' : "") + "</svg>";
  }
  function donut(cats, tot) {
    var acc = 0;
    var segs = cats.map(function (ct) {
      var f = ct.value / tot * 100, s = '<circle r="70" cx="90" cy="90" pathLength="100" stroke="' + R.catFor(ct.id).color + '" stroke-dasharray="' + Math.max(0, f - 0.8).toFixed(2) + ' 100" stroke-dashoffset="' + (-acc).toFixed(2) + '"/>';
      acc += f; return s;
    }).join("");
    return '<svg class="w-donut" viewBox="0 0 180 180"><defs><mask id="wdm"><circle class="w-dmask" r="70" cx="90" cy="90" pathLength="100"/></mask></defs><circle r="86" cx="90" cy="90" fill="none" stroke="#1b1b1b" stroke-width="2.5"/><circle r="54" cx="90" cy="90" fill="#fffdf5" stroke="#1b1b1b" stroke-width="2.5"/><g mask="url(#wdm)" transform="rotate(-90 90 90)">' + segs + "</g></svg>";
  }
  function nzdRate() { var st = R.getState(); return st.trip.baseCurrency === "NZD" ? 1 : (st.rates.NZD > 0 ? st.rates.NZD : 0); }

  function wrappedSlides(rings) {
    var c = collect(), k = K(), sl = [], tripName = c.s.trip.name || L("deine Reise", "your trip"), tot = c.d.totalBase || 1;
    var who = (c.s.sync.person || "").split(" ")[0], map = mapUsable(c, rings), rN = nzdRate();
    // sc = gezeichnete Szene (Rückfall), ph = Foto-Szene aus vendor/wrapped/, o = { car: "in" (fährt ins Bild), sign: Ladenname }
    function S(sc, html, ph, o) { sl.push({ scene: sc, html: html, photo: ph || "", o: o || {} }); }
    var hiTxt = function (s2) { return '<mark class="hl">' + s2 + "</mark>"; };
    // 1 Intro
    S(scene({ sky: "dawn", van: "in", mC: "#8a7bb8", hC: "#6cb36a", seed: 2 }),
      panel(brandName() + " Wrapped", '<div class="cp-title">' + wEsc(tripName) + '</div><div class="cp-sub">' + rangeTxt(c) + " · " + cnt(dayCount(c), "num", 0.9) + " " + L("Tage", "days") + "</div>" +
        (map ? '<div class="cp-map">' + nzSvg(c, rings, 170, 200, false) + "</div>" : ""), -2) +
      kiwi(L("Kia ora", "Kia ora") + (who ? ", " + wEsc(who) : "") + L("! Steig ein — wir fahren deine Reise nochmal ab. 🚐", "! Hop in — let's drive your trip again. 🚐"), 1.6), "wr-01-intro", { car: "in" });
    if (!c.ex.length) { S(scene({ sky: "day", van: "park", seed: 3 }), panel(L("Hmm …", "Hmm …"), '<div class="cp-title">' + L("Noch leer", "Still empty") + "</div>") + kiwi(L("Trag erst ein paar Ausgaben ein, dann erzähl ich dir deine Reise!", "Log a few expenses first, then I'll tell you your trip story!"), 0.8), "wr-00-empty"); return sl; }
    // 2 Gesamt
    var avgN = rN ? c.d.avgPerDay / rN : 60;
    var l2 = avgN < 55 ? L("Sparfuchs-Level: legendär. 🦊", "Budget level: legendary. 🦊") : avgN < 110 ? L("Solide! Nicht billig, nicht wild.", "Solid! Not cheap, not wild.") : L("Uff. Neuseeland ist halt nicht billig, oder? 😅", "Oof. New Zealand isn't cheap, eh? 😅");
    var cups = rN ? Math.round(c.d.totalBase / (5.5 * rN)) : 0;
    S(scene({ sky: "day", van: "drive", mC: "#7d8fb3", hC: "#5aa95f", seed: 4 }),
      panel(L("Insgesamt ausgegeben", "Spent in total"), '<div class="cp-burst"><svg viewBox="0 0 200 200"><polygon points="' + (function () { var p = []; for (var i = 0; i < 28; i++) { var a = i / 28 * Math.PI * 2, r = i % 2 ? 70 : 98; p.push((100 + Math.cos(a) * r).toFixed(1) + "," + (100 + Math.sin(a) * r).toFixed(1)); } return p.join(" "); })() + '" fill="#ffd400" stroke="#1b1b1b" stroke-width="3"/></svg><b>' + cnt(c.d.totalBase, "money", 0.5) + "</b></div>" +
        '<div class="cp-sub">Ø ' + cnt(c.d.avgPerDay, "money", 0.8) + L(" pro Tag · ", " a day · ") + num(c.ex.length) + L(" Einträge", " entries") + "</div>" +
        (cups ? '<div class="cp-note">☕ = ' + hiTxt(cnt(cups, "num", 1.2) + L(" Flat Whites", " flat whites")) + "</div>" : ""), 1.5) +
      kiwi(l2, 2), "wr-02-total");
    // 3 Kategorien
    if (c.cats.length) {
      var t = c.cats[0], cat = R.catFor(t.id);
      var catLine = { essen: L("Essen auf Platz 1 — ehrlich, versteh ich total. 🍜", "Food at number 1 — honestly, I get it. 🍜"), transport: L("Der Estima hat Durst. Viel Durst. ⛽", "The Estima is thirsty. Very thirsty. ⛽"),
        unterkunft: L("Schlafen ist teuer. Mehr Freedom Camping? 🏕️", "Sleeping is pricey. More freedom camping? 🏕️"), freizeit: L("Abenteuer first! Genau so muss das. 🪂", "Adventure first! That's the spirit. 🪂"),
        einkauf: L("Shopping-Alarm! 🛍️ Was hast du da alles gekauft?", "Shopping alert! 🛍️ What did you buy?"), sonstiges: L("„Sonstiges“ auf Platz 1? Sehr mysteriös … 🕵️", "“Other” at number 1? Very mysterious … 🕵️") }[t.id] || "";
      S(scene({ sky: "day", lake: true, van: "park", mC: "#6f86a8", seed: 6 }),
        panel(L("Wofür das Geld ging", "Where the money went"), '<div class="cp-donut">' + donut(c.cats, tot) + '<div class="cp-dc"><span class="w-pop" style="--d:1.4s">' + cat.emoji + "</span><b>" + cnt(Math.round(t.value / tot * 100), "num", 1.2) + "%</b></div></div>" +
          '<div class="cp-bars">' + c.cats.slice(0, 5).map(function (ct, j) {
            var cc = R.catFor(ct.id);
            return '<div class="cp-bar w-in" style="--d:' + (1.2 + j * 0.15).toFixed(2) + 's"><span>' + cc.emoji + " " + wEsc(k.tr(cc.label)) + '</span><i><u style="width:' + Math.max(4, ct.value / c.cats[0].value * 100).toFixed(1) + "%;background:" + cc.color + ";--d:" + (1.3 + j * 0.15).toFixed(2) + 's"></u></i><b>' + m0(ct.value) + "</b></div>";
          }).join("") + "</div>", -1) +
        kiwi(catLine, 2.4), "wr-03-categories");
    }
    // 4 Teuerster Tag — Gewitter
    if (c.top) {
      var dts = [], d0 = c.start; while (k.weekday(d0) !== 1) d0 = addD(d0, -1);
      for (var dd = d0, g = 0; dd <= c.end && g < 420; dd = addD(dd, 1), g++) dts.push(dd);
      var vals = dts.map(function (x) { return c.byDay[x] || 0; }).filter(function (v) { return v > 0; }).sort(function (a, b) { return a - b; });
      var q = [0.25, 0.5, 0.75, 0.92].map(function (f) { return vals[Math.min(vals.length - 1, Math.floor(vals.length * f))] || 0; });
      var cols = Math.ceil(dts.length / 7), cell = Math.max(4, Math.min(14, Math.floor(270 / cols) - 2));
      var heat = '<div class="cp-heat" style="--c:' + cols + ";--cs:" + cell + 'px">' + dts.map(function (x, i) {
        var v = c.byDay[x] || 0, l = v > 0 ? 1 + q.filter(function (t2) { return v > t2; }).length : 0;
        return '<i class="l' + l + (x === c.top.date ? " top" : "") + (x < c.start || x > c.end ? " out" : "") + '" style="--d:' + (0.3 + Math.min(i, 400) * 0.004).toFixed(3) + 's"></i>';
      }).join("") + "</div>";
      var wdName = en() ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][k.weekday(c.top.date)] : k.WD_LONG[k.weekday(c.top.date)];
      S(scene({ sky: "storm", extra: "rain", van: "park", mC: "#4b5568", hC: "#3f6b45", gC: "#3f7a3b", seed: 8, snow: false }),
        panel(L("Dein teuerster Tag ⚡", "Your priciest day ⚡"), heat + '<div class="cp-big">' + cnt(c.top.v, "money", 1.6) + '</div><div class="cp-sub">' + wdName + ", " + k.dDE(c.top.date, true) + "</div>" +
          '<div class="cp-note">' + L("Größter Posten: ", "Biggest item: ") + hiTxt(wEsc(c.top.e.note || c.top.e.sub || catLabel(c.top.e.category)) + " · " + m0(R.convertExpense(c.top.e))) + "</div>", 1.2) +
        kiwi(L("An dem Tag hat's ordentlich im Portemonnaie geblitzt! ⚡💸", "Your wallet got struck by lightning that day! ⚡💸"), 2.4), "wr-04-priciest-day");
    }
    // 5 Sparsamste Woche — Schafwiese
    if (c.cheap) {
      var wk = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return { d: addD(c.cheap.from, i), v: c.byDay[addD(c.cheap.from, i)] || 0 }; });
      var hiV = Math.max(c.d.avgPerDay * 1.3, Math.max.apply(null, wk.map(function (x) { return x.v; })), 1);
      var wdS = en() ? ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] : k.WD;
      S(scene({ sky: "day", extra: "sheep", mC: "#8fa6c9", hC: "#7cc26f", gC: "#6bbf59", seed: 9 }),
        panel(L("Deine sparsamste Woche", "Your thriftiest week"), '<div class="cp-week"><div class="cp-avg" style="bottom:calc(' + (c.d.avgPerDay / hiV * 100).toFixed(1) + '% * .82 + 22px)"><span>Ø ' + m0(c.d.avgPerDay) + "</span></div>" +
          wk.map(function (x, i) { return '<div class="cp-col"><i style="height:' + Math.max(2, x.v / hiV * 82).toFixed(1) + "%;--d:" + (0.5 + i * 0.12).toFixed(2) + 's"></i><span>' + wdS[k.weekday(x.d)] + "</span></div>"; }).join("") + "</div>" +
          '<div class="cp-big">' + cnt(c.cheap.v, "money", 1.3) + '</div><div class="cp-sub">' + L("ab ", "from ") + k.dDE(c.cheap.from, true) + "</div>", -1.6) +
        kiwi(L("Nur ", "Just ") + m0(c.cheap.v / 7) + L(" am Tag! Selbst die Schafe sind beeindruckt. 🐑", " a day! Even the sheep are impressed. 🐑"), 2), "wr-05-cheapest-week");
    }
    // 6 Lieblingsladen — Van parkt vorm Laden
    if (c.fav) {
      S(scene({ sky: "day", extra: "shop", shop: c.fav.name, van: "park", mC: "#9aaccc", hC: "#6cb36a", seed: 12 }),
        panel(L("Dein Lieblingsladen", "Your favourite shop"), '<div class="cp-title">' + wEsc(c.fav.name) + '</div><div class="cp-row"><div><b class="cp-xl">' + cnt(c.fav.n, "num", 0.8) + "×</b><span>" + L("warst du da", "visits") + '</span></div><div><b class="cp-xl">' + cnt(c.fav.v, "money", 0.9) + "</b><span>" + L("gelassen", "spent") + "</span></div></div>", 1.4) +
        kiwi(L("Du und ", "You and ") + wEsc(c.fav.name) + L(" — das ist was Ernstes. 💛", " — that's serious. 💛"), 1.8), "wr-06-favourite-shop", { sign: c.fav.name });
    }
    // 7 Teuerster Monat — Herbst-Pappeln
    var mos = Object.keys(c.months).sort();
    if (mos.length > 1) {
      var mx = Math.max.apply(null, mos.map(function (m) { return c.months[m]; })), top = mos.filter(function (m) { return c.months[m] === mx; })[0];
      S(scene({ sky: "autumn", extra: "poplar", van: "drive", mC: "#b08968", hC: "#d4a373", gC: "#a3b14b", seed: 14, snow: true }),
        panel(L("Dein teuerster Monat", "Your priciest month"), '<div class="cp-months">' + mos.slice(-10).map(function (m, i) {
          var nm = k.monthName(m).split(" ")[0].slice(0, 3);
          return '<div class="cp-col' + (m === top ? " top" : "") + '">' + (m === top ? '<em style="--d:' + (1.4 + i * 0.1).toFixed(2) + 's">👑</em>' : "") + '<i style="height:' + Math.max(3, c.months[m] / mx * 78).toFixed(1) + "%;--d:" + (0.4 + i * 0.1).toFixed(2) + 's"></i><span>' + nm + "</span></div>";
        }).join("") + "</div>" + '<div class="cp-big">' + wEsc(k.monthName(top)) + '</div><div class="cp-sub">' + cnt(mx, "money", 1.4) + "</div>", -1) +
        kiwi(wEsc(k.monthName(top).split(" ")[0]) + L(" war dein Ausreißer. Was war da los? 👀", " was your wild one. What happened there? 👀"), 2.2), "wr-07-priciest-month");
    }
    // 8 Unterwegs — Südalpen
    var kmT = c.km ? c.km.total : c.gps > 5 ? c.gps : 0;
    if (c.placeN > 1 || kmT) {
      var kmLine = kmT ? L("Das ist ", "That's ") + (kmT / 2050).toFixed(1).replace(".", en() ? "." : ",") + L("-mal Cape Reinga bis Bluff! Der Estima hat sich einen Ölwechsel verdient. 🔧", " times Cape Reinga to Bluff! The Estima deserves an oil change. 🔧")
        : L("So viele Orte! Du hast ja mehr gesehen als manche Kiwis. 🥝", "So many places! You've seen more than some Kiwis. 🥝");
      S(scene({ sky: "day", van: "drive", mC: "#7d8fb3", mH: 260, mY: 560, mN: 3, hC: "#5aa95f", seed: 16 }),
        panel(L("Unterwegs", "On the road"), (map ? '<div class="cp-map">' + nzSvg(c, rings, 170, 210, true) + "</div>" : "") +
          '<div class="cp-big">' + (kmT ? cnt(kmT, "km", 0.4) : cnt(c.placeN, "num", 0.4) + L(" Orte", " places")) + "</div>" +
          (c.polar ? '<div class="cp-tag">🧭 ' + L("Route aus Polarsteps", "Route from Polarsteps") + (c.km ? "" : " · GPS") + "</div>" : "") +
          '<div class="cp-sub">' + (c.placeN > 1 ? num(c.placeN) + L(" Orte · ", " places · ") + wEsc(c.stops[0].name) + " → " + wEsc(c.stops[c.stops.length - 1].name) : "") + "</div>", 1.3) +
        kiwi(kmLine, 2.6), "wr-08-on-the-road");
    }
    // 8b Polarsteps: teuerster und günstigster Aufenthalt
    if (c.polar && window.TripCashPolar) {
      var sy = window.TripCashPolar.stays().filter(function (o) { return o.days >= 2 && o.sum > 0; });
      if (sy.length >= 2) {
        var hiS = sy.slice().sort(function (a, b) { return b.avg - a.avg; })[0], loS = sy.slice().sort(function (a, b) { return a.avg - b.avg; })[0];
        var top5 = sy.slice().sort(function (a, b) { return b.avg - a.avg; }).slice(0, 5), mxA = top5[0].avg || 1;
        S(scene({ sky: "dusk", lake: true, van: "park", mC: "#5b4b8a", seed: 22 }),
          panel(L("Dein teuerstes Pflaster", "Your priciest spot"), '<div class="cp-title">' + wEsc(hiS.n) + '</div><div class="cp-sub">Ø ' + cnt(hiS.avg, "money", 0.6) + L(" pro Tag · ", " a day · ") + hiS.days + L(" Tage", " days") + "</div>" +
            '<div class="cp-bars" style="margin-top:12px">' + top5.map(function (o, j) {
              return '<div class="cp-bar w-in" style="--d:' + (0.8 + j * 0.15).toFixed(2) + 's"><span>📍 ' + wEsc(o.n) + '</span><i><u style="width:' + Math.max(4, o.avg / mxA * 100).toFixed(1) + "%;background:" + (j ? "#19a7a7" : "#e8590c") + ";--d:" + (0.9 + j * 0.15).toFixed(2) + 's"></u></i><b>' + m0(o.avg) + "</b></div>";
            }).join("") + '</div><div class="cp-note">' + L("Am günstigsten: ", "Cheapest: ") + '<mark class="hl">' + wEsc(loS.n) + " · Ø " + m0(loS.avg) + "</mark></div>" +
            '<div class="cp-tag">🧭 ' + L("aus deiner Polarsteps-Route", "from your Polarsteps route") + "</div>", 1.2) +
          kiwi(wEsc(hiS.n) + L(" hat ordentlich reingehauen! In ", " hit hard! In ") + wEsc(loS.n) + L(" warst du der Sparfuchs. 🦊", " you were the budget champ. 🦊"), 2.2), "wr-11-places");
      }
    }
    // 9 Arbeit — Obstplantage
    if (c.earned > 0) {
      var best = c.emps[0], mxE = Math.max(c.earned, c.d.totalBase, 1), cherry = /deep creek|dcf|cherr|kirsch/i.test(best ? best.name : "");
      S(scene({ sky: "day", extra: "orchard", fruit: cherry ? "#d62839" : "#8d6e3f", mC: "#8fa6c9", hC: "#6cb36a", seed: 18 }),
        panel(L("Verdient vs. ausgegeben", "Earned vs. spent"), '<div class="cp-vs"><div class="cp-col good"><i style="height:' + (c.earned / mxE * 72).toFixed(1) + '%;--d:.4s"><b>' + cnt(c.earned, "money", 0.5) + '</b></i><span>💼 ' + L("Verdient", "Earned") + '</span></div><div class="cp-col bad"><i style="height:' + (c.d.totalBase / mxE * 72).toFixed(1) + '%;--d:.7s"><b>' + cnt(c.d.totalBase, "money", 0.8) + '</b></i><span>💸 ' + L("Ausgegeben", "Spent") + "</span></div></div>" +
          '<div class="cp-big ' + (c.balance >= 0 ? "pos" : "neg") + '">' + (c.balance >= 0 ? "+" : "−") + cnt(Math.abs(c.balance), "money", 1.4) + '</div><div class="cp-sub">' + L("Bilanz", "Balance") + "</div>", -1.4) +
        kiwi(c.balance >= 0 ? L("Die Plackerei hat sich gelohnt! 💪", "All that hard work paid off! 💪") + (best ? L(" Bester Job: ", " Best job: ") + wEsc(best.name) + "." : "") : L("Mehr raus als rein — aber die Erinnerungen sind unbezahlbar. ✨", "More out than in — but the memories are priceless. ✨"), 2.2),
        cherry ? "wr-09-earned-cherries" : "wr-09-earned");
    }
    // 10 Abspann — Lagerfeuer unter Sternen
    S(scene({ sky: "night", extra: "fire", van: "park", mC: "#2c3a63", hC: "#1f3d33", gC: "#22452c", seed: 20 }),
      panel(L("Das war's — fürs Erste!", "That's it — for now!"), '<div class="cp-poster"><img id="w-poster-img" alt="" /></div>' +
        '<button class="btn w-btn" data-a="wrapped-poster">🖼️ ' + L("Poster & PDF teilen", "Share poster & PDF") + '</button><button class="btn ghost w-btn2" data-a="wrapped-again">↺ ' + L("Nochmal ansehen", "Watch again") + "</button>", -1) +
      kiwi(L("Ka kite anō", "Ka kite anō") + (who ? ", " + wEsc(who) : "") + L("! Schick das Poster an alle daheim. 🥝", "! Send the poster to everyone back home. 🥝"), 1.6), "wr-10-outro");
    return sl;
  }

  /* --- v70 Foto-Szenen: fotorealistische Hintergründe aus vendor/wrapped/ (Liste: wrapped.json).
     Mit Ebenen (Himmel, Berge, Hügel, Boden, Auto) für Parallaxe, sonst ein Bild mit Ken-Burns-Zoom.
     Beim ersten Öffnen werden alle Bilder des Rückblicks vorgeladen; der Service-Worker legt sie in
     einen eigenen Cache. Klappt das Laden nicht, bleibt die gezeichnete Szene. --- */
  var WDIR = "vendor/wrapped/", WKIWI = WDIR + "kiwi.webp", wMan = null, wManP = null, wImg = {};
  function wManifest() {
    if (!wManP) wManP = fetch(WDIR + "wrapped.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (m) { wMan = m && m.scenes ? m : null; if (!wMan) wManP = null; return wMan; });
    return wManP;
  }
  // Sparsam: Datensparmodus, sehr langsames Netz oder kleiner Bildschirm → kleine Bilder ohne Ebenen
  function wLite() {
    var cn = navigator.connection || {};
    return !!cn.saveData || /(^|-)2g$/.test(cn.effectiveType || "") || Math.min(480, window.innerWidth) * (window.devicePixelRatio || 1) < 700;
  }
  function wLoad(url) {
    var s = wImg[url];
    if (s === "ok" || s === "err") return Promise.resolve(s === "ok");
    return s || (wImg[url] = new Promise(function (res) {
      var im = new Image();
      im.onload = function () { wImg[url] = "ok"; res(true); };
      im.onerror = function () { wImg[url] = "err"; res(false); };
      im.src = url;
    }));
  }
  // Welche Dateien zeigt diese Folie? Ebenen (wenn vorhanden und nicht sparsam), sonst ein Bild, sonst null (= Zeichnung)
  function wPlan(name) {
    var m = name && wMan && wMan.scenes[name];
    if (!m) return null;
    var lite = wLite(), p;
    if (!lite && m.layers && m.layers.length) {
      p = { kind: "layers", m: m, urls: m.layers.map(function (l) { return WDIR + name + "-" + l + ".webp"; }), car: m.car ? WDIR + name + "-car.webp" : "" };
      p.all = p.urls.concat(p.car ? [p.car] : []);
      if (!p.all.some(function (u) { return wImg[u] === "err"; })) return p;
    }
    p = { kind: "flat", m: m, urls: [WDIR + name + (lite ? "-sm" : "") + ".webp"], car: "" };
    p.all = p.urls;
    return wImg[p.urls[0]] === "err" ? null : p;
  }
  function wReady(p) { return p.all.every(function (u) { return wImg[u] === "ok"; }); }
  function wPrefetch(p) { return Promise.all(p.all.map(wLoad)).then(function (oks) { return oks.every(Boolean); }); }
  function wPct(v, of) { return (v / of * 100).toFixed(3) + "%"; }
  function wPhotoHtml(x, p, wait) {
    var m = p.m, W = wMan.w || 1080, H = wMan.h || 1920, h;
    h = p.kind === "layers" ? p.urls.map(function (u, i) { return '<img class="w-l w-l' + i + '" src="' + u + '" alt="">'; }).join("")
      : '<img class="w-l" src="' + p.urls[0] + '" alt="">';
    if (p.car && m.car) {
      var b = m.car;
      h += '<div class="w-car' + (x.o.car === "in" ? " in" : "") + '" style="left:' + wPct(b.x, W) + ";top:" + wPct(b.y, H) + ";width:" + wPct(b.w, W) + ";height:" + wPct(b.h, H) + '"><img src="' + p.car + '" alt=""></div>';
    }
    // Schild hängt am Gebäude (Hügel-Ebene) und wandert mit ihr, damit der Name nicht gegen das Schild rutscht
    if (m.sign && x.o.sign) h += p.kind === "layers" ? '<div class="w-l w-l2">' + wSignHtml(m.sign, x.o.sign) + "</div>" : wSignHtml(m.sign, x.o.sign);
    return '<div class="w-ph' + (wait ? " wait" : "") + '" aria-hidden="true"><div class="w-pw"' + (m.fx >= 0 ? ' style="--fx:' + m.fx + '"' : "") + '><div class="w-ken">' + h + "</div></div></div>";
  }
  // Ladenname auf das leere Schild im Foto (g = Schriftfeld in Bildpixeln; SVG skaliert mit dem Bild)
  function wSignHtml(g, name) {
    // Lange Namen erst kleiner setzen (bis 60 %), erst dann die Buchstaben enger stellen
    var W = wMan.w || 1080, H = wMan.h || 1920, nm = String(name).toUpperCase().slice(0, 22), f0 = g.h * 0.58;
    var fs = Math.round(Math.max(f0 * 0.6, Math.min(f0, g.w * 0.86 / (nm.length * 0.62)))), long = nm.length * fs * 0.62 > g.w * 0.86;
    return '<div class="w-sign" style="left:' + wPct(g.x, W) + ";top:" + wPct(g.y, H) + ";width:" + wPct(g.w, W) + ";height:" + wPct(g.h, H) + '"><svg viewBox="0 0 ' + g.w + " " + g.h + '">' +
      '<text x="' + (g.w / 2) + '" y="' + (g.h * 0.55) + '" text-anchor="middle" dominant-baseline="middle" font-size="' + fs + '"' + (long ? ' textLength="' + Math.round(g.w * 0.86) + '" lengthAdjust="spacingAndGlyphs"' : "") + ">" + wEsc(nm) + "</text></svg></div>";
  }
  // Auf schmalen Handys ist das Schild seitlich angeschnitten: Namen in den Teil setzen, der auch am Ende
  // des Zooms noch zu sehen ist (Umkehrung von wKen: Ursprung 68 %, scale 1.08, translate −2 %)
  function wFitSign(el, x) {
    var sg = el.querySelector(".w-sign"), pw = el.querySelector(".w-pw"), fr = el.querySelector(".w-frame"), m = wMan && wMan.scenes[x.photo];
    if (!sg || !pw || !fr || !m || !m.sign) return;
    var p = pw.getBoundingClientRect(), f = fr.getBoundingClientRect();
    if (!p.width) return;
    var W = wMan.w || 1080, inv = function (v) { return (v - 0.68) / 1.08 + 0.70; };
    var v0 = inv((f.left - p.left) / p.width) + 0.03, v1 = inv((f.right - p.left) / p.width) - 0.03;
    var g = m.sign, a = Math.max(g.x / W, v0), b = Math.min((g.x + g.w) / W, v1);
    if (b - a < 0.12 || (a <= g.x / W && b >= (g.x + g.w) / W)) return;
    sg.outerHTML = wSignHtml({ x: Math.round(a * W), y: g.y, w: Math.round((b - a) * W), h: g.h }, x.o.sign);
  }
  // Foto noch nicht geladen: Zeichnung zeigen, Foto nachladen und einblenden (oder bei Fehler die nächste Stufe probieren)
  function wSwapIn(el, x) {
    var p = wPlan(x.photo);
    if (!p) { var ph0 = el.querySelector(".w-ph"); if (ph0) ph0.remove(); return; }
    wPrefetch(p).then(function (ok) {
      if (!wr || wr.slides[wr.i] !== x) return;
      if (!ok) { wSwapIn(el, x); return; }
      var ph = el.querySelector(".w-ph");
      if (ph && ph.querySelectorAll("img").length !== p.all.length) { ph.outerHTML = wPhotoHtml(x, p, true); ph = el.querySelector(".w-ph"); }
      if (!ph) return;
      wFitSign(el, x);
      ph.getBoundingClientRect();
      ph.classList.remove("wait");
      el.classList.add("w-foto");
      setTimeout(function () { var sc = el.querySelector(".w-frame > .sc"); if (sc && wr && wr.slides[wr.i] === x) sc.remove(); }, 600);
    });
  }

  /* --- v70 Kino-Bewegung ---
     Rollende Ziffern: Jede Ziffer läuft wie eine Walze ein, statt hochzuzählen. Der Endwert steht im
     Grundzustand, ohne Animation (Bewegung reduzieren) ist er also sofort da. */
  function wReels(root) {
    var strip = "";
    for (var i = 0; i < 20; i++) strip += "<i>" + (i % 10) + "</i>";
    Array.prototype.forEach.call(root.querySelectorAll("[data-count]"), function (el) {
      var s = fmtCnt(+el.getAttribute("data-count"), el.getAttribute("data-fmt")), dl = +el.getAttribute("data-delay") || 0, n = 0;
      el.removeAttribute("data-count");
      el.classList.add("rn");
      // Vorlesen: unsichtbarer Klartext (aria-label auf einem schlichten span lesen nicht alle Screenreader vor)
      el.innerHTML = '<span class="w-sr">' + wEsc(s) + "</span>" + s.split("").map(function (ch) {
        if (!/[0-9]/.test(ch)) return '<span class="rc" aria-hidden="true">' + wEsc(ch) + "</span>";
        return '<span class="rc" aria-hidden="true"><span class="rs" style="--n:' + (10 + +ch) + ";--d:" + (dl + 0.07 * n++).toFixed(2) + 's">' + strip + "</span></span>";
      }).join("");
    });
  }
  /* Kartenflug: Neuseeland liegt gekippt im Raum, die Kamera folgt der Spitze der Route, während sie sich
     zeichnet, und dreht in Fahrtrichtung; danach zieht sie hoch auf die ganze Strecke (Norden oben).
     Der Takt kommt aus der CSS-Animation der Route, Pause (Gedrückthalten) wirkt also mit.
     Die Karte wird FLY_K-mal so groß gerendert und verkleinert, damit sie beim Heranfliegen scharf bleibt. */
  var flyRaf = 0, FLY_K = 2.6;
  function wFly(root) {
    cancelAnimationFrame(flyRaf);
    var box = root.querySelector(".w-frame:not(.w-out) .cp-map"), svg = box && box.querySelector(".w-map"), route = svg && svg.querySelector(".w-route");
    if (!route || !route.getTotalLength || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    var vb = svg.viewBox.baseVal, W = vb.width, H = vb.height, K = FLY_K, len = route.getTotalLength(), landD = svg.querySelector(".w-land").getAttribute("d");
    if (!len || !W) return;
    box.classList.add("fly");
    var fly = document.createElement("div"), slab = function (z, cls) { return '<svg class="w-slab ' + cls + '" style="transform:translateZ(' + z + 'px)" viewBox="0 0 ' + W + " " + H + '"><path d="' + landD + '"/></svg>'; };
    fly.className = "w-fly"; fly.style.width = W * K + "px"; fly.style.height = H * K + "px";
    fly.innerHTML = slab(-12, "s2") + slab(-6, "s1");
    svg.parentNode.insertBefore(fly, svg); fly.appendChild(svg);
    var head = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    head.setAttribute("class", "w-head"); head.setAttribute("r", "2.4"); svg.appendChild(head);
    var bw = box.clientWidth, bh = box.clientHeight, fx = bw / 2, fy = bh * 0.62, ang = null, endT = 0, last = 0;
    function pt(f) { return route.getPointAtLength(Math.max(0, Math.min(1, f)) * len); }
    function ease(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
    function step(now) {
      if (!root.isConnected) return;
      var held = root.classList.contains("hold"), dt = last && !held ? Math.min(50, now - last) : 0; last = now;
      var pr = Math.max(0, Math.min(1, 1 - (parseFloat(getComputedStyle(route).strokeDashoffset) || 0)));
      var P = pt(pr), A = pt(pr + 0.06), B = pt(pr - 0.02), want = -90 - Math.atan2(A.y - B.y, A.x - B.x) * 180 / Math.PI;
      if (ang === null) ang = want;
      ang += (((want - ang) % 360 + 540) % 360 - 180) * Math.min(1, dt / 260);
      head.setAttribute("cx", P.x.toFixed(2)); head.setAttribute("cy", P.y.toFixed(2));
      var e = ease(Math.min(1, pr / 0.14)), s = 1.4 + 1.2 * e, a = 28 + 28 * e, rz = ang * e, cx = P.x, cy = P.y, fyy = fy, fin = false;
      if (pr >= 1) {
        if (endT === 0) ang = ((ang + 180) % 360 + 360) % 360 - 180;   // kürzester Weg zurück nach Norden
        endT += dt;
        var q = ease(Math.min(1, endT / 1600));
        s = 2.6 - 1.6 * q; a = 56 - 36 * q; rz = ang * (1 - q); cx = P.x + (W / 2 - P.x) * q; cy = P.y + (H / 2 - P.y) * q; fyy = fy + (bh * 0.5 - fy) * q;
        head.style.opacity = String(1 - q); fin = q >= 1;
      }
      fly.style.transformOrigin = (cx * K).toFixed(1) + "px " + (cy * K).toFixed(1) + "px";
      fly.style.left = (fx - cx * K).toFixed(1) + "px"; fly.style.top = (fyy - cy * K).toFixed(1) + "px";
      fly.style.transform = "rotateX(" + a.toFixed(2) + "deg) rotateZ(" + rz.toFixed(2) + "deg) scale(" + (s / K).toFixed(4) + ")";
      if (!fin) flyRaf = requestAnimationFrame(step);
    }
    flyRaf = requestAnimationFrame(step);
  }

  var countRaf = 0;
  function runCounts(root) {
    cancelAnimationFrame(countRaf);
    var els = Array.prototype.slice.call(root.querySelectorAll("[data-count]")), t0 = performance.now(), paused = 0, pAt = 0;
    function step(now) {
      if (root.classList.contains("hold")) { if (!pAt) pAt = now; countRaf = requestAnimationFrame(step); return; }
      if (pAt) { paused += now - pAt; pAt = 0; }
      var busy = false;
      els.forEach(function (el) {
        var to = +el.getAttribute("data-count"), dl = +el.getAttribute("data-delay") * 1000, f = Math.min(1, Math.max(0, (now - t0 - paused - dl) / 1400));
        if (f < 1) busy = true;
        el.textContent = fmtCnt(to * (1 - Math.pow(1 - f, 3)), el.getAttribute("data-fmt"));
      });
      if (busy && wr) countRaf = requestAnimationFrame(step);
    }
    countRaf = requestAnimationFrame(step);
  }
  function wrappedPaint() {
    var el = document.getElementById("wrapped");
    if (!wr) { if (el) el.remove(); cancelAnimationFrame(countRaf); cancelAnimationFrame(flyRaf); return; }
    if (!el) {
      el = document.createElement("div"); el.id = "wrapped"; el.setAttribute("translate", "no"); el.setAttribute("role", "dialog");
      document.body.appendChild(el); bindWrapped(el);
    }
    var x = wr.slides[wr.i], last = wr.i === wr.slides.length - 1;
    var p = wPlan(x.photo), ready = !!p && wReady(p);
    // Folienwechsel: Die alte Folie bleibt kurz obenauf und fliegt mit Zoom und Unschärfe heraus
    // (vorwärts größer, zurück kleiner). Ohne Bewegung (reduzieren) harter Schnitt wie bisher.
    // Die alte Folie bleibt dabei im Dokument: Herausnehmen und wieder Einhängen würde ihre
    // Einblend-Animationen neu starten, die Texte wären beim Rausfliegen schon unsichtbar.
    var oldF = el.querySelector(".w-frame:not(.w-out)"), dir = el._wi == null || el._wi === wr.i ? 0 : (wr.i > el._wi ? 1 : -1);
    if (!oldF || !dir || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) oldF = null;
    el._wi = wr.i;
    el.className = "wrapped" + (ready ? " w-foto" : "") + (wImg[WKIWI] === "ok" ? " kw-ok" : "") + (oldF ? " w-tr" : "");
    var html = '<div class="w-frame">' + (ready ? wPhotoHtml(x, p) : x.scene + (p ? wPhotoHtml(x, p, true) : "")) +
      '<div class="w-prog">' + wr.slides.map(function (_, j) { return "<i" + (j < wr.i ? ' class="done"' : "") + ">" + (j === wr.i ? '<b style="--dur:' + DUR + 'ms"' + (last ? ' class="full"' : "") + "></b>" : "") + "</i>"; }).join("") + "</div>" +
      '<button class="w-x" data-a="wrapped-close" aria-label="' + L("Schließen", "Close") + '">✕</button>' +
      '<div class="w-slide">' + x.html + "</div></div>";
    if (oldF) {
      oldF.className = "w-frame w-out" + (dir < 0 ? " b" : ""); oldF.setAttribute("aria-hidden", "true");
      Array.prototype.slice.call(el.children).forEach(function (c) { if (c !== oldF) el.removeChild(c); });
      oldF.insertAdjacentHTML("beforebegin", html);   // neue Folie davor, die alte liegt obenauf (z-index)
      setTimeout(function () { if (oldF.parentNode) oldF.parentNode.removeChild(oldF); }, 560);
    } else el.innerHTML = html;
    wReels(el);
    runCounts(el);
    wFly(el);
    if (p && !ready) wSwapIn(el, x);
    else if (ready) wFitSign(el, x);
    var img = el.querySelector("#w-poster-img");
    if (img) { if (wr.poster) img.src = wr.poster; else drawPosterUrl().then(function (u) { if (wr) wr.poster = u; var i2 = document.getElementById("w-poster-img"); if (i2 && u) i2.src = u; }); }
    var bar = el.querySelector(".w-prog b");
    if (bar && !last) bar.addEventListener("animationend", function () { if (wr && wr.slides[wr.i] === x) { wr.i++; wrappedPaint(); } });
  }
  function drawPosterUrl() {
    return prep().then(function (r) { return drawPoster(collect(), r, "dark").toDataURL("image/jpeg", 0.85); }).catch(function () { return ""; });
  }
  function bindWrapped(el) {
    var downAt = 0, holdT = 0, held = false;
    el.addEventListener("pointerdown", function (evt) {
      if (evt.target.closest("button")) return;
      downAt = Date.now(); held = false;
      holdT = setTimeout(function () { held = true; el.classList.add("hold"); }, 220);
    });
    el.addEventListener("pointerup", function (evt) {
      clearTimeout(holdT);
      if (!downAt || evt.target.closest("button")) return;
      downAt = 0;
      if (held) { held = false; el.classList.remove("hold"); return; }
      if (!wr) return;
      var r = el.getBoundingClientRect();
      if (evt.clientX < r.left + r.width * 0.3) wr.i = Math.max(0, wr.i - 1);
      else if (wr.i < wr.slides.length - 1) wr.i++;
      else return;
      wrappedPaint();
    });
    el.addEventListener("pointercancel", function () { clearTimeout(holdT); held = false; el.classList.remove("hold"); });
  }
  // Fotorealistische Hintergründe (optional): vendor/wrapped/index.json listet die vorhandenen Bilder,
  // z. B. {"images": ["wr-01-intro", "wr-02-total"]} → vendor/wrapped/wr-01-intro.webp. Fehlt ein Bild, bleibt die Zeichnung.
  var wrPhotos = null, wrPhotosP = null;
  function loadPhotos() {
    if (wrPhotosP) return wrPhotosP;
    wrPhotosP = fetch("vendor/wrapped/index.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      wrPhotos = {}; ((j && j.images) || []).forEach(function (n) { wrPhotos[String(n).replace(/\.webp$/, "")] = true; });
      Object.keys(wrPhotos).forEach(function (n) { var im = new Image(); im.src = "vendor/wrapped/" + n + ".webp"; }); // vorladen
    }).catch(function () { wrPhotos = {}; });
    return wrPhotosP;
  }
  function wrappedOpenFoto() {
    // Höchstens 1,2 s ab dem Antippen auf Fotos warten — das gilt für wrapped.json UND das erste Bild.
    // Ist das Netz langsamer, startet das Wrapped mit den Zeichnungen; spätere Folien bekommen ihr Foto, sobald es da ist.
    var t0 = Date.now(), wait = function (ms) { return new Promise(function (res) { setTimeout(res, Math.max(0, ms)); }); };
    Promise.all([prep(), Promise.race([wManifest(), wait(1200)])]).then(function (r) {
      var me = wr = { slides: wrappedSlides(r[0]), i: 0 };
      wLoad(WKIWI).then(function (ok) { var e = document.getElementById("wrapped"); if (ok && e && wr === me) e.classList.add("kw-ok"); });
      var plans = me.slides.map(function (s) { return wPlan(s.photo); });
      var first = plans[0] ? wPrefetch(plans[0]) : Promise.resolve(true);
      var shown = false, go = function () { if (!shown && wr === me) { shown = true; wrappedPaint(); if (K().syncBack) K().syncBack(); } };
      Promise.race([first, wait(1200 - (Date.now() - t0))]).then(go);
      var rest = function (list) { list.reduce(function (chain, p2) { return p2 ? chain.then(function () { return wr === me ? wPrefetch(p2) : null; }) : chain; }, Promise.resolve()); };
      if (wMan) first.then(function () { rest(plans.slice(1)); });
      else wManifest().then(function () { if (wr === me && wMan) rest(me.slides.slice(me.i + 1).map(function (s) { return wPlan(s.photo); })); });
    });
  }
  // Wrapped wird erst freigeschaltet, wenn eine Polarsteps-Route importiert ist
  function wrappedReady() { var t = window.TripCashPolar ? window.TripCashPolar.track() : null; return !!(t && t.steps && t.steps.length); }
  function wrappedOpen() {
    if (!wrappedReady()) { var b = document.createElement("button"); b.setAttribute("data-a", "polar-open"); b.style.display = "none"; document.getElementById("app").appendChild(b); b.click(); b.remove(); K().toast(L("🔒 Erst Polarsteps importieren — dann gibt's dein Wrapped!", "🔒 Import Polarsteps first — then your Wrapped unlocks!")); return; }
    wrappedOpenFoto();
  }
  // Zurück-Taste vom Handy schließt das Wrapped (ui.js fragt TripCashBack ab)
  window.TripCashBack = { open: function () { return !!wr; }, close: function () { wr = null; wrappedPaint(); } };
  document.addEventListener("click", function (evt) {
    var el = evt.target.closest && evt.target.closest("[data-a]");
    if (!el) return;
    var a = el.getAttribute("data-a");
    if (a === "wrapped-open") wrappedOpen();
    else if (!wr) return;
    else if (a === "wrapped-close") { wr = null; wrappedPaint(); }
    else if (a === "wrapped-again") { wr.i = 0; wrappedPaint(); }
    else if (a === "wrapped-poster") { wr = null; wrappedPaint(); var b = document.createElement("button"); b.setAttribute("data-a", "share-trip"); b.style.display = "none"; document.getElementById("app").appendChild(b); b.click(); b.remove(); }
  });
  document.addEventListener("keydown", function (evt) {
    if (!wr) return;
    if (evt.key === "Escape") { wr = null; wrappedPaint(); }
    else if (evt.key === "ArrowRight" && wr.i < wr.slides.length - 1) { wr.i++; wrappedPaint(); }
    else if (evt.key === "ArrowLeft" && wr.i > 0) { wr.i--; wrappedPaint(); }
  });

  window.TripCashShare = {
    // Fenster öffnen: Poster frisch zeichnen, altes PDF verwerfen
    wrapped: wrappedOpen,
    open: function () { st.pdf = null; st.pdfErr = false; st.busy = true; makePoster(); },
    sheetBody: function () { return inner(); }, wrappedReady: function () { return wrappedReady(); },
    // Für Tests / Konsole
    _collect: collect, _poster: function (style) { return prep().then(function (r) { return drawPoster(collect(), r, style || "dark"); }); },
    _pdf: function () { return prep().then(function (r) { var p = buildReport(collect(), r); return renderPages(p, "Test").then(function (b) { return { blob: b, pages: p.length }; }); }); }
  };
})();
