/* TripCash — Statistik-Seite.
   Alle Diagramme sind handgezeichnetes SVG: dünne Balken mit runden Enden an
   der Datenseite, ein Tooltip pro Balken (antippen), Kategorien immer in
   ihrer festen Farbe und mit Beschriftung (nie Farbe allein). */

(function () {
  "use strict";

  function K() { return window.TripCashKit; }
  var openTables = {};
  var heatMode = "money"; // "money" | "km"

  /* --- Kalender-Heatmap: jeder Tag ein Kästchen, je teurer desto kräftiger --- */
  function heatCalendar(values, fmt, start, end, kind) {
    var k = K(), en = k.isEn();
    var nz = Object.keys(values).filter(function (d) { return values[d] > 0; }).map(function (d) { return values[d]; }).sort(function (a, b) { return a - b; });
    if (!nz.length) return '<p class="hint">' + (en ? "No data yet." : "Noch keine Daten.") + "</p>";
    // 5 Stufen nach Quantilen der Tage mit Ausgaben (Ausreißer verzerren so nicht)
    var q = [0.2, 0.4, 0.6, 0.8].map(function (f) { return nz[Math.min(nz.length - 1, Math.floor(nz.length * f))]; });
    function level(v) { if (!(v > 0)) return 0; var l = 1; q.forEach(function (t) { if (v > t) l++; }); return Math.min(5, l); }
    var today = window.Reisekasse.todayISO();
    var html = '<div class="hcal-wrap">';
    var m = start.slice(0, 7), last = end.slice(0, 7);
    var WD = en ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] : ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
    var guard = 0;
    while (m <= last && guard++ < 40) {
      var first = new Date(m + "-01T12:00:00"), dim = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
      var off = (first.getDay() + 6) % 7, sum = 0, cells = "";
      for (var i = 0; i < off; i++) cells += "<i></i>";
      for (var d = 1; d <= dim; d++) {
        var iso = m + "-" + (d < 10 ? "0" : "") + d, v = values[iso] || 0, inside = iso >= start && iso <= end;
        sum += inside ? v : 0;
        cells += inside
          ? '<button class="hc l' + level(v) + (iso === today ? " today" : "") + '" data-a="day-detail" data-v="' + iso + '" data-tip="' + k.esc(k.dDE(iso, true)) + '" data-tip2="' + k.esc(fmt(v)) + '"><span>' + d + "</span></button>"
          : '<i class="out"><span>' + d + "</span></i>";
      }
      html += '<div class="hcal"><div class="hcal-h"><b>' + k.esc(k.monthName(m)) + "</b><span>" + k.esc(fmt(sum)) + "</span></div>" +
        '<div class="hcal-g">' + WD.map(function (w) { return '<em>' + w + "</em>"; }).join("") + cells + "</div></div>";
      var nx = new Date(m + "-15T12:00:00"); nx.setMonth(nx.getMonth() + 1); m = window.tcISO(nx).slice(0, 7);
    }
    html += "</div>";
    html += '<div class="hcal-legend"><span>' + (en ? "less" : "wenig") + '</span><i class="hc l1"></i><i class="hc l2"></i><i class="hc l3"></i><i class="hc l4"></i><i class="hc l5"></i><span>' + (en ? "more" : "viel") + "</span>" +
      '<span class="hcal-note">' + (en ? "Grey = nothing " + (kind === "km" ? "driven" : "spent") : "Grau = nichts " + (kind === "km" ? "gefahren" : "ausgegeben")) + "</span></div>";
    return html;
  }

  // Balken mit runder Oberkante, unten am Nullpunkt flach
  function barPath(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    if (h <= 0) return "";
    return "M" + x + "," + (y + h) + "V" + (y + r) + "Q" + x + "," + y + " " + (x + r) + "," + y +
      "H" + (x + w - r) + "Q" + (x + w) + "," + y + " " + (x + w) + "," + (y + r) + "V" + (y + h) + "Z";
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var n = v / p;
    var m = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].filter(function (x) { return x >= n; })[0];
    return m * p;
  }
  function short(v) {
    if (v >= 10000) return Math.round(v / 1000) + "k";
    if (v >= 1000) { var sv = (Math.round(v / 100) / 10).toString(); return (K().isEn() ? sv : sv.replace(".", ",")) + "k"; }
    return String(Math.round(v));
  }

  function section(title, body, extra) {
    return '<div class="sec"><div class="sec-head"><h2 class="sec-title">' + title + "</h2>" + (extra || "") + '</div><div class="card">' + body + "</div></div>";
  }

  function tableToggle(id, rows) {
    var k = K();
    var open = !!openTables[id];
    return '<button class="table-toggle" data-a="stat-table" data-id="' + id + '" aria-expanded="' + open + '">' + (open ? "Tabelle ausblenden" : "Als Tabelle zeigen") + "</button>" +
      (open ? '<table class="dtable">' + rows.map(function (r) {
        return (r[2] ? '<tr class="tap" data-a="day-detail" data-v="' + r[2] + '">' : "<tr>") + "<td>" + k.esc(r[0]) + "</td><td>" + k.esc(r[1]) + "</td></tr>";
      }).join("") + "</table>" : "");
  }

  /* --- Verlauf pro Tag (vertikale Balken + Ø-Linie) ---
     Lange Reisen: feste Balkenbreite, seitlich wischbar, startet beim neuesten Tag.
     Einzelne Ausreißer (z. B. Auto) drücken die Skala nicht platt, sie werden oben gekappt. */
  function dailyChart(days, avg) {
    var k = K();
    var n = days.length;
    var padL = 34, padB = 22, padT = 16, h = 180;
    var gap = n > 40 ? 3 : n > 15 ? 4 : 8;
    var bw = n > 40 ? 7 : Math.max(5, Math.min(28, (300 - padL - 8) / n - gap));
    var w = Math.max(300, padL + n * (bw + gap) + 8);
    var vals = days.map(function (d) { return d.v; }).filter(function (v) { return v > 0; }).sort(function (a, b) { return a - b; });
    var maxV = vals.length ? vals[vals.length - 1] : 0;
    var p95 = vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.95))] : 0;
    var top = maxV > p95 * 2.5 && vals.length >= 10 ? Math.max(p95 * 1.3, avg * 1.2) : maxV;
    var max = niceMax(Math.max(top, avg, 1));
    var ih = h - padB - padT;
    function y(v) { return padT + ih - Math.min(v, max) / max * ih; }
    var grid = [0, 0.5, 1].map(function (f) {
      var yy = y(max * f);
      return '<line class="grid" x1="' + padL + '" x2="' + w + '" y1="' + yy + '" y2="' + yy + '" /><text x="' + (padL - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + short(max * f) + "</text>";
    }).join("");
    var step = Math.max(1, Math.ceil(40 / (bw + gap)));
    if (n > 40) step = 7; // wöchentliche Beschriftung
    var R = window.Reisekasse;
    var bars = days.map(function (d, i) {
      var x = padL + 4 + i * (bw + gap);
      var cut = d.v > max;
      var hh = d.v > 0 ? Math.max(3, ih * Math.min(d.v, max) / max) : 0;
      var tip = k.WD[k.weekday(d.date)] + " " + k.dDE(d.date, true);
      // Balken nach Kategorien gestapelt (gleiche Farben wie überall in der App)
      var stack = "";
      if (hh) {
        var yTop = y(0) - hh, acc = 0;
        stack = "<g>" + R.CATEGORIES.map(function (c) {
          var v = (d.cats || {})[c.id] || 0;
          if (v <= 0) return "";
          var segH = hh * v / d.v, yy = y(0) - acc - segH;
          acc += segH;
          return '<rect x="' + x + '" y="' + yy.toFixed(1) + '" width="' + bw + '" height="' + Math.max(0.8, segH).toFixed(1) + '" style="fill:' + R.catColor(c.id) + '" />';
        }).join("") + "</g>";
        if (d.v === maxV) stack += '<circle cx="' + (x + bw / 2) + '" cy="' + (yTop - 5) + '" r="2.6" style="fill:var(--signal)" />';
      }
      return stack +
        (cut ? '<path d="M' + (x - 1) + "," + (padT + 5) + " l" + (bw / 2 + 1) + ",-5 l" + (bw / 2 + 1) + ',5 z" style="fill:var(--signal)" />' : "") +
        '<rect x="' + (x - gap / 2) + '" y="' + padT + '" width="' + (bw + gap) + '" height="' + ih + '" fill="transparent" data-a="day-detail" data-v="' + d.date + '" data-tip="' + k.esc(tip) + '" data-tip2="' + k.esc(k.money(d.v)) + '" />' +
        (i % step === 0 ? '<text x="' + (x + bw / 2) + '" y="' + (h - 6) + '" text-anchor="middle">' + d.date.slice(8, 10) + "." + d.date.slice(5, 7) + "</text>" : "");
    }).join("");
    var avgLine = avg > 0 ? '<line class="avg" x1="' + padL + '" x2="' + w + '" y1="' + y(avg) + '" y2="' + y(avg) + '" /><text x="' + (w - 2) + '" y="' + (y(avg) - 5) + '" text-anchor="end" style="fill:var(--ink);font-weight:600">Ø ' + short(avg) + "</text>" : "";
    var wide = w > 300;
    return '<div class="chart-scroll"' + (wide ? " data-end" : "") + '><svg class="chart" viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '"' +
      (wide ? ' style="width:' + w + 'px;max-width:none"' : "") + ' role="img" aria-label="Ausgaben pro Tag">' + grid + bars + avgLine + "</svg></div>" +
      (top < maxV ? '<p class="hint" style="margin-top:4px">▲ = <span>Tag über</span> ' + k.money(max) + " <span>(Balken gekappt, damit der Rest lesbar bleibt)</span></p>" : "") +
      (wide ? '<p class="hint" style="margin-top:4px">← Wischen für frühere Tage</p>' : "");
  }

  /* --- Kumuliert vs. Budget (eine Achse, zwei Linien gleicher Einheit) --- */
  function burnChart(days, budget, endDate, startDate) {
    var k = K();
    var total = k.daysBetween(startDate, endDate) + 1;
    var padL = 40, padB = 22, padT = 12, h = 170, w = 320;
    var cum = 0;
    var pts = days.map(function (d) { cum += d.v; return { date: d.date, v: cum }; });
    var max = niceMax(Math.max(budget, cum) * 1.05);
    var ih = h - padB - padT, iw = w - padL - 10;
    function x(i) { return padL + (total <= 1 ? 0 : i / (total - 1) * iw); }
    function y(v) { return padT + ih - v / max * ih; }
    var grid = [0, 0.5, 1].map(function (f) {
      var yy = y(max * f);
      return '<line class="grid" x1="' + padL + '" x2="' + w + '" y1="' + yy + '" y2="' + yy + '" /><text x="' + (padL - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + short(max * f) + "</text>";
    }).join("");
    var plan = '<line x1="' + x(0) + '" y1="' + y(0) + '" x2="' + x(total - 1) + '" y2="' + y(budget) + '" style="stroke:var(--muted);stroke-width:2;stroke-dasharray:5 5" />';
    var budLine = '<line x1="' + padL + '" x2="' + w + '" y1="' + y(budget) + '" y2="' + y(budget) + '" style="stroke:var(--bad);stroke-width:1.5;opacity:.7" />' +
      '<text x="' + (padL + 4) + '" y="' + (y(budget) - 5) + '" style="fill:var(--bad);font-weight:600">Budget ' + short(budget) + "</text>";
    var line = pts.map(function (p) {
      var i = k.daysBetween(startDate, p.date);
      return (i < 0 ? 0 : i) + "," + p.v;
    });
    var d = line.map(function (s, j) { var a = s.split(","); return (j ? "L" : "M") + x(+a[0]).toFixed(1) + "," + y(+a[1]).toFixed(1); }).join("");
    var last = pts[pts.length - 1];
    var lastI = last ? Math.max(0, k.daysBetween(startDate, last.date)) : 0;
    var dots = pts.map(function (p) {
      var i = Math.max(0, k.daysBetween(startDate, p.date));
      return '<circle cx="' + x(i) + '" cy="' + y(p.v) + '" r="9" fill="transparent" data-tip="bis ' + k.esc(k.dDE(p.date)) + '" data-tip2="' + k.esc(k.money(p.v)) + '" />';
    }).join("");
    return '<svg class="chart" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="Ausgaben aufsummiert im Vergleich zum Budget-Plan">' + grid + plan + budLine +
      '<path d="' + d + '" fill="none" style="stroke:var(--ink);stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round" />' +
      (last ? '<circle cx="' + x(lastI) + '" cy="' + y(last.v) + '" r="5" style="fill:var(--signal);stroke:var(--card);stroke-width:2" />' : "") + dots +
      '<text x="' + padL + '" y="' + (h - 6) + '">' + k.dDE(startDate) + '</text><text x="' + w + '" y="' + (h - 6) + '" text-anchor="end">' + k.dDE(endDate) + "</text></svg>" +
      '<div class="legend" style="grid-template-columns:1fr 1fr;display:grid;gap:4px;margin-top:8px">' +
      '<span class="hint"><b style="color:var(--ink)">━</b> ausgegeben</span><span class="hint">┅ Plan, um genau im Budget zu landen</span></div>';
  }

  function hbars(items, colorFn, valueFmt, action) {
    var k = K();
    var max = Math.max.apply(null, items.map(function (i) { return i.v; }).concat([0.0001]));
    return items.map(function (i) {
      var tag = action ? "button" : "div";
      return "<" + tag + ' class="hbar" style="width:100%;border:none;background:none;color:inherit;text-align:left;padding:6px 0"' + (action ? ' data-a="' + action + '" data-cat="' + i.id + '"' : "") + ">" +
        '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">' + k.esc(i.label) +
          (i.top ? '<span class="hb-top"><i style="background:' + i.top.color + '"></i>' + k.esc(i.top.label) + "</span>" : "") + "</span>" +
        (i.segs ? '<span class="trk"><span class="trk-stack" style="width:' + Math.max(1.5, i.v / max * 100) + '%">' + i.segs.map(function (sg) {
            return '<i style="flex:' + sg.v.toFixed(2) + " 0 0;background:" + sg.color + '"></i>';
          }).join("") + "</span></span>"
          : '<span class="trk"><i style="width:' + Math.max(1.5, i.v / max * 100) + "%;background:" + colorFn(i) + '"></i></span>') +
        "<b>" + valueFmt(i) + (action ? ' <span class="hb-go">›</span>' : "") + "</b></" + tag + ">";
    }).join("");
  }

  function render(s, ui) {
    var k = K(), R = window.Reisekasse;
    var base = s.trip.baseCurrency;
    var hasRefund = s.expenses.some(function (e) { return e.reimbursed && k.isExpense(e); });
    var scopeAll = hasRefund && ui.scope === "all";
    var ex = s.expenses.filter(function (e) { return k.isExpense(e) && (scopeAll || !e.reimbursed); });
    if (!ex.length) {
      return '<div class="empty"><h3>Noch keine Zahlen</h3><p>Sobald du Ausgaben einträgst, siehst du hier, wohin dein Geld geht — pro Tag, Kategorie und Wochentag.</p>' +
        '<button class="btn" data-a="add">' + k.icon("plus", 20) + " Ausgabe eintragen</button></div>";
    }
    var d = R.computeDerived("all", scopeAll);
    var conv = function (e) { return R.convertExpense(e); };
    var html = "";
    var en = k.isEn();
    html += '<button class="notice pay-card share-card" data-a="share-trip" translate="no"><span class="inst-ic">🖼️</span><div class="grow"><b>' + (en ? "Trip poster & PDF" : "Reise-Poster & PDF") + '</b><span class="hint">' +
      (en ? "Your trip as a picture or PDF report — to share." : "Deine Reise als Bild oder PDF-Bericht — zum Teilen.") + "</span></div>" + k.icon("chev", 18) + "</button>";
    var wrOk = window.TripCashShare && window.TripCashShare.wrappedReady && window.TripCashShare.wrappedReady();
    html += '<button class="notice pay-card share-card wr-card' + (wrOk ? "" : " locked") + '" data-a="wrapped-open" translate="no"><span class="inst-ic">' + (wrOk ? "✨" : "🔒") + '</span><div class="grow"><b>' + (window.Reisekasse.getSettings().nzMode ? "YourTripNZ" : "TripCash") + ' Wrapped</b><span class="hint">' +
      (wrOk ? (en ? "Your trip recap as stories: priciest day, favourite shop, km, pay …" : "Dein Reise-Rückblick als Storys: teuerster Tag, Lieblingsladen, km, Lohn …")
        : (en ? "Unlocks once you've imported your Polarsteps route — tap to import." : "Wird freigeschaltet, sobald deine Polarsteps-Route importiert ist — antippen zum Importieren.")) + "</span></div>" + k.icon("chev", 18) + "</button>";

    if (hasRefund) {
      html += '<div class="seg" style="margin-bottom:16px"><button class="' + (!scopeAll ? "on" : "") + '" data-a="stat-scope" data-v="own">Mein Geld</button>' +
        '<button class="' + (scopeAll ? "on" : "") + '" data-a="stat-scope" data-v="all">Inkl. Erstattetem</button></div>';
    }

    // ---- Tagesreihe (alle Tage von Start bis heute/Ende, auch leere)
    var byDay = {};
    var daily = ex.filter(function (e) { return !e.prepaid; });
    var byDayCat = {};
    ex.forEach(function (e) {
      if (e.prepaid) return;
      var v = conv(e);
      byDay[e.date] = (byDay[e.date] || 0) + v;
      var dc = byDayCat[e.date] || (byDayCat[e.date] = {});
      dc[e.category] = (dc[e.category] || 0) + v;
    });
    if (!daily.length) {
      return html + '<div class="kpis">' +
        '<div class="kpi"><span>Gesamt</span><b>' + k.money(d.totalBase) + "</b><small>" + ex.length + " Vorab-Ausgaben</small></div>" +
        '<div class="kpi"><span>Vorab-Fixkosten</span><b>' + k.money(d.prepaidTotal) + "</b><small>Flug, Versicherung …</small></div></div>" +
        '<div class="empty" style="margin-top:16px"><h3>Noch keine Ausgaben unterwegs</h3><p>Sobald du unterwegs etwas einträgst, erscheinen hier Tagesverlauf, Wochentage und mehr.</p></div>';
    }
    var dates = Object.keys(byDay).sort();
    var start = s.trip.startDate && s.trip.startDate < dates[0] ? s.trip.startDate : dates[0];
    var today = R.todayISO();
    var end = dates[dates.length - 1];
    var cap = s.trip.endDate && s.trip.endDate < today ? s.trip.endDate : today;
    if (cap > end && k.daysBetween(start, cap) < 400) end = cap;
    var days = [];
    for (var i = 0, dt = start; i < 400 && dt <= end; i++) {
      days.push({ date: dt, v: byDay[dt] || 0, cats: byDayCat[dt] || {} });
      var nd = new Date(dt + "T12:00:00"); nd.setDate(nd.getDate() + 1); dt = window.tcISO(nd);
    }

    // ---- Kennzahlen
    var biggest = (daily.length ? daily : ex).slice().sort(function (a, b) { return conv(b) - conv(a); })[0];
    var topDay = dates.slice().sort(function (a, b) { return byDay[b] - byDay[a]; })[0];
    var spendDays = days.filter(function (x) { return x.v > 0; });
    var cheapDay = spendDays.slice().sort(function (a, b) { return a.v - b.v; })[0];
    var median = (function () {
      var v = spendDays.map(function (x) { return x.v; }).sort(function (a, b) { return a - b; });
      if (!v.length) return 0;
      var m = Math.floor(v.length / 2);
      return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
    })();
    function kpi(label, val, sub, color) { return '<div class="kpi"><span>' + label + "</span><b" + (color ? ' style="color:' + color + '"' : "") + ">" + val + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</div>"; }
    html += '<div class="sec"><div class="kpis">' +
      kpi("Gesamt", k.money(d.totalBase), ex.length + (ex.length === 1 ? " Ausgabe" : " Ausgaben")) +
      kpi("Ø pro Tag", k.money(d.avgPerDay), d.dayCount + (d.dayCount === 1 ? " Tag" : " Tage") + " · Median " + k.money(median)) +
      kpi("Teuerster Tag", k.money(byDay[topDay]), k.WD[k.weekday(topDay)] + " " + k.dDE(topDay, true)) +
      kpi("Günstigster Tag", cheapDay ? k.money(cheapDay.v) : "—", cheapDay ? k.WD[k.weekday(cheapDay.date)] + " " + k.dDE(cheapDay.date, true) : "") +
      kpi("Größte Ausgabe", k.money(conv(biggest)), k.esc(biggest.note || R.catFor(biggest.category).label)) +
      kpi("Ø pro Ausgabe", k.money(d.totalBase / ex.length), (days.length - spendDays.length) + " Tage ohne Ausgaben") +
      (d.prepaidTotal > 0 ? kpi("Vorab-Fixkosten", k.money(d.prepaidTotal), "Flug, Versicherung … — nicht im Tagesschnitt") +
        kpi("Unterwegs ausgegeben", k.money(d.totalBase - d.prepaidTotal), "ohne Vorab-Kosten") : "") +
      "</div></div>";

    // ---- Budget
    if (s.trip.budget > 0) {
      var td = k.tripDays(s);
      var left = s.trip.budget - d.totalBase;
      var bud = '<div class="kpis" style="margin-bottom:12px">' +
        kpi(left >= 0 ? "Noch übrig" : "Über Budget", k.money(Math.abs(left)), Math.round(d.totalBase / s.trip.budget * 100) + " % von " + k.money(s.trip.budget), left >= 0 ? "var(--good)" : "var(--bad)") +
        (td && td.left > 0 ? kpi("Pro Tag möglich", k.money(Math.max(0, left) / td.left), (k.isEn() ? td.left + " days left" : "noch " + td.left + " Tage")) :
          kpi("Budget pro Tag", td ? k.money(s.trip.budget / td.total) : "—", td ? td.total + " Reisetage" : "Zeitraum fehlt")) + "</div>";
      if (s.trip.startDate && s.trip.endDate) bud += burnChart(days.filter(function (x) { return x.date >= s.trip.startDate; }), s.trip.budget, s.trip.endDate, s.trip.startDate);
      else bud += '<p class="hint">Trag Start und Ende der Reise ein, dann siehst du hier deinen Budget-Verlauf.</p>';
      html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Budget</h2></div><div class="card">' + bud + "</div></div>";
    }

    // ---- Kategorien
    var cats = d.byCat.slice().sort(function (a, b) { return b.value - a.value; });
    html += section("Nach Kategorie",
      hbars(cats.map(function (c) { return { id: c.id, label: c.label, v: c.value, color: c.color }; }),
        function (i) { return i.color; },
        function (i) { return k.money(i.v) + ' <span class="muted" style="font-weight:500;font-size:12px">' + Math.round(i.v / d.totalBase * 100) + " %</span>"; },
        "filter-cat") +
      '<p class="hint" style="margin-top:6px">Antippen zeigt alle Einträge der Kategorie.</p>');

    // ---- Genauer: Unterkategorien
    var bySub = {}, subCat = {};
    ex.forEach(function (e) { if (e.sub) { bySub[e.sub] = (bySub[e.sub] || 0) + conv(e); subCat[e.sub] = e.category; } });
    var subKeys = Object.keys(bySub).sort(function (a, b) { return bySub[b] - bySub[a]; }).slice(0, 10);
    if (subKeys.length) {
      html += section("Genauer hingeschaut", hbars(subKeys.map(function (x) { return { id: x, label: x, v: bySub[x], cat: subCat[x] }; }),
        function (i) { return R.catColor(i.cat); }, function (i) { return k.money(i.v); }) +
        '<p class="hint" style="margin-top:6px">Unterkategorien wie Sprit, Supermarkt oder Café — beim Eintragen unter der Kategorie wählbar.</p>');
    }

    // ---- Verlauf
    html += section("Verlauf pro Tag", dailyChart(days, d.avgPerDay) +
      '<div class="cat-legend">' + window.Reisekasse.CATEGORIES.map(function (c) { return '<span><i style="background:' + window.Reisekasse.catColor(c.id) + '"></i>' + k.esc(c.label) + "</span>"; }).join("") + "</div>" +
      '<p class="hint" style="margin-top:6px">Gelber Punkt = teuerster Tag, gestrichelt = dein Schnitt. <b>Tag antippen</b> zeigt, wofür du das Geld ausgegeben hast.</p>' +
      tableToggle("days", days.map(function (x) { return [k.WD[k.weekday(x.date)] + " " + k.dDE(x.date, true), k.money(x.v), x.date]; })));

    // ---- Kalender-Heatmap (Geld oder Kilometer)
    var kmOn = k.kmOn && k.kmOn(), kmS = kmOn ? k.kmStats(s) : null, useKm = heatMode === "km" && kmS && kmS.days.length;
    var hv = {}, hs = days.length ? days[0].date : null, he = days.length ? days[days.length - 1].date : null;
    if (useKm) { kmS.days.forEach(function (x) { hv[x.date] = x.km; }); hs = kmS.days[0].date; he = kmS.days[kmS.days.length - 1].date; }
    else days.forEach(function (x) { hv[x.date] = x.v; });
    if (hs) {
      var toggle = kmOn && kmS && kmS.days.length ? '<div class="seg hcal-seg"><button class="' + (!useKm ? "on" : "") + '" data-a="heat-mode" data-v="money">' + (k.isEn() ? "Money" : "Geld") + '</button><button class="' + (useKm ? "on" : "") + '" data-a="heat-mode" data-v="km">Kilometer</button></div>' : "";
      html += section(k.isEn() ? "Heatmap" : "Heatmap", toggle + heatCalendar(hv, useKm ? function (v) { return k.kmFmt(v); } : function (v) { return k.money(v); }, hs, he, useKm ? "km" : "money") +
        '<p class="hint" style="margin-top:8px">' + (k.isEn() ? "Tap a day for details. Where the money went: Map → Heatmap." : "Tag antippen für Details. Wo das Geld blieb: Karte → Heatmap.") + "</p>",
        '<button class="sec-link" data-a="map-heat">' + (k.isEn() ? "On the map ›" : "Auf der Karte ›") + "</button>");
    }

    // ---- Pro Woche (Montag bis Sonntag)
    var weeks = {};
    days.forEach(function (x) {
      var w = k.weekday(x.date), monday = x.date;
      var back = (w + 6) % 7;
      var dd = new Date(x.date + "T12:00:00"); dd.setDate(dd.getDate() - back); monday = window.tcISO(dd);
      weeks[monday] = (weeks[monday] || 0) + x.v;
    });
    var wkKeys = Object.keys(weeks).sort();
    var months = {}, monthCats = {}, weekCats = {};
    days.forEach(function (x) {
      var m = x.date.slice(0, 7); months[m] = (months[m] || 0) + x.v;
      var mc = monthCats[m] || (monthCats[m] = {});
      Object.keys(x.cats || {}).forEach(function (c) { mc[c] = (mc[c] || 0) + x.cats[c]; });
      var dd = new Date(x.date + "T12:00:00"); dd.setDate(dd.getDate() - (k.weekday(x.date) + 6) % 7);
      var w = window.tcISO(dd), wc = weekCats[w] || (weekCats[w] = {});
      Object.keys(x.cats || {}).forEach(function (c) { wc[c] = (wc[c] || 0) + x.cats[c]; });
    });
    function topOf(cats) {
      var R2 = window.Reisekasse, best = null, sum = 0;
      Object.keys(cats).forEach(function (c) { sum += cats[c]; if (!best || cats[c] > cats[best]) best = c; });
      return best ? { color: R2.catColor(best), label: R2.catFor(best).label + " " + Math.round(cats[best] / sum * 100) + " %" } : null;
    }
    function segsOf(cats) {
      return window.Reisekasse.CATEGORIES.map(function (c) { return { v: cats[c.id] || 0, color: window.Reisekasse.catColor(c.id) }; }).filter(function (x) { return x.v > 0; });
    }
    var moKeys = Object.keys(months).sort();
    if (wkKeys.length > 16 && moKeys.length >= 2) {
      var moMax = Math.max.apply(null, moKeys.map(function (x) { return months[x]; }));
      html += section("Pro Monat", hbars(moKeys.map(function (x) { return { id: x, label: k.monthName(x), v: months[x], segs: segsOf(monthCats[x] || {}), top: topOf(monthCats[x] || {}) }; }),
        function (i) { return i.v === moMax ? "var(--signal)" : "var(--bar)"; }, function (i) { return k.money(i.v); }, "period-month") +
        '<p class="hint" style="margin-top:6px">Ohne Vorab-Kosten. <b>Monat antippen</b> für Details.</p>');
    } else if (wkKeys.length >= 2) {
      var wkMax = Math.max.apply(null, wkKeys.map(function (x) { return weeks[x]; }));
      html += section("Pro Woche", hbars(wkKeys.map(function (x) { return { id: x, label: "ab " + k.dDE(x), v: weeks[x], segs: segsOf(weekCats[x] || {}), top: topOf(weekCats[x] || {}) }; }),
        function (i) { return i.v === wkMax ? "var(--signal)" : "var(--bar)"; }, function (i) { return k.money(i.v); }, "period-week") +
        '<p class="hint" style="margin-top:6px"><b>Woche antippen</b> für Details.</p>');
    }

    // ---- Kilometer (Extra)
    if (k.kmOn && k.kmOn()) {
      var km = k.kmStats(s);
      if (km.list.length > 1) {
        var kmMo = {};
        km.days.forEach(function (d) { var m = d.date.slice(0, 7); kmMo[m] = (kmMo[m] || 0) + d.km; });
        var kmKeys = Object.keys(kmMo).sort();
        html += section("Kilometer", '<div class="kpis">' +
          '<div class="kpi"><span>Gefahren</span><b>' + k.kmFmt(km.total) + "</b><small>" + (k.isEn() ? "since " : "seit ") + k.dDE(km.first.date, true) + "</small></div>" +
          '<div class="kpi"><span>Ø pro Tag</span><b>' + k.kmFmt(km.perDay) + "</b><small>" + km.list.length + (k.isEn() ? " readings" : " Stände") + "</small></div>" +
          '<div class="kpi"><span>Sprit pro 100 km</span><b>' + (km.costKm ? k.money(km.costKm * 100) : "—") + "</b><small>" + (km.costKm ? (k.isEn() ? "Odometer " : "Tacho ") + k.kmFmt(km.last.km) : "Tanken als Sprit eintragen") + "</small></div></div>" +
          (kmKeys.length > 1 ? '<div style="margin-top:10px">' + hbars(kmKeys.map(function (x) { return { id: x, label: k.monthName(x), v: kmMo[x] }; }), function () { return "var(--signal)"; }, function (i) { return k.kmFmt(i.v); }) + "</div>" : "") +
          '<button class="table-toggle" data-a="km">Kilometer öffnen ›</button>');
      }
    }

    // ---- Wochentage (Durchschnitt je Wochentag, Mo zuerst)
    var wdSum = [0, 0, 0, 0, 0, 0, 0], wdCnt = [0, 0, 0, 0, 0, 0, 0];
    days.forEach(function (x) { var w = k.weekday(x.date); wdSum[w] += x.v; wdCnt[w]++; });
    var order = [1, 2, 3, 4, 5, 6, 0];
    var wdItems = order.map(function (w) { return { id: w, label: k.WD_LONG[w], v: wdCnt[w] ? wdSum[w] / wdCnt[w] : 0 }; });
    var wdMax = Math.max.apply(null, wdItems.map(function (x) { return x.v; }));
    html += section("Nach Wochentag", hbars(wdItems, function (i) { return i.v === wdMax && i.v > 0 ? "var(--signal)" : "var(--bar)"; }, function (i) { return k.money(i.v); }) +
      '<p class="hint" style="margin-top:6px">Durchschnitt pro Wochentag.</p>');

    // ---- Bar vs Karte
    var cashSum = 0, cardSum = 0;
    ex.forEach(function (e) { if (e.cash) cashSum += conv(e); else cardSum += conv(e); });
    var tot = cashSum + cardSum;
    if (tot > 0) {
      var cp = Math.round(cashSum / tot * 100);
      html += section("Bar oder Karte",
        '<div class="split" role="img" aria-label="' + cp + ' Prozent bar bezahlt">' +
        (cashSum > 0 ? '<div style="flex:' + cashSum + ';background:var(--signal);color:var(--signal-ink)" data-tip="Bar" data-tip2="' + k.esc(k.money(cashSum)) + '">' + (cp >= 15 ? cp + " % bar" : "") + "</div>" : "") +
        (cardSum > 0 ? '<div style="flex:' + cardSum + ';background:var(--bar);color:#fff" data-tip="Kartenzahlung" data-tip2="' + k.esc(k.money(cardSum)) + '">' + (100 - cp >= 15 ? (100 - cp) + " % Kartenzahlung" : "") + "</div>" : "") + "</div>" +
        '<div class="legend"><div class="lg-row"><i style="background:var(--signal)"></i><span class="grow">Bar</span><b>' + k.money(cashSum) + '</b></div>' +
        '<div class="lg-row"><i style="background:var(--bar)"></i><span class="grow">Kartenzahlung</span><b>' + k.money(cardSum) + "</b></div></div>");
    }

    // ---- Währungen
    var byCur = {};
    ex.forEach(function (e) {
      if (!byCur[e.currency]) byCur[e.currency] = { orig: 0, conv: 0, n: 0 };
      byCur[e.currency].orig += Number(e.amount); byCur[e.currency].conv += conv(e); byCur[e.currency].n++;
    });
    var curKeys = Object.keys(byCur).sort(function (a, b) { return byCur[b].conv - byCur[a].conv; });
    if (curKeys.length) {
      html += section("Währungen", curKeys.map(function (c) {
        var x = byCur[c];
        return '<div class="lg-row"><span style="font-size:20px">' + k.flagFor(c) + '</span><span class="grow"><b>' + k.money(x.orig, c) + '</b><br><span class="hint">' + x.n + (x.n === 1 ? " Ausgabe" : " Ausgaben") + "</span></span>" +
          '<span style="text-align:right">' + (c !== base ? k.money(x.conv) : "") + '<br><span class="hint">' + Math.round(x.conv / d.totalBase * 100) + " %</span></span></div>";
      }).join(""));
    }

    // ---- Orte
    var byPlace = {};
    ex.forEach(function (e) { var p = (e.place || "").trim(); if (p) byPlace[p] = (byPlace[p] || 0) + conv(e); });
    var places = Object.keys(byPlace).sort(function (a, b) { return byPlace[b] - byPlace[a]; }).slice(0, 6);
    if (places.length) {
      html += section("Nach Ort", hbars(places.map(function (p) { return { id: p, label: p, v: byPlace[p] }; }), function () { return "var(--bar)"; }, function (i) { return k.money(i.v); }));
    }
    // ---- Polarsteps: Kosten pro Aufenthalt
    if (window.TripCashPolar && R.getTrack && R.getTrack()) {
      var sy = window.TripCashPolar.stays().filter(function (o) { return o.sum > 0; });
      var topS = sy.slice().sort(function (a, b) { return b.sum - a.sum; }).slice(0, 8);
      if (topS.length) {
        var en2 = k.isEn();
        html += section(en2 ? "Per stay (Polarsteps)" : "Pro Aufenthalt (Polarsteps)", '<div translate="no">' + hbars(topS.map(function (o) { return { id: o.from + o.n, label: o.n + " · " + o.days + (en2 ? " d" : " T"), v: o.sum }; }), function () { return "var(--bar)"; }, function (i) { return k.money(i.v); }) + "</div>" +
          '<button class="sec-link" data-a="polar-open" style="margin-top:8px">' + (en2 ? "All places & Ø per day →" : "Alle Orte & Ø pro Tag →") + "</button>");
      }
    }

    // ---- Karte (Vorschau; antippen öffnet die große, zoombare Karte)
    var geoN = ex.filter(function (e) { return window.TripCashMap && window.TripCashMap.hasPosition ? window.TripCashMap.hasPosition(e) : (e.geo && e.geo.length === 2); }).length;
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Karte</h2><button class="sec-link" data-a="map-open">Groß öffnen</button></div>' +
      '<button class="map-box" data-a="map-open" aria-label="Karte groß öffnen"><div id="map-preview" class="map-el"></div>' +
      '<span class="map-badge">' + k.icon("pin", 16) + (geoN ? geoN + (geoN === 1 ? " Ort" : " Einträge mit Ort") : "Noch keine Orte") + "</span></button>" +
      '<p class="hint" style="margin:8px 4px 0">' + (geoN < ex.length
        ? (ex.length - geoN) + " Ausgaben ohne Ort. Standort automatisch speichern: Mehr → Standort mitspeichern. Nachträglich: Eintrag öffnen → Details → Ort auf Karte wählen."
        : "Alle Ausgaben haben einen Ort.") + "</p></div>";

    // ---- Top 5
    var top = ex.slice().sort(function (a, b) { return conv(b) - conv(a); }).slice(0, 5);
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Die größten Ausgaben</h2></div><div class="rows">' +
      top.map(function (e) { return k.entryRow(e, { withDate: true }); }).join("") + "</div></div>";

    return html;
  }

  // Aktionen der Statistik-Seite (Tabellen ein/aus, Blickwinkel)
  document.addEventListener("click", function (evt) {
    var el = evt.target.closest && evt.target.closest("[data-a]");
    if (!el) return;
    var a = el.getAttribute("data-a");
    if (a === "stat-table") { openTables[el.getAttribute("data-id")] = !openTables[el.getAttribute("data-id")]; window.ReisekasseUI.rerender(); }
    if (a === "stat-scope") { window.TripCashStats.scope(el.getAttribute("data-v")); }
    if (a === "heat-mode") { heatMode = el.getAttribute("data-v"); window.ReisekasseUI.rerender(); }
  });

  window.TripCashStats = { render: render, scope: null };
})();
