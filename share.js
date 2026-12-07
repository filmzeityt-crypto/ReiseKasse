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
      stops: stops, places: seen, placeN: placeN, visits: visits, km: km, cats: cats, catN: catN, months: months, monthCats: monthCats,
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
    // Route
    if (pts.length > 1) {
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
      '<button class="btn dark tp-wr" data-a="wrapped-open">✨ ' + brandName() + " Wrapped " + (e ? "— your trip recap" : "— dein Reise-Rückblick") + "</button>" +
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

  /* ---------- TripCash Wrapped: animierte Storys (wie Instagram) ----------
     Jede Folie hat ihre eigene Grafik (SVG + CSS-Animation), läuft nach DUR ms
     von selbst weiter. Tippen rechts = weiter, links = zurück, gedrückt halten = Pause. */
  var wr = null; // { slides, i, rings, poster }
  var DUR = 7000;
  function wEsc(t) { return K().esc(t); }
  function cnt(v, fmt, d) { return '<span class="w-cnt" data-count="' + v + '" data-fmt="' + fmt + '" data-delay="' + (d || 0) + '">' + fmtCnt(0, fmt) + "</span>"; }
  function fmtCnt(v, fmt) { return fmt === "money" ? m0(v) : fmt === "km" ? K().kmFmt(v) : num(v); }
  function inn(html, d, cls) { return '<div class="w-in' + (cls ? " " + cls : "") + '" style="--d:' + (d || 0) + 's">' + html + "</div>"; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  // fallende Emojis / Konfetti
  function particles(list, n, cls) {
    var h = '<div class="w-parts">';
    for (var i = 0; i < n; i++) {
      var e = list[i % list.length];
      h += '<i class="' + (cls || "w-p") + '" style="left:' + rnd(-4, 96).toFixed(1) + "%;--t:" + rnd(4, 9).toFixed(2) + "s;--d:" + rnd(-8, 0).toFixed(2) + "s;--s:" + rnd(0.7, 1.5).toFixed(2) + ";--r:" + Math.round(rnd(-200, 200)) + "deg" + (cls === "w-conf" ? ";background:" + e : "") + '">' + (cls === "w-conf" ? "" : e) + "</i>";
    }
    return h + "</div>";
  }
  // NZ-Karte als SVG mit sich zeichnender Route und fahrendem Camper
  function nzSvg(c, rings, W, H, van) {
    var lon0 = 166.3, lon1 = 178.7, lat0 = -47.4, lat1 = -34.3, kx = Math.cos(41 * Math.PI / 180);
    var gw = (lon1 - lon0) * kx, gh = lat1 - lat0, sc = Math.min(W / gw, H / gh), ox = (W - gw * sc) / 2, oy = (H - gh * sc) / 2;
    function px(lng, lat) { return [ox + (lng - lon0) * kx * sc, oy + (lat1 - lat) * sc]; }
    var land = rings.map(function (ring) {
      var d = "", lx = -99, ly = -99;
      ring.forEach(function (pt, i) { var q = px(pt[0], pt[1]); if (i && Math.abs(q[0] - lx) + Math.abs(q[1] - ly) < 1.2) return; d += (d ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); lx = q[0]; ly = q[1]; });
      return d + "Z";
    }).join("");
    var pts = c.stops.filter(inNZ), route = pts.map(function (p, i) { var q = px(p.lng, p.lat); return (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); }).join("");
    var keys = Object.keys(c.places).filter(function (k2) { return inNZ(c.places[k2]); });
    var dots = keys.map(function (k2, i) { var p = c.places[k2], q = px(p.lng, p.lat); return '<circle class="w-dot" cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="4" style="--d:' + (0.6 + i * 2.4 / Math.max(1, keys.length)).toFixed(2) + 's"/>'; }).join("");
    var last = pts.length ? px(pts[pts.length - 1].lng, pts[pts.length - 1].lat) : null;
    return '<svg class="w-map" viewBox="0 0 ' + W + " " + H + '"><defs><filter id="wglow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
      '<path class="w-land" d="' + land + '"/>' +
      (pts.length > 1 ? '<path id="wroute" class="w-route" pathLength="1" d="' + route + '" filter="url(#wglow)"/>' : "") + dots +
      (last ? '<circle class="w-ping" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="9"/>' : "") +
      (van && pts.length > 1 ? '<text class="w-van" font-size="22" text-anchor="middle" dy="7">🚐<animateMotion dur="3.4s" begin="0.3s" fill="freeze" calcMode="paced"><mpath href="#wroute"/></animateMotion></text>' : "") +
      "</svg>";
  }
  function donut(cats, tot) {
    var acc = 0;
    var segs = cats.map(function (ct) {
      var f = ct.value / tot * 100, s = '<circle r="70" cx="90" cy="90" pathLength="100" stroke="' + R.catFor(ct.id).color + '" stroke-dasharray="' + Math.max(0, f - 0.6).toFixed(2) + ' 100" stroke-dashoffset="' + (-acc).toFixed(2) + '"/>';
      acc += f; return s;
    }).join("");
    return '<svg class="w-donut" viewBox="0 0 180 180"><defs><mask id="wdm"><circle class="w-dmask" r="70" cx="90" cy="90" pathLength="100"/></mask></defs><g mask="url(#wdm)" transform="rotate(-90 90 90)">' + segs + "</g></svg>";
  }
  function flatWhite() {
    var st = R.getState(), b = st.trip.baseCurrency;
    if (b === "NZD") return 5.5;
    var r = st.rates.NZD; return r > 0 ? 5.5 * r : 0;
  }

  function wrappedSlides(rings) {
    var c = collect(), k = K(), sl = [], name = c.s.trip.name || L("deine Reise", "your trip"), tot = c.d.totalBase || 1;
    var map = mapUsable(c, rings);
    function S(bg, html, fx) { sl.push({ bg: bg, html: html, fx: fx || "" }); }
    // 1 Intro
    S("w-a", (map ? '<div class="w-mapbox w-in" style="--d:.1s">' + nzSvg(c, rings, 260, 330, false) + "</div>" : inn('<div class="w-hero-ic">🌏</div>', 0.1)) +
      inn('<div class="w-kick">' + brandName() + " Wrapped ✨</div>", 0.5) +
      inn('<div class="w-big w-title">' + wEsc(name) + "</div>", 0.8) +
      inn('<div class="w-sub">' + rangeTxt(c) + " · " + cnt(dayCount(c), "num", 1.2) + " " + L("Tage", "days") + "</div>", 1.1) +
      inn('<div class="w-tap">' + L("Tippen = weiter · halten = Pause", "Tap = next · hold = pause") + "</div>", 1.8));
    if (!c.ex.length) { S("w-b", inn('<div class="w-hero-ic">🧳</div>', 0.1) + inn('<div class="w-big">' + L("Noch leer", "Still empty") + "</div>", 0.3) + inn('<div class="w-sub">' + L("Trag ein paar Ausgaben ein — dann gibt's hier deinen Rückblick.", "Log a few expenses — then your recap shows up here.") + "</div>", 0.5)); return sl; }
    // 2 Gesamt + Flat Whites
    var fw = flatWhite(), cups = fw > 0 ? Math.round(c.d.totalBase / fw) : 0, per = cups > 60 ? Math.ceil(cups / 60) : 1, shown = Math.min(60, Math.ceil(cups / per));
    var cupGrid = cups > 0 ? '<div class="w-cups">' + Array.apply(null, Array(shown)).map(function (_, i) { return '<i style="--d:' + (1.6 + i * 0.035).toFixed(2) + 's">☕</i>'; }).join("") + "</div>" +
      inn('<div class="w-note">' + L("Das wären ", "That's ") + "<b>" + cnt(cups, "num", 1.6) + "</b>" + L(" Flat Whites", " flat whites") + (per > 1 ? L(" (1 Tasse = " + per + ")", " (1 cup = " + per + ")") : "") + " 🤯</div>", 1.5) : "";
    S("w-b", inn('<div class="w-kick">' + L("Insgesamt ausgegeben", "Spent in total") + "</div>", 0.1) +
      inn('<div class="w-big w-huge">' + cnt(c.d.totalBase, "money", 0.3) + "</div>", 0.2, "w-pop") +
      inn('<div class="w-sub">Ø ' + cnt(c.d.avgPerDay, "money", 0.8) + L(" pro Tag · ", " a day · ") + cnt(c.ex.length, "num", 0.8) + L(" Einträge", " entries") + "</div>", 0.7) + cupGrid,
      particles(["💸", "🪙", "💵", "💶"], 16));
    // 3 Kategorien
    if (c.cats.length) {
      var t = c.cats[0], cat = R.catFor(t.id);
      S("w-c", inn('<div class="w-kick">' + L("Dein Geld ging vor allem für …", "Most of your money went on …") + "</div>", 0.1) +
        '<div class="w-donutbox w-in" style="--d:.3s">' + donut(c.cats, tot) + '<div class="w-dc"><span class="w-pop" style="--d:1.6s">' + cat.emoji + "</span><b>" + cnt(Math.round(t.value / tot * 100), "num", 1.4) + " %</b></div></div>" +
        inn('<div class="w-big w-mid">' + wEsc(k.tr(cat.label)) + "</div>", 1.7) +
        '<div class="w-bars">' + c.cats.slice(0, 5).map(function (ct, j) {
          var cc = R.catFor(ct.id);
          return '<div class="w-bar w-in" style="--d:' + (2 + j * 0.18).toFixed(2) + 's"><span>' + cc.emoji + " " + wEsc(k.tr(cc.label)) + '</span><i><u style="width:' + Math.max(4, ct.value / c.cats[0].value * 100).toFixed(1) + "%;background:" + cc.color + ";--d:" + (2.1 + j * 0.18).toFixed(2) + 's"></u></i><b>' + m0(ct.value) + "</b></div>";
        }).join("") + "</div>");
    }
    // 4 Teuerster Tag + Heatmap
    if (c.top) {
      var dts = [], d0 = c.start; while (K().weekday(d0) !== 1) d0 = addD(d0, -1);
      for (var dd = d0, g = 0; dd <= c.end && g < 420; dd = addD(dd, 1), g++) dts.push(dd);
      var vals = dts.map(function (x) { return c.byDay[x] || 0; }).filter(function (v) { return v > 0; }).sort(function (a, b) { return a - b; });
      var q = [0.25, 0.5, 0.75, 0.92].map(function (f) { return vals[Math.min(vals.length - 1, Math.floor(vals.length * f))] || 0; });
      var cols = Math.ceil(dts.length / 7), cell = Math.max(5, Math.min(16, Math.floor(300 / cols) - 2));
      var heat = '<div class="w-heat" style="--c:' + cols + ";--cs:" + cell + 'px">' + dts.map(function (x, i) {
        var v = c.byDay[x] || 0, l = v > 0 ? 1 + q.filter(function (t2) { return v > t2; }).length : 0;
        return '<i class="l' + l + (x === c.top.date ? " top" : "") + (x < c.start || x > c.end ? " out" : "") + '" style="--d:' + (0.3 + Math.min(i, 400) * 0.004).toFixed(3) + 's"></i>';
      }).join("") + "</div>";
      S("w-d", inn('<div class="w-kick">' + L("Dein teuerster Tag", "Your priciest day") + " 🔥</div>", 0.1) + '<div class="w-in" style="--d:.2s">' + heat + "</div>" +
        inn('<div class="w-big">' + cnt(c.top.v, "money", 2.2) + "</div>", 2.1, "w-pop") +
        inn('<div class="w-sub">' + K().WD_LONG[K().weekday(c.top.date)].replace(/^./, function (x) { return x; }) + ", " + k.dDE(c.top.date, true) + "</div>", 2.4) +
        inn('<div class="w-chip">' + L("Größter Posten: ", "Biggest item: ") + "<b>" + wEsc(c.top.e.note || c.top.e.sub || catLabel(c.top.e.category)) + "</b> · " + m0(R.convertExpense(c.top.e)) + "</div>", 2.7),
        particles(["🔥"], 10));
    }
    // 5 Sparsamste Woche
    if (c.cheap) {
      var wk = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return { d: addD(c.cheap.from, i), v: c.byDay[addD(c.cheap.from, i)] || 0 }; });
      var hi = Math.max(c.d.avgPerDay * 1.4, Math.max.apply(null, wk.map(function (x) { return x.v; })), 1);
      var wdS = en() ? ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] : k.WD;
      S("w-e", inn('<div class="w-kick">' + L("Deine sparsamste Woche", "Your thriftiest week") + " 🌿</div>", 0.1) +
        '<div class="w-week w-in" style="--d:.3s"><div class="w-avg" style="bottom:' + (c.d.avgPerDay / hi * 100).toFixed(1) + '%"><span>Ø ' + m0(c.d.avgPerDay) + "</span></div>" +
        wk.map(function (x, i) { return '<div class="w-col"><i style="height:' + Math.max(2, x.v / hi * 100).toFixed(1) + "%;--d:" + (0.6 + i * 0.12).toFixed(2) + 's"></i><span>' + wdS[k.weekday(x.d)] + "</span></div>"; }).join("") + "</div>" +
        inn('<div class="w-big">' + cnt(c.cheap.v, "money", 1.6) + "</div>", 1.5, "w-pop") +
        inn('<div class="w-sub">' + L("ab ", "from ") + k.dDE(c.cheap.from, true) + " — " + L("nur ", "just ") + m0(c.cheap.v / 7) + L(" am Tag. Respekt!", " a day. Respect!") + "</div>", 1.9),
        particles(["🍃", "🌿", "🍀"], 12));
    }
    // 6 Lieblingsladen
    if (c.fav) {
      var rc = Math.min(8, c.fav.n);
      S("w-f", inn('<div class="w-kick">' + L("Dein Lieblingsladen", "Your favourite shop") + "</div>", 0.1) +
        '<div class="w-receipts">' + Array.apply(null, Array(rc)).map(function (_, i) { return '<i style="--i:' + (i - (rc - 1) / 2) + ";--d:" + (0.3 + i * 0.12).toFixed(2) + 's"><b>' + wEsc(c.fav.name) + "</b><u></u><u></u><u></u></i>"; }).join("") + "</div>" +
        '<div class="w-cart">🛒</div>' +
        inn('<div class="w-big w-mid">' + wEsc(c.fav.name) + "</div>", 1.4, "w-pop") +
        inn('<div class="w-sub"><b class="w-xl">' + cnt(c.fav.n, "num", 1.7) + "×</b> " + L("warst du da", "visits") + " · " + cnt(c.fav.v, "money", 1.7) + "</div>", 1.7));
    }
    // 7 Monate
    var mos = Object.keys(c.months).sort();
    if (mos.length > 1) {
      var mx = Math.max.apply(null, mos.map(function (m) { return c.months[m]; })), top = mos.filter(function (m) { return c.months[m] === mx; })[0];
      var shownM = mos.slice(-10);
      S("w-g", inn('<div class="w-kick">' + L("Dein teuerster Monat", "Your priciest month") + "</div>", 0.1) +
        '<div class="w-months w-in" style="--d:.2s">' + shownM.map(function (m, i) {
          var nm = k.monthName(m).split(" ")[0].slice(0, 3);
          return '<div class="w-col' + (m === top ? " top" : "") + '">' + (m === top ? '<em style="--d:' + (0.5 + i * 0.12 + 0.8).toFixed(2) + 's">👑</em>' : "") + '<i style="height:' + Math.max(3, c.months[m] / mx * 80).toFixed(1) + "%;--d:" + (0.5 + i * 0.12).toFixed(2) + 's"></i><span>' + nm + "</span></div>";
        }).join("") + "</div>" +
        inn('<div class="w-big w-mid">' + wEsc(k.monthName(top)) + "</div>", 1.8, "w-pop") +
        inn('<div class="w-sub">' + cnt(mx, "money", 2) + "</div>", 2));
    }
    // 8 Unterwegs
    if (c.placeN > 1 || c.km) {
      var subs = [];
      if (c.placeN > 1) subs.push(cnt(c.placeN, "num", 1.2) + L(" Orte · ", " places · ") + wEsc(c.stops[0].name) + " → " + wEsc(c.stops[c.stops.length - 1].name));
      if (c.km && c.km.costKm > 0) subs.push("⛽ " + m2(c.km.costKm) + L(" pro km", " per km"));
      S("w-h", inn('<div class="w-kick">' + L("Unterwegs", "On the road") + "</div>", 0.1) +
        (map ? '<div class="w-mapbox w-in" style="--d:.15s">' + nzSvg(c, rings, 260, 300, true) + "</div>" : inn('<div class="w-hero-ic w-drive">🚐</div>', 0.2)) +
        inn('<div class="w-big">' + (c.km ? cnt(c.km.total, "km", 0.6) : cnt(c.placeN, "num", 0.6) + L(" Orte", " places")) + "</div>", 0.5, "w-pop") +
        inn('<div class="w-sub">' + subs.join("<br>") + "</div>", 1) +
        (c.km ? inn('<div class="w-chip">' + L("Das ist ", "That's ") + (c.km.total / 40075 * 100).toFixed(1).replace(".", en() ? "." : ",") + L(" % einmal um die Erde 🌍", " % of the way around the earth 🌍") + "</div>", 1.4) : ""));
    }
    // 9 Arbeit
    if (c.earned > 0) {
      var best = c.emps[0], mxE = Math.max(c.earned, c.d.totalBase, 1);
      S("w-i", inn('<div class="w-kick">' + L("Verdient vs. ausgegeben", "Earned vs. spent") + "</div>", 0.1) +
        '<div class="w-vs w-in" style="--d:.2s"><div class="w-col good"><i style="height:' + (c.earned / mxE * 72).toFixed(1) + '%;--d:.4s"><b>' + cnt(c.earned, "money", 0.6) + '</b></i><span>💼 ' + L("Verdient", "Earned") + '</span></div><div class="w-col bad"><i style="height:' + (c.d.totalBase / mxE * 72).toFixed(1) + '%;--d:.7s"><b>' + cnt(c.d.totalBase, "money", 0.9) + '</b></i><span>💸 ' + L("Ausgegeben", "Spent") + "</span></div></div>" +
        inn('<div class="w-big">' + (c.balance >= 0 ? "+" : "−") + cnt(Math.abs(c.balance), "money", 1.8) + "</div>", 1.7, "w-pop") +
        inn('<div class="w-sub">' + L("Bilanz", "Balance") + (c.balance >= 0 ? " 💪" : "") + (best ? " · " + L("Top-Job: ", "Top job: ") + "<b>" + wEsc(best.name) + "</b>" : "") + "</div>", 2),
        c.balance >= 0 ? particles(["💰", "🤑", "💵"], 12) : "");
    }
    // 10 Outro mit Poster
    S("w-z", inn('<div class="w-kick">' + L("Das war's — fürs Erste!", "That's it — for now!") + "</div>", 0.1) +
      '<div class="w-poster w-in" style="--d:.3s"><img id="w-poster-img" alt="" /></div>' +
      inn('<div class="w-sub">' + L("Mach ein Poster draus und schick's an Familie & Freunde.", "Turn it into a poster and send it to family & friends.") + "</div>", 0.8) +
      inn('<button class="btn w-btn" data-a="wrapped-poster">🖼️ ' + L("Poster & PDF teilen", "Share poster & PDF") + '</button><button class="btn w-btn2" data-a="wrapped-again">↺ ' + L("Nochmal ansehen", "Watch again") + "</button>", 1),
      particles(["#FFC629", "#f46036", "#00b894", "#6a4ce2", "#ee7fac", "#257de0", "#ffffff"], 40, "w-conf"));
    return sl;
  }

  var countRaf = 0;
  function runCounts(root) {
    cancelAnimationFrame(countRaf);
    var els = Array.prototype.slice.call(root.querySelectorAll("[data-count]")), t0 = performance.now();
    function step(now) {
      var busy = false;
      els.forEach(function (el) {
        var to = +el.getAttribute("data-count"), dl = +el.getAttribute("data-delay") * 1000, f = Math.min(1, Math.max(0, (now - t0 - dl) / 1500));
        if (f < 1) busy = true;
        var e2 = 1 - Math.pow(1 - f, 3);
        el.textContent = fmtCnt(to * e2, el.getAttribute("data-fmt"));
      });
      if (busy && wr) countRaf = requestAnimationFrame(step);
    }
    countRaf = requestAnimationFrame(step);
  }
  function wrappedPaint() {
    var el = document.getElementById("wrapped");
    if (!wr) { if (el) el.remove(); cancelAnimationFrame(countRaf); return; }
    if (!el) {
      el = document.createElement("div"); el.id = "wrapped"; el.setAttribute("translate", "no"); el.setAttribute("role", "dialog");
      document.body.appendChild(el); bindWrapped(el);
    }
    var x = wr.slides[wr.i], last = wr.i === wr.slides.length - 1;
    el.className = "wrapped " + x.bg;
    el.innerHTML = '<div class="w-bg"><i class="b1"></i><i class="b2"></i><i class="b3"></i></div>' + x.fx +
      '<div class="w-frame"><div class="w-prog">' + wr.slides.map(function (_, j) { return "<i" + (j < wr.i ? ' class="done"' : j === wr.i ? ' class="on"' : "") + ">" + (j === wr.i ? '<b style="--dur:' + DUR + 'ms"' + (last ? ' class="full"' : "") + "></b>" : "") + "</i>"; }).join("") + "</div>" +
      '<button class="w-x" data-a="wrapped-close" aria-label="' + L("Schließen", "Close") + '">✕</button>' +
      '<div class="w-slide">' + x.html + "</div></div>";
    runCounts(el);
    var img = el.querySelector("#w-poster-img");
    if (img) { if (wr.poster) img.src = wr.poster; else drawPosterUrl().then(function (u) { wr && (wr.poster = u); var i2 = document.getElementById("w-poster-img"); if (i2 && u) i2.src = u; }); }
    var bar = el.querySelector(".w-prog b");
    if (bar && !last) bar.addEventListener("animationend", function () { if (wr && !last) { wr.i++; wrappedPaint(); } });
  }
  function drawPosterUrl() {
    return prep().then(function (r) { return drawPoster(collect(), r, "dark").toDataURL("image/jpeg", 0.85); }).catch(function () { return ""; });
  }
  // Tippen links/rechts, halten = Pause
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
  function wrappedOpen() {
    prep().then(function (rings) { wr = { slides: wrappedSlides(rings), i: 0, rings: rings }; wrappedPaint(); });
  }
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
    sheetBody: function () { return inner(); },
    // Für Tests / Konsole
    _collect: collect, _poster: function (style) { return prep().then(function (r) { return drawPoster(collect(), r, style || "dark"); }); },
    _pdf: function () { return prep().then(function (r) { var p = buildReport(collect(), r); return renderPages(p, "Test").then(function (b) { return { blob: b, pages: p.length }; }); }); }
  };
})();
