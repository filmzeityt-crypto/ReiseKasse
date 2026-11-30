/* TripCash — Oberfläche (v36).
   Aufbau: Startseite (Reisen) → Reise mit vier Tabs (Übersicht, Liste,
   Statistik, Mehr) und dem gelben + für den Schnell-Eintrag.
   Alles wird als HTML-String gerendert; Klicks laufen über EINEN
   delegierten Handler (data-a="aktion"). */

(function () {
  "use strict";
  var R = window.Reisekasse;
  var appEl = document.getElementById("app");
  var APP_VERSION = "37";

  var ui = {
    view: "home",        // "home" | "trip"
    tab: "overview",     // "overview" | "list" | "stats" | "more"
    sheet: null,         // "add" | "trip" | "rates" | "import" | "gallery" | "converter" | "profile"
    search: "",
    catFilter: null,
    scope: "own",        // Statistik: "own" (ohne Erstattetes) | "all"
    photoView: null,
    reportView: false,
    ob: 0,               // Onboarding-Schritt
    toast: null
  };

  /* ---------------- kleine Helfer ---------------- */

  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(n, cur) { return R.fmtMoney(n || 0, cur || R.getState().trip.baseCurrency); }
  function flagFor(code) {
    if (!code || code.length < 2) return "";
    var cc = code.slice(0, 2).toUpperCase();
    if (code === "EUR") return "🇪🇺";
    if (!/^[A-Z]{2}$/.test(cc)) return "";
    return String.fromCodePoint(0x1F1E6 + cc.charCodeAt(0) - 65, 0x1F1E6 + cc.charCodeAt(1) - 65);
  }
  var WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var WD_LONG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  function dDE(iso, withYear) {
    var p = (iso || "").split("-");
    if (p.length !== 3) return iso || "";
    return p[2] + "." + p[1] + "." + (withYear ? p[0] : "");
  }
  function weekday(iso) { try { return new Date(iso + "T12:00:00").getDay(); } catch (e) { return 0; } }
  function daysBetween(a, b) { return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  function isExpense(e) { return e.kind !== "withdrawal" && e.kind !== "settlement"; }

  function icon(name, size, color) {
    size = size || 20;
    var body = {
      utensils: '<path d="M6 2v7a2 2 0 0 0 4 0V2M8 9v13M17 2c-1.5 2-2 4-2 6s.5 4 2 5v7" />',
      car: '<path d="M4 16V11l2-5h12l2 5v5" /><rect x="3" y="15" width="18" height="5" rx="1.5" /><circle cx="7.5" cy="17.5" r="1" /><circle cx="16.5" cy="17.5" r="1" />',
      bed: '<path d="M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M3 18v2M21 18v2M3 12V7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M13 10h6" />',
      bag: '<path d="M6 8h12l1 12H5L6 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" />',
      ticket: '<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a1.5 1.5 0 0 0 0 3v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a1.5 1.5 0 0 0 0-3V8Z" /><path d="M10 6v12" stroke-dasharray="2 2" />',
      dots: '<circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" />',
      plus: '<path d="M12 5v14M5 12h14" />',
      x: '<path d="M6 6l12 12M18 6L6 18" />',
      back: '<path d="M15 6l-6 6 6 6" />',
      chev: '<path d="M9 6l6 6-6 6" />',
      grid: '<rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="8" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /><rect x="13" y="13" width="8" height="8" rx="2" />',
      list: '<path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1" /><circle cx="3.5" cy="12" r="1" /><circle cx="3.5" cy="18" r="1" />',
      chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />',
      more: '<circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />',
      scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M8 8h8M8 12h8M8 16h5" />',
      cash: '<rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 10v4M18 10v4" />',
      swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />',
      search: '<circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" />',
      camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13.5" r="3.5" />',
      image: '<rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9.5" r="1.6" /><path d="M21 16l-5.5-5.5L7 19" />',
      check: '<path d="M5 12l5 5L20 7" />',
      trash: '<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" />',
      upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />',
      download: '<path d="M12 4v12M7 11l5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />',
      shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3Z" /><path d="M8.5 12l2.5 2.5 4.5-5" />',
      table: '<rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M3 14h18M9 9v11" />',
      pen: '<path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="M13 7l4 4" />',
      rate: '<path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" />',
      sun: '<circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />',
      user: '<circle cx="12" cy="8" r="3.5" /><path d="M5 20c1.5-3.5 4-5 7-5s5.5 1.5 7 5" />',
      print: '<path d="M7 9V3h10v6M7 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3" /><rect x="7" y="14" width="10" height="7" />',
      plane: '<path d="M10.5 13.5L3 11l1.5-1.5 8 1L17 6c1-1 3-1.5 3.5-1s0 2.5-1 3.5l-4.5 4.5 1 8L14.5 22 12 14.5" />',
      wallet: '<rect x="3" y="6" width="18" height="14" rx="2.5" /><path d="M3 10h18" /><circle cx="17" cy="15" r="1.2" />',
      cal: '<rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" />',
      pin: '<path d="M12 21s-6.5-5.4-6.5-10A6.5 6.5 0 0 1 18.5 11c0 4.6-6.5 10-6.5 10Z" /><circle cx="12" cy="11" r="2.3" />',
      refund: '<path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" />'
    }[name] || "";
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="' + (color || "currentColor") +
      '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + "</svg>";
  }

  function pict(catId, sm) {
    var c = R.catFor(catId);
    return '<span class="pict' + (sm ? " sm" : "") + '" style="background:' + R.catColor(c.id) + '">' + icon(c.icon, sm ? 17 : 20, "#fff") + "</span>";
  }

  var EXCEL_ACCEPT = ".xlsx,.xls,.xlsm,.ods,.csv,.txt,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";
  function excelInput(target) {
    return '<input type="file" class="excel-input" data-target="' + target + '" accept="' + EXCEL_ACCEPT + '" hidden />';
  }
  function scanInput() { return '<input type="file" class="scan-input" accept="image/*" hidden />'; }

  /* ---------------- Daten-Ableitungen ---------------- */

  function tripDays(s) {
    var t = s.trip, today = R.todayISO();
    if (!t.startDate || !t.endDate) return null;
    var total = daysBetween(t.startDate, t.endDate) + 1;
    var cur = Math.min(total, Math.max(0, daysBetween(t.startDate, today) + 1));
    return { total: total, current: cur, left: Math.max(0, daysBetween(today, t.endDate) + 1) };
  }

  function todaySum(s) {
    var t = R.todayISO(), sum = 0;
    s.expenses.forEach(function (e) { if (isExpense(e) && !e.reimbursed && e.date === t) sum += R.convertExpense(e); });
    return sum;
  }

  /* ---------------- Bausteine ---------------- */

  function entryRow(e, opts) {
    var s = R.getState();
    var base = s.trip.baseCurrency;
    if (e.kind === "withdrawal") {
      return '<button class="row" data-a="edit" data-id="' + esc(e.id) + '">' +
        '<span class="pict" style="background:var(--signal);color:var(--signal-ink)">' + icon("cash", 20, "var(--signal-ink)") + "</span>" +
        '<span class="row-main"><span class="row-title">Bargeld abgehoben</span>' +
        '<span class="row-meta">' + (e.note ? esc(e.note) : "in den Geldbeutel") + "</span></span>" +
        '<span class="row-amt"><b>+' + money(e.amount, e.currency) + "</b></span></button>";
    }
    if (e.kind === "settlement") {
      return '<div class="row"><span class="pict" style="background:var(--muted)">' + icon("check", 20, "#fff") + '</span><span class="row-main"><span class="row-title">Ausgleich</span>' +
        '<span class="row-meta">' + esc(e.from) + " → " + esc(e.to) + '</span></span><span class="row-amt"><b>' + money(e.amount, e.currency) + "</b></span></div>";
    }
    var cat = R.catFor(e.category);
    var meta = [];
    if (e.note) meta.push(esc(cat.label));
    if (opts && opts.withDate) meta.push(WD[weekday(e.date)] + " " + dDE(e.date));
    if (e.stayNights > 1) meta.push("Nacht " + (e.stayIndex + 1) + "/" + e.stayNights);
    if (e.place) meta.push(esc(e.place));
    var tags = (e.cash ? '<span class="tag cash">bar</span>' : "") + (e.reimbursed ? '<span class="tag refund">erstattet</span>' : "") +
      (e.photoIds && e.photoIds.length ? '<span class="tag">' + icon("image", 12) + e.photoIds.length + "</span>" : "");
    var conv = e.currency !== base ? '<span>' + money(R.convertExpense(e), base) + "</span>" : "";
    return '<button class="row" data-a="edit" data-id="' + esc(e.id) + '">' + pict(e.category) +
      '<span class="row-main"><span class="row-title">' + esc(e.note || cat.label) + "</span>" +
      '<span class="row-meta">' + meta.join(" · ") + tags + "</span></span>" +
      '<span class="row-amt"><b>' + money(e.amount, e.currency) + "</b>" + conv + "</span></button>";
  }

  function stackBar(byCatMap, total) {
    if (!total) return "";
    return '<div class="stack-bar" role="img" aria-label="Verteilung nach Kategorien">' + R.CATEGORIES.map(function (c) {
      var v = byCatMap[c.id] || 0;
      if (v <= 0) return "";
      return '<i style="width:' + (v / total * 100) + "%;background:" + R.catColor(c.id) + '" data-tip="' + esc(c.label) + '" data-tip2="' + esc(money(v)) + '"></i>';
    }).join("") + "</div>";
  }

  function sheet(title, body, opts) {
    opts = opts || {};
    return '<div class="sheet-bg" data-a="sheet-bg">' +
      '<div class="sheet' + (opts.full ? " full" : "") + '" role="dialog" aria-label="' + esc(title) + '">' +
      '<div class="sheet-head"><h2>' + esc(title) + "</h2>" + (opts.headExtra || "") + '<button class="sheet-x" data-a="close" aria-label="Schließen">' + icon("x", 18) + "</button></div>" +
      '<div class="sheet-body">' + body + "</div>" + (opts.foot ? '<div class="sheet-foot">' + opts.foot + "</div>" : "") + "</div></div>";
  }

  function tabbar() {
    function t(id, label, ic) {
      return '<button class="tab' + (ui.tab === id ? " on" : "") + '" data-a="tab" data-tab="' + id + '">' + icon(ic, 22) + "<span>" + label + "</span></button>";
    }
    return '<nav class="tabbar">' + t("overview", "Übersicht", "grid") + t("list", "Liste", "list") +
      '<button class="fab" data-a="add" aria-label="Ausgabe eintragen">' + icon("plus", 30, "var(--signal-ink)") + "</button>" +
      t("stats", "Statistik", "chart") + t("more", "Mehr", "more") + "</nav>";
  }

  /* ---------------- Render ---------------- */

  function render() {
    var s = R.getState();
    var html;
    if (!R.isOnboarded()) {
      html = renderOnboarding(s);
    } else if (ui.reportView) {
      html = renderReport(s);
    } else if (ui.view === "home" || !R.activeTripCode()) {
      ui.view = "home";
      html = renderHome(s);
    } else {
      html = renderTrip(s);
    }
    html += renderSheet(s);
    if (ui.photoView) html += renderViewer();
    if (ui.toast) html += '<div class="toast" role="status"><span class="grow">' + esc(ui.toast.text) + "</span>" +
      (ui.toast.undo ? '<button data-a="undo">Rückgängig</button>' : "") + "</div>";
    appEl.innerHTML = html;
    afterRender();
  }

  function afterRender() {
    if (ui.sheet === "add") loadThumbs();
    if (ui.sheet === "gallery") loadGallery();
    if (ui.photoView) {
      var img = document.getElementById("viewer-img");
      if (img) R.fetchPhoto(ui.photoView).then(function (u) { if (u) img.src = u; });
    }
    if (ui.sheet === "trip" || ui.tab === "more") { if (window.TripCashExcel) window.TripCashExcel.preload(); }
  }

  /* ---------------- Startseite ---------------- */

  function renderHome(s) {
    var trips = R.tripSummaries();
    var name = s.sync.person;
    var cards = trips.map(function (t) {
      var range = t.startDate ? dDE(t.startDate) + (t.endDate ? " – " + dDE(t.endDate) : "") : "";
      var bud = "";
      return '<button class="trip" data-a="open-trip" data-code="' + esc(t.code) + '">' +
        '<div class="trip-top"><span class="trip-name">' + esc(t.name) + '</span><span class="trip-total">' + money(t.total, t.base) + "</span></div>" +
        '<div class="trip-meta">' + (range ? "<span>" + range + "</span>" : "") + "<span>" + t.count + (t.count === 1 ? " Eintrag" : " Einträge") + "</span>" +
        (t.budget > 0 ? '<span style="' + (t.total > t.budget ? "color:var(--bad);font-weight:600" : "") + '">' + Math.round(t.total / t.budget * 100) + " % vom Budget</span>" : "") + "</div>" +
        (t.total > 0 ? stackBar(t.byCat, t.total) : "") + bud + "</button>";
    }).join("");

    var body = "";
    if (backupDue()) {
      body += '<div class="notice warn">' + icon("shield", 22, "var(--bad)") + '<div class="grow"><b>Zeit für eine Sicherung</b>' +
        '<span class="hint">' + esc(backupAgeText()) + ". Deine Daten liegen nur auf diesem Handy.</span>" +
        '<div style="margin-top:10px"><button class="btn sm dark" data-a="backup">' + icon("download", 18) + " Jetzt sichern</button></div></div></div>";
    }
    body += trips.length
      ? '<div class="sec"><div class="sec-head"><h2 class="sec-title">Deine Reisen</h2></div>' + cards + "</div>"
      : '<div class="empty" style="margin-bottom:16px"><div class="ob-sign" style="justify-content:center">' +
        '<div style="background:var(--signal)">' + icon("plane", 26, "var(--signal-ink)") + "</div></div>" +
        "<h3>Noch keine Reise</h3><p>Leg eine an — oder übernimm deine Excel-Tabelle.</p></div>";
    body += '<div class="btn-row" style="margin-bottom:12px">' +
      '<button class="btn" data-a="new-trip">' + icon("plus", 20) + " Neue Reise</button></div>" +
      '<label class="btn ghost" style="margin-bottom:22px">' + icon("table", 20) + " Reise aus Excel übernehmen" + excelInput("new") + "</label>";
    body += '<div class="group">' +
      '<button class="item" data-a="converter"><span class="ic">' + icon("swap", 18) + '</span><span class="grow">Währungsrechner<small>' + esc(R.rateStatusText()) + "</small></span>" + icon("chev", 18) + "</button>" +
      '<button class="item" data-a="profile"><span class="ic">' + icon("user", 18) + '</span><span class="grow">Profil, Darstellung &amp; Sicherung<small>' + esc(backupAgeText()) + "</small></span>" + icon("chev", 18) + "</button>" +
      "</div>";

    return '<header class="board"><div class="board-top"><div class="grow">' +
      '<div class="board-title">TripCash</div><div class="board-sub">' + (name ? "Hi " + esc(name) + " — " : "") + "deine Reisekasse, offline</div></div>" +
      '<button class="board-btn" data-a="profile" aria-label="Profil">' + icon("user", 20) + "</button></div></header>" +
      '<main class="main">' + body + "</main>";
  }

  /* ---------------- Reise ---------------- */

  function renderTrip(s) {
    var content;
    if (ui.tab === "list") content = renderList(s);
    else if (ui.tab === "stats") content = window.TripCashStats ? window.TripCashStats.render(s, ui) : "";
    else if (ui.tab === "more") content = renderMore(s);
    else content = renderOverview(s);
    var board = ui.tab === "overview" ? renderBoard(s) : renderBoardSmall(s);
    return board + '<main class="main" id="main">' + content + "</main>" + tabbar();
  }

  function boardTop(s, sub) {
    return '<div class="board-top"><button class="board-btn" data-a="home" aria-label="Alle Reisen">' + icon("back", 22) + "</button>" +
      '<div class="grow"><div class="board-title">' + esc(s.trip.name || "Meine Reise") + '</div><div class="board-sub">' + sub + "</div></div></div>";
  }

  function renderBoardSmall(s) {
    var names = { list: "Alle Einträge", stats: "Statistik", more: "Reise & Einstellungen" };
    return '<header class="board">' + boardTop(s, names[ui.tab] || "") + "</header>";
  }

  function renderBoard(s) {
    var d = R.computeDerived("all", false);
    var base = s.trip.baseCurrency;
    var td = tripDays(s);
    var sub = (s.trip.startDate ? dDE(s.trip.startDate) + (s.trip.endDate ? " – " + dDE(s.trip.endDate, true) : "") + " · " : "") + base;
    var budget = s.trip.budget > 0 ? s.trip.budget : 0;

    var runway = "";
    if (budget) {
      var pct = d.totalBase / budget * 100;
      var over = d.totalBase > budget;
      var left = budget - d.totalBase;
      var pace = td && td.total > 0 ? Math.min(100, td.current / td.total * 100) : null;
      var perDay = td && td.left > 0 && !over ? left / td.left : null;
      runway = '<div class="runway"><div class="runway-track" role="img" aria-label="' + Math.round(pct) + ' Prozent vom Budget verbraucht">' +
        '<div class="runway-fill' + (over ? " over" : "") + '" style="width:' + Math.min(100, pct) + '%"></div>' +
        (pace != null ? '<div class="runway-pace" style="left:calc(' + pace + '% - 1px)" title="Heute"></div>' : "") + "</div>" +
        '<div class="runway-text"><span>' + Math.round(pct) + " % von " + money(budget) + "</span>" +
        (over ? '<b style="color:#FF8A8A">' + money(-left) + " drüber</b>" : "<b>noch " + money(left) + "</b>") + "</div>" +
        (perDay != null ? '<div class="runway-text"><span>Pro Tag bis ' + dDE(s.trip.endDate) + "</span><b>" + money(perDay) + "</b></div>" : "") +
        "</div>";
    } else if (d.totalBase > 0) {
      runway = '<button class="runway-set" data-a="edit-trip">+ Budget festlegen</button>';
    }

    var dayStat = td ? { l: "Reisetag", v: (td.current > 0 ? Math.min(td.current, td.total) : 0) + " / " + td.total } : { l: d.dayCount === 1 ? "Tag" : "Tage", v: String(d.dayCount) };
    return '<header class="board">' + boardTop(s, esc(sub)) +
      '<div class="board-hero"><div class="board-label">Ausgegeben</div>' +
      '<div class="board-value">' + money(d.totalBase) + "</div>" + runway +
      '<div class="board-stats"><div><span>Heute</span><b>' + money(todaySum(s)) + "</b></div>" +
      "<div><span>Ø pro Tag</span><b>" + money(d.avgPerDay) + "</b></div>" +
      "<div><span>" + dayStat.l + "</span><b>" + dayStat.v + "</b></div></div></div></header>";
  }

  function quickActions() {
    return '<div class="quick">' +
      '<label><span class="qi sig">' + icon("scan", 20) + "</span>Bon scannen" + scanInput() + "</label>" +
      '<button data-a="withdraw"><span class="qi">' + icon("cash", 20) + "</span>Bargeld</button>" +
      '<button data-a="converter"><span class="qi">' + icon("swap", 20) + "</span>Umrechner</button></div>";
  }

  function renderOverview(s) {
    var exps = s.expenses.filter(isExpense);
    if (!exps.length && !s.expenses.length) {
      return '<div class="empty"><div class="ob-sign" style="justify-content:center;gap:8px;margin-bottom:6px">' +
        R.CATEGORIES.slice(0, 4).map(function (c) { return pict(c.id); }).join("") + "</div>" +
        "<h3>Los geht’s</h3><p>Trag deine erste Ausgabe ein — Betrag tippen, Kategorie antippen, fertig.</p>" +
        '<div class="stack"><button class="btn" data-a="add">' + icon("plus", 20) + " Erste Ausgabe eintragen</button>" +
        '<label class="btn ghost">' + icon("scan", 20) + " Kassenbon scannen" + scanInput() + "</label>" +
        '<label class="btn ghost">' + icon("table", 20) + " Aus Excel importieren" + excelInput("current") + "</label></div></div>";
    }
    var html = quickActions();
    var today = R.todayISO();

    // Bargeld
    var cash = R.cashBalances().filter(function (b) { return b.withdrawn > 0; });
    if (cash.length) {
      html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Im Geldbeutel</h2><button class="sec-link" data-a="withdraw">+ Abhebung</button></div><div class="card">' +
        cash.map(function (b) {
          var pct = b.withdrawn > 0 ? Math.max(0, Math.min(100, b.rest / b.withdrawn * 100)) : 0;
          return '<div class="cash" style="margin-bottom:8px"><span style="font-size:24px">' + flagFor(b.currency) + '</span><div class="grow">' +
            '<div style="display:flex;justify-content:space-between;gap:8px"><b class="num" style="font-size:18px' + (b.rest < 0 ? ";color:var(--bad)" : "") + '">' + money(b.rest, b.currency) + "</b>" +
            '<span class="hint">von ' + money(b.withdrawn, b.currency) + "</span></div>" +
            '<div class="cash-bar"><i style="width:' + pct + '%"></i></div></div></div>';
        }).join("") + "</div></div>";
    }

    // Heute
    var todays = s.expenses.filter(function (e) { return e.date === today && e.kind !== "settlement"; });
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Heute</h2>' +
      (todays.length ? '<span class="num" style="font-weight:700">' + money(todaySum(s)) + "</span>" : "") + "</div>" +
      (todays.length ? '<div class="rows">' + todays.map(function (e) { return entryRow(e); }).join("") + "</div>"
        : '<div class="card hint">Heute noch nichts eingetragen. Tipp unten auf das gelbe +.</div>') + "</div>";

    // Wofür
    var d = R.computeDerived("all", false);
    if (d.totalBase > 0) {
      var map = {};
      d.byCat.forEach(function (c) { map[c.id] = c.value; });
      var top = d.byCat.slice().sort(function (a, b) { return b.value - a.value; }).slice(0, 4);
      html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Wofür</h2><button class="sec-link" data-a="tab" data-tab="stats">Statistik</button></div>' +
        '<div class="card">' + stackBar(map, d.totalBase) + '<div class="legend">' + top.map(function (c) {
          return '<button class="lg-row" data-a="filter-cat" data-cat="' + c.id + '"><i style="background:' + c.color + '"></i><span class="grow">' + esc(c.label) +
            '</span><span class="pct">' + Math.round(c.value / d.totalBase * 100) + " %</span><b>" + money(c.value) + "</b></button>";
        }).join("") + "</div></div></div>";
    }

    // Zuletzt
    var recent = s.expenses.filter(function (e) { return e.date !== today && e.kind !== "settlement"; })
      .sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? 1 : -1) : (b.createdAt || 0) - (a.createdAt || 0); }).slice(0, 5);
    if (recent.length) {
      html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Zuletzt</h2><button class="sec-link" data-a="tab" data-tab="list">Alle anzeigen</button></div>' +
        '<div class="rows">' + recent.map(function (e) { return entryRow(e, { withDate: true }); }).join("") + "</div></div>";
    }
    return html;
  }

  /* ---------------- Liste ---------------- */

  function renderList(s) {
    var chips = '<div class="chips"><button class="chip' + (!ui.catFilter ? " on" : "") + '" data-a="filter-cat" data-cat="">Alle</button>' +
      R.CATEGORIES.map(function (c) {
        return '<button class="chip' + (ui.catFilter === c.id ? " on" : "") + '" data-a="filter-cat" data-cat="' + c.id + '"><i style="background:' + R.catColor(c.id) + '"></i>' + esc(c.label) + "</button>";
      }).join("") +
      '<button class="chip' + (ui.catFilter === "cash" ? " on" : "") + '" data-a="filter-cat" data-cat="cash">Bar bezahlt</button></div>';
    return '<div class="search">' + icon("search", 18) + '<input id="search" type="search" placeholder="Suchen — Ort, Beschreibung, Betrag" value="' + esc(ui.search) + '" /></div>' +
      chips + '<div id="list-body">' + renderListBody(s) + "</div>";
  }

  function renderListBody(s) {
    var q = (ui.search || "").toLowerCase().trim();
    var base = s.trip.baseCurrency;
    var list = s.expenses.filter(function (e) {
      if (e.kind === "settlement") return false;
      if (ui.catFilter === "cash") { if (!(e.cash || e.kind === "withdrawal")) return false; }
      else if (ui.catFilter && (e.kind === "withdrawal" || e.category !== ui.catFilter)) return false;
      if (!q) return true;
      var hay = [e.note, e.place, e.kind === "withdrawal" ? "bargeld abhebung" : R.catFor(e.category).label, e.currency, String(e.amount), String(e.amount).replace(".", ",")].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    if (!list.length) {
      return '<div class="empty"><h3>' + (q || ui.catFilter ? "Nichts gefunden" : "Noch leer") + "</h3><p>" +
        (q ? "Keine Einträge mit „" + esc(ui.search) + "“." : ui.catFilter ? "In dieser Kategorie gibt es noch keine Einträge." : "Tipp auf das gelbe + und trag die erste Ausgabe ein.") + "</p></div>";
    }
    var filtered = !!(q || ui.catFilter);
    var total = 0;
    list.forEach(function (e) { if (isExpense(e) && !e.reimbursed) total += R.convertExpense(e); });
    var avg = R.computeDerived("all", false).avgPerDay;
    var groups = [], by = {};
    list.forEach(function (e) { if (!by[e.date]) { by[e.date] = []; groups.push(e.date); } by[e.date].push(e); });
    groups.sort(function (a, b) { return a < b ? 1 : a > b ? -1 : 0; });
    var today = R.todayISO();
    var out = filtered ? '<div class="card" style="display:flex;justify-content:space-between;margin-bottom:6px"><span class="muted">' + list.length + " Treffer</span><b class=\"num\">" + money(total) + "</b></div>" : "";
    out += groups.map(function (date) {
      var sum = 0;
      by[date].forEach(function (e) { if (isExpense(e) && !e.reimbursed) sum += R.convertExpense(e); });
      var cls = "", mark = "";
      if (!filtered && avg > 0 && sum > 0) {
        if (sum > avg * 1.02) { cls = " hi"; mark = "▲ "; }
        else if (sum < avg * 0.98) { cls = " lo"; mark = "▼ "; }
      }
      var label = date === today ? "Heute" : WD_LONG[weekday(date)];
      return '<div class="day-head"><span class="day-name">' + label + "<span>" + dDE(date, true) + "</span></span>" +
        '<span class="day-sum' + cls + '" title="' + (cls === " hi" ? "über" : cls === " lo" ? "unter" : "") + ' dem Tagesschnitt">' + mark + money(sum, base) + "</span></div>" +
        '<div class="rows">' + by[date].map(function (e) { return entryRow(e); }).join("") + "</div>";
    }).join("");
    if (!filtered && avg > 0) out += '<p class="hint" style="text-align:center;margin-top:16px">▲ über / ▼ unter deinem Schnitt von ' + money(avg) + " pro Tag</p>";
    return out;
  }

  /* ---------------- Mehr ---------------- */

  function item(a, ic, title, sub, extra) {
    return '<button class="item" data-a="' + a + '"' + (extra || "") + '><span class="ic">' + icon(ic, 18) + '</span><span class="grow">' + title +
      (sub ? "<small>" + sub + "</small>" : "") + "</span>" + icon("chev", 18) + "</button>";
  }
  function itemLabel(ic, title, sub, input) {
    return '<label class="item"><span class="ic">' + icon(ic, 18) + '</span><span class="grow">' + title + (sub ? "<small>" + sub + "</small>" : "") + "</span>" + icon("chev", 18) + input + "</label>";
  }

  function renderMore(s) {
    var t = s.trip;
    var photos = R.allPhotoRefs().length;
    var tripSub = [t.startDate ? dDE(t.startDate) + (t.endDate ? " – " + dDE(t.endDate, true) : "") : "kein Zeitraum", t.budget > 0 ? "Budget " + money(t.budget) : "ohne Budget", t.baseCurrency].join(" · ");
    var html = '<div class="sec"><div class="group">' + item("edit-trip", "pen", "Reise bearbeiten", esc(tripSub)) + "</div></div>";
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Excel &amp; Bericht</h2></div><div class="group">' +
      '<button class="item" data-a="export-xlsx"><span class="ic sig">' + icon("download", 18) + '</span><span class="grow">Als Excel-Datei exportieren<small>Ausgaben, Kategorien, pro Tag — fertig formatiert</small></span>' + icon("chev", 18) + "</button>" +
      itemLabel("upload", "Aus Excel importieren", ".xlsx, .xls oder .csv in diese Reise", excelInput("current")) +
      item("report", "print", "Bericht ansehen / als PDF", "Zum Ausdrucken oder Teilen") +
      item("gallery", "image", "Belege &amp; Fotos", photos + (photos === 1 ? " Foto" : " Fotos")) +
      "</div></div>";
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Wechselkurse</h2></div><div class="group">' +
      item("rates", "rate", "Kurse ansehen &amp; anpassen", esc(R.rateStatusText())) + "</div></div>";
    html += backupGroup();
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">App</h2></div>' + themeSeg() + '<div class="group" style="margin-top:10px">' +
      item("profile", "user", "Profil", s.sync.person ? esc(s.sync.person) : "Name festlegen") +
      scannerItem() + item("home", "plane", "Alle Reisen", R.listTrips().length + " Reise" + (R.listTrips().length === 1 ? "" : "n")) + "</div></div>";
    html += '<div class="sec"><div class="group"><button class="item danger" data-a="delete-trip"><span class="ic warn">' + icon("trash", 18) + '</span><span class="grow">Diese Reise löschen</span></button></div></div>';
    html += '<p class="hint" style="text-align:center">TripCash ' + APP_VERSION + " · alles bleibt auf diesem Gerät</p>";
    return html;
  }

  function scannerItem() {
    var st = scannerState;
    var sub = st.busy ? "Wird geladen … " + Math.round(st.p * 100) + " %" : (st.ready ? "Bereit — funktioniert offline" : "Englische Bons (Neuseeland) · einmalig ca. 7 MB laden, dann offline");
    return '<button class="item" data-a="prep-scanner" id="scanner-item"><span class="ic">' + icon("scan", 18) + '</span><span class="grow">Bon-Scanner<small id="scanner-sub">' + sub + "</small></span>" + icon("chev", 18) + "</button>";
  }
  var scannerState = { busy: false, p: 0, ready: false };

  function themeSeg() {
    var cur = R.getTheme();
    return '<div class="seg" role="radiogroup" aria-label="Darstellung">' + R.THEMES.map(function (t) {
      return '<button class="' + (cur === t.id ? "on" : "") + '" data-a="theme" data-theme="' + t.id + '" role="radio" aria-checked="' + (cur === t.id) + '">' + t.label + "</button>";
    }).join("") + "</div>";
  }

  function backupAgeText() {
    var at = R.lastBackupAt();
    if (!at) return "Noch nie gesichert";
    var days = Math.floor((Date.now() - at) / 86400000);
    if (days <= 0) return "Zuletzt gesichert: heute";
    if (days === 1) return "Zuletzt gesichert: gestern";
    return "Zuletzt gesichert vor " + days + " Tagen";
  }
  function backupDue() {
    var any = R.tripSummaries().some(function (t) { return t.count > 0; });
    if (!any) return false;
    var at = R.lastBackupAt();
    return !at || Date.now() - at > 7 * 86400000;
  }
  function backupGroup() {
    var due = backupDue();
    return '<div class="sec"><div class="sec-head"><h2 class="sec-title">Sicherung</h2></div><div class="group">' +
      '<button class="item" data-a="backup"><span class="ic' + (due ? " warn" : " sig") + '">' + icon("shield", 18) + '</span><span class="grow">Jetzt sichern<small>' + esc(backupAgeText()) + "</small></span>" + icon("chev", 18) + "</button>" +
      itemLabel("upload", "Sicherung wiederherstellen", "Ersetzt alles auf diesem Gerät", '<input type="file" class="restore-input" accept=".json,application/json" hidden />') +
      '</div><p class="hint" style="margin:8px 4px 0">Alles liegt nur auf diesem Handy. Sichere ab und zu eine Datei — z. B. in iCloud/Google Drive oder per Mail an dich.</p></div>';
  }

  /* ---------------- Sheets ---------------- */

  function renderSheet(s) {
    switch (ui.sheet) {
      case "add": return renderAdd(s);
      case "trip": return renderTripSheet(s);
      case "rates": return renderRates(s);
      case "import": return renderImport(s);
      case "gallery": return renderGallery();
      case "converter": return renderConverter(s);
      case "profile": return renderProfile(s);
      default: return "";
    }
  }

  /* ----- Schnell-Eintrag ----- */

  var qa = null;
  var LAST_KEY = "reisekasse:lastPick";
  var lastPick = (function () { try { return JSON.parse(localStorage.getItem(LAST_KEY) || "null") || {}; } catch (e) { return {}; } })();
  function saveLastPick(cat, cur) {
    lastPick = { category: cat, currency: cur };
    try { localStorage.setItem(LAST_KEY, JSON.stringify(lastPick)); } catch (e) {}
  }

  function amountToStr(n) {
    if (!(n > 0)) return "";
    var r = Math.round(n * 100) / 100;
    var str = String(r);
    return str.replace(".", ",");
  }
  function strToAmount(str) { return parseFloat(String(str || "").replace(",", ".")) || 0; }
  function fmtTyped(str) {
    if (!str) return "0";
    var parts = str.split(",");
    var int = parts[0].replace(/^0+(?=\d)/, "");
    int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return int + (parts.length > 1 ? "," + parts[1] : "");
  }

  function openAdd(mode, entry) {
    var s = R.getState();
    var cur = lastPick.currency && s.rates[lastPick.currency] ? lastPick.currency : s.trip.baseCurrency;
    qa = {
      mode: mode || "expense", id: null, amt: "", cur: cur,
      cat: lastPick.category && R.catFor(lastPick.category).id === lastPick.category ? lastPick.category : R.CATEGORIES[0].id,
      cash: false, refund: false, note: "", place: "", date: R.todayISO(), checkout: "",
      details: false, photos: [], scan: null, confirmDel: false
    };
    if (entry) {
      qa.id = entry.id;
      qa.mode = entry.kind === "withdrawal" ? "withdraw" : "expense";
      qa.amt = amountToStr(entry.stayId ? R.stayTotal(entry.stayId) : entry.amount);
      qa.cur = entry.currency; qa.cat = entry.category || qa.cat;
      qa.cash = !!entry.cash; qa.refund = !!entry.reimbursed;
      qa.note = entry.note || ""; qa.place = entry.place || "";
      qa.date = entry.checkIn || entry.date; qa.checkout = entry.checkOut || "";
      qa.details = true;
    }
    ui.sheet = "add";
  }

  function currencyChoices(s) {
    var counts = {};
    s.expenses.forEach(function (e) { if (e.currency) counts[e.currency] = (counts[e.currency] || 0) + 1; });
    var list = [qa.cur, s.trip.baseCurrency];
    if (lastPick.currency) list.push(lastPick.currency);
    Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).forEach(function (c) { list.push(c); });
    var seen = {}, out = [];
    list.forEach(function (c) { if (c && s.rates[c] && !seen[c] && out.length < 4) { seen[c] = true; out.push(c); } });
    return out;
  }

  function convText(s) {
    var v = strToAmount(qa.amt);
    var base = s.trip.baseCurrency;
    if (!(v > 0) || qa.cur === base || !s.rates[qa.cur]) return "&nbsp;";
    return "≈ " + money(v * s.rates[qa.cur], base);
  }

  function renderAdd(s) {
    var editing = !!qa.id;
    var withdraw = qa.mode === "withdraw";
    var title = withdraw ? (editing ? "Abhebung bearbeiten" : "Bargeld abgehoben") : (editing ? "Eintrag bearbeiten" : "Neue Ausgabe");

    var scan = "";
    var headScan = !withdraw && !editing ? '<label class="head-scan">' + icon("scan", 18) + "Bon scannen" + scanInput() + "</label>" : "";
    if (qa.scan) {
      var sc = qa.scan;
      scan += '<div class="scan-state' + (sc.state === "err" ? " err" : "") + '" id="scan-state">' + scanStateHtml(sc) + "</div>";
    }

    var curs = currencyChoices(s);
    var curRow = '<div class="qa-cur" role="radiogroup" aria-label="Währung">' + curs.map(function (c) {
      return '<button class="chip' + (c === qa.cur ? " on" : "") + '" data-a="qa-cur" data-cur="' + c + '">' + flagFor(c) + " " + c + "</button>";
    }).join("") + '<select id="qa-cur-sel" aria-label="Andere Währung"><option value="">Andere …</option>' +
      Object.keys(s.rates).sort().map(function (c) { return '<option value="' + c + '">' + flagFor(c) + " " + c + "</option>"; }).join("") + "</select></div>";

    var cats = withdraw ? "" : '<div class="cats" role="radiogroup" aria-label="Kategorie">' + R.CATEGORIES.map(function (c) {
      return '<button class="cat' + (qa.cat === c.id ? " on" : "") + '" style="--c:' + R.catColor(c.id) + '" data-a="qa-cat" data-cat="' + c.id + '" role="radio" aria-checked="' + (qa.cat === c.id) + '">' + pict(c.id) + esc(c.label) + "</button>";
    }).join("") + "</div>";

    var keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "del"];
    var pad = '<div class="pad">' + keys.map(function (k) {
      return '<button class="key' + (k === "," || k === "del" ? " soft" : "") + '" data-a="key" data-k="' + k + '" aria-label="' + (k === "del" ? "Löschen" : k) + '">' + (k === "del" ? icon("back", 24) : k) + "</button>";
    }).join("") + "</div>";

    var opts = withdraw ? "" : '<div class="qa-opts"><div class="seg" role="radiogroup" aria-label="Bezahlt mit">' +
      '<button class="' + (!qa.cash ? "on" : "") + '" data-a="qa-cash" data-v="0">Karte</button>' +
      '<button class="' + (qa.cash ? "on" : "") + '" data-a="qa-cash" data-v="1">Bar</button></div>' +
      '<button class="more-btn' + (qa.details ? " on" : "") + '" data-a="qa-details" aria-expanded="' + qa.details + '">' + icon("pen", 16) + " Details</button></div>";

    var details = "";
    if (qa.details || withdraw) {
      var stay = !withdraw && qa.cat === "unterkunft";
      details = '<div class="qa-details">' +
        '<div class="field"><label for="qa-note">' + (withdraw ? "Notiz" : "Beschreibung") + '</label><input id="qa-note" data-qa="note" type="text" maxlength="60" placeholder="' + (withdraw ? "z. B. Automat Flughafen" : "z. B. Pad Thai am Nachtmarkt") + '" value="' + esc(qa.note) + '" /></div>' +
        (stay
          ? '<div class="field-row"><div class="field"><label for="qa-date">Anreise</label><input id="qa-date" data-qa="date" type="date" value="' + esc(qa.date) + '" /></div>' +
            '<div class="field"><label for="qa-out">Abreise</label><input id="qa-out" data-qa="checkout" type="date" value="' + esc(qa.checkout) + '" /></div></div>' +
            '<p class="hint" id="qa-nights" style="margin:-6px 2px 12px">' + nightsText() + "</p>"
          : '<div class="field"><label for="qa-date">Datum</label><input id="qa-date" data-qa="date" type="date" value="' + esc(qa.date) + '" /></div>') +
        (withdraw ? "" :
          '<div class="field"><label for="qa-place">Ort</label><input id="qa-place" data-qa="place" type="text" maxlength="40" placeholder="z. B. Chiang Mai" value="' + esc(qa.place) + '" /></div>' +
          '<div class="field"><span class="lbl">Wer zahlt am Ende?</span><div class="seg">' +
          '<button class="' + (!qa.refund ? "on" : "") + '" data-a="qa-refund" data-v="0">Ich selbst</button>' +
          '<button class="' + (qa.refund ? "on" : "") + '" data-a="qa-refund" data-v="1">Wird erstattet</button></div></div>' +
          '<div class="field"><span class="lbl">Fotos &amp; Belege</span><div class="photos" id="qa-photos"></div>' +
          '<label class="btn ghost sm">' + icon("camera", 18) + ' Foto hinzufügen<input type="file" class="photo-input" accept="image/*" multiple hidden /></label></div>') +
        "</div>";
    }

    var del = editing ? '<button class="btn danger sm" data-a="qa-delete" style="margin-top:10px">' + icon("trash", 18) + (qa.confirmDel ? " Wirklich löschen?" : " Löschen") + "</button>" : "";

    var body = scan +
      '<div class="qa-amount"><div class="qa-value' + (qa.amt ? "" : " empty") + '" id="qa-value" aria-live="polite">' + fmtTyped(qa.amt) + "</div>" +
      '<div class="qa-conv" id="qa-conv">' + convText(s) + "</div></div>" + curRow +
      (withdraw ? "" : cats) + pad + opts + details + del;
    var foot = '<button class="btn" data-a="qa-save">' + icon("check", 20) + (editing ? " Änderungen speichern" : withdraw ? " Abhebung speichern" : " Speichern") + "</button>";
    return sheet(title, body, { full: true, headExtra: headScan, foot: foot });
  }

  function nightsText() {
    if (!qa.date || !qa.checkout || qa.checkout <= qa.date) return "Abreise eintragen, dann wird der Betrag auf die Nächte verteilt.";
    var n = daysBetween(qa.date, qa.checkout);
    var v = strToAmount(qa.amt);
    return n + (n === 1 ? " Nacht" : " Nächte") + (v > 0 ? " · " + money(v / n, qa.cur) + " pro Nacht" : "");
  }

  function scanStateHtml(sc) {
    if (sc.state === "load") return "<b>Scanner wird vorbereitet …</b><div class=\"hint\">Beim ersten Mal werden ca. 7 MB geladen, danach geht’s offline.</div><div class=\"bar\"><i style=\"width:" + Math.round((sc.p || 0) * 100) + '%"></i></div>';
    if (sc.state === "read") return "<b>Bon wird gelesen …</b><div class=\"bar\"><i style=\"width:" + Math.round((sc.p || 0) * 100) + '%"></i></div>';
    if (sc.state === "err") return "<b>" + esc(sc.msg) + "</b>";
    return sc.msg;
  }

  function updateAmountDom() {
    var s = R.getState();
    var v = document.getElementById("qa-value");
    if (v) { v.textContent = fmtTyped(qa.amt); v.classList.toggle("empty", !qa.amt); }
    var c = document.getElementById("qa-conv");
    if (c) c.innerHTML = convText(s);
    var n = document.getElementById("qa-nights");
    if (n) n.textContent = nightsText();
  }

  function pressKey(k) {
    var a = qa.amt;
    if (k === "del") a = a.slice(0, -1);
    else if (k === ",") { if (a.indexOf(",") === -1) a = (a || "0") + ","; }
    else {
      var parts = a.split(",");
      if (parts.length > 1 && parts[1].length >= 2) return;
      if (parts[0].replace(/^0+/, "").length >= 9 && parts.length === 1) return;
      a = (a === "0" ? "" : a) + k;
    }
    qa.amt = a;
    updateAmountDom();
  }

  function loadThumbs() {
    var wrap = document.getElementById("qa-photos");
    if (!wrap || !qa) return;
    var html = "";
    if (qa.id) {
      var e = findExpense(qa.id);
      ((e && e.photoIds) || []).forEach(function (pid) {
        html += '<span class="thumb"><img data-photo-id="' + esc(pid) + '" alt="Beleg" data-a="view-photo" data-id="' + esc(pid) + '" />' +
          '<button class="thumb-x" data-a="del-photo" data-id="' + esc(pid) + '" aria-label="Foto entfernen">×</button></span>';
      });
    }
    qa.photos.forEach(function (u, i) {
      html += '<span class="thumb"><img src="' + u + '" alt="Neues Foto" /><button class="thumb-x" data-a="del-temp-photo" data-i="' + i + '" aria-label="Foto entfernen">×</button></span>';
    });
    wrap.innerHTML = html;
    wrap.querySelectorAll("img[data-photo-id]").forEach(function (img) {
      R.fetchPhoto(img.getAttribute("data-photo-id")).then(function (u) { if (u) img.src = u; });
    });
  }

  function findExpense(id) {
    var ex = R.getState().expenses;
    for (var i = 0; i < ex.length; i++) if (ex[i].id === id) return ex[i];
    return null;
  }

  function saveQa() {
    var s = R.getState();
    var amount = strToAmount(qa.amt);
    if (!(amount > 0)) {
      var v = document.getElementById("qa-value");
      if (v) { v.classList.remove("shake"); void v.offsetWidth; v.classList.add("shake"); }
      return;
    }
    var created = null, label;
    if (qa.mode === "withdraw") {
      if (qa.id) R.updateExpense(qa.id, { amount: amount, currency: qa.cur, date: qa.date || R.todayISO(), note: qa.note.trim() });
      else created = R.addWithdrawal({ amount: amount, currency: qa.cur, date: qa.date || R.todayISO(), note: qa.note.trim(), person: s.sync.person || "Ich" });
      label = money(amount, qa.cur) + " in den Geldbeutel";
    } else {
      var stay = qa.cat === "unterkunft" && qa.date && qa.checkout && qa.checkout > qa.date;
      var payload = {
        amount: amount, currency: qa.cur, category: qa.cat, person: s.sync.person || "Ich", shared: true,
        reimbursed: qa.refund, cash: qa.cash,
        checkIn: qa.cat === "unterkunft" ? qa.date : null, checkOut: qa.cat === "unterkunft" && qa.checkout ? qa.checkout : null,
        date: qa.date || R.todayISO(), place: qa.place.trim(), note: qa.note.trim()
      };
      var old = qa.id ? findExpense(qa.id) : null;
      if (old && old.stayId) R.replaceStay(old.stayId, payload);
      else if (old && stay) { R.deleteExpense(old.id); R.addStay(payload); }
      else if (old) R.updateExpense(old.id, payload);
      else if (stay) {
        var made = R.addStay(payload);
        qa.photos.forEach(function (u) { R.addPhoto(made[0].id, u); });
        created = { stayId: made[0].stayId };
      } else {
        var e = R.addExpense(payload);
        qa.photos.forEach(function (u) { R.addPhoto(e.id, u); });
        created = { id: e.id };
      }
      if (!qa.id) saveLastPick(qa.cat, qa.cur);
      label = money(amount, qa.cur) + " · " + R.catFor(qa.cat).label;
    }
    var wasEdit = !!qa.id;
    qa = null;
    ui.sheet = null;
    showToast(wasEdit ? "Geändert: " + label : "Gespeichert: " + label, created);
    render();
  }

  var toastTimer = null;
  function showToast(text, undo) {
    ui.toast = { text: text, undo: undo || null };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast = null; var t = appEl.querySelector(".toast"); if (t) t.remove(); }, 4500);
  }

  /* ----- Scannen ----- */

  function startScan(file) {
    if (!file) return;
    if (!qa || ui.sheet !== "add") { openAdd("expense"); }
    qa.details = true;
    qa.scan = { state: window.TripCashScan && window.TripCashScan.isLoaded() ? "read" : "load", p: 0 };
    render();
    R.compressImage(file).then(function (u) { if (qa) { qa.photos.push(u); loadThumbs(); } }).catch(function () {});
    if (!window.TripCashScan) { qa.scan = { state: "err", msg: "Scanner nicht verfügbar." }; render(); return; }
    window.TripCashScan.scan(file, function (phase, p) {
      if (!qa || !qa.scan) return;
      qa.scan.state = phase === "read" ? "read" : "load";
      qa.scan.p = p;
      var el = document.getElementById("scan-state");
      if (el) el.innerHTML = scanStateHtml(qa.scan);
    }, { dollar: dollarHint() }).then(function (r) {
      if (!qa) return;
      scannerState.ready = true;
      var s = R.getState();
      var found = [];
      if (r.amount > 0) { qa.amt = amountToStr(r.amount); found.push("Summe " + fmtTyped(qa.amt)); }
      if (r.currency && s.rates[r.currency]) qa.cur = r.currency;
      if (r.date) { qa.date = r.date; found.push(dDE(r.date, true)); }
      if (r.merchant && !qa.note) { qa.note = r.merchant; found.push(r.merchant); }
      if (r.category) qa.cat = r.category;
      qa.scan = r.amount > 0
        ? { state: "done", msg: "<b>Erkannt:</b> " + esc(found.join(" · ")) + '<div class="hint">Kurz prüfen, dann speichern. Der Bon hängt als Foto am Eintrag.</div>' }
        : { state: "err", msg: "Summe nicht gefunden — bitte Betrag eintippen. Das Foto ist trotzdem angehängt." };
      render();
    }).catch(function () {
      if (!qa) return;
      qa.scan = { state: "err", msg: navigator.onLine === false
        ? "Der Scanner muss einmal mit Internet geladen werden (Mehr → Bon-Scanner). Betrag bitte eintippen."
        : "Bon konnte nicht gelesen werden. Betrag bitte eintippen." };
      render();
    });
  }

  // Welche Dollar-Währung meint "$" auf dem Bon? Die der Reise, sonst NZD.
  function dollarHint() {
    var s = R.getState();
    var dollars = ["NZD", "AUD", "USD", "SGD", "CAD", "FJD"];
    var counts = {};
    s.expenses.forEach(function (e) { if (dollars.indexOf(e.currency) !== -1) counts[e.currency] = (counts[e.currency] || 0) + 1; });
    var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0];
    if (top) return top;
    if (dollars.indexOf(qa && qa.cur) !== -1) return qa.cur;
    if (dollars.indexOf(s.trip.baseCurrency) !== -1) return s.trip.baseCurrency;
    return "NZD";
  }

  function prepScanner() {
    if (!window.TripCashScan || scannerState.busy) return;
    scannerState.busy = true; scannerState.p = 0;
    var sub = document.getElementById("scanner-sub");
    if (sub) sub.textContent = "Wird geladen …";
    window.TripCashScan.prepare(function (ph, p) {
      scannerState.p = p;
      var el = document.getElementById("scanner-sub");
      if (el) el.textContent = "Wird geladen … " + Math.round(p * 100) + " %";
    }).then(function () {
      scannerState.busy = false; scannerState.ready = true;
      try { localStorage.setItem("reisekasse:scannerReady", "1"); } catch (e) {}
      var el = document.getElementById("scanner-sub");
      if (el) el.textContent = "Bereit — funktioniert offline";
    }).catch(function () {
      scannerState.busy = false;
      var el = document.getElementById("scanner-sub");
      if (el) el.textContent = "Laden fehlgeschlagen — bitte mit Internet nochmal";
    });
  }
  try { scannerState.ready = localStorage.getItem("reisekasse:scannerReady") === "1"; } catch (e) {}

  /* ----- Reise anlegen / bearbeiten ----- */

  var tripDraft = null;
  function renderTripSheet(s) {
    var isNew = tripDraft && tripDraft.isNew;
    var t = isNew ? { name: "", startDate: "", endDate: "", budget: 0, baseCurrency: "EUR" } : s.trip;
    var curs = Object.keys(s.rates).sort();
    var body = '<div class="field"><label for="t-name">Name</label><input id="t-name" type="text" maxlength="40" placeholder="z. B. Thailand 2027" value="' + esc(t.name) + '" /></div>' +
      '<div class="field-row"><div class="field"><label for="t-start">Start</label><input id="t-start" type="date" value="' + esc(t.startDate || "") + '" /></div>' +
      '<div class="field"><label for="t-end">Ende</label><input id="t-end" type="date" value="' + esc(t.endDate || "") + '" /></div></div>' +
      '<div class="field-row"><div class="field" style="flex:1.4"><label for="t-budget">Budget (optional)</label><input id="t-budget" type="text" inputmode="decimal" placeholder="z. B. 2.500" value="' + (t.budget > 0 ? String(t.budget).replace(".", ",") : "") + '" /></div>' +
      '<div class="field"><label for="t-base">Hauswährung</label><select id="t-base">' + curs.map(function (c) {
        return '<option value="' + c + '"' + (c === (t.baseCurrency || "EUR") ? " selected" : "") + ">" + flagFor(c) + " " + c + "</option>";
      }).join("") + "</select></div></div>" +
      '<p class="hint" style="margin:-4px 2px 16px">Mit Zeitraum und Budget zeigt dir die Übersicht, wie viel du pro Tag noch ausgeben kannst.</p>' +
      '<button class="btn" data-a="trip-save">' + icon("check", 20) + (isNew ? " Reise anlegen" : " Speichern") + "</button>";
    return sheet(isNew ? "Neue Reise" : "Reise bearbeiten", body);
  }

  function saveTripSheet() {
    var s = R.getState();
    var name = (document.getElementById("t-name").value || "").trim();
    if (!name) { document.getElementById("t-name").focus(); return; }
    var bud = parseFloat(String(document.getElementById("t-budget").value || "").replace(/\./g, "").replace(",", ".")) || 0;
    var base = document.getElementById("t-base").value;
    var start = document.getElementById("t-start").value, end = document.getElementById("t-end").value;
    if (start && end && end < start) { var x = start; start = end; end = x; }
    if (tripDraft && tripDraft.isNew) {
      R.createTrip(name, undefined, bud);
      ui.view = "trip"; ui.tab = "overview";
    }
    s = R.getState();
    if (base !== s.trip.baseCurrency) rebase(base);
    R.updateTrip({ name: name, startDate: start || (tripDraft && tripDraft.isNew ? R.todayISO() : ""), endDate: end, budget: bud > 0 ? bud : 0, baseCurrency: base });
    if (tripDraft && tripDraft.isNew && base !== "EUR") R.refreshRatesIfNeeded(true).then(function () { render(); });
    tripDraft = null;
    ui.sheet = null;
    render();
  }

  // Kurse auf neue Hauswährung umrechnen ("1 Einheit = X Hauswährung")
  function rebase(newBase) {
    var s = R.getState();
    var r = s.rates[newBase] || 1;
    var nr = {};
    Object.keys(s.rates).forEach(function (c) { nr[c] = s.rates[c] / r; });
    nr[newBase] = 1;
    R.updateRates(nr);
  }

  /* ----- Kurse ----- */

  function renderRates(s) {
    var base = s.trip.baseCurrency;
    var rows = Object.keys(s.rates).filter(function (c) { return c !== base; }).sort().map(function (c) {
      return '<div class="field-row" style="align-items:center;margin-bottom:8px"><span style="width:84px;font-weight:600">' + flagFor(c) + " " + c + "</span>" +
        '<input class="inp" type="text" inputmode="decimal" data-rate="' + c + '" value="' + String(+s.rates[c].toPrecision(6)).replace(".", ",") + '" aria-label="Kurs ' + c + '" /></div>';
    }).join("");
    var body = '<div class="card" style="display:flex;gap:12px;align-items:center;margin-bottom:14px"><div class="grow" style="flex:1"><b>' + esc(R.rateStatusText()) + '</b><div class="hint">Mit Internet werden die Kurse automatisch geholt. Offline gelten die zuletzt geladenen.</div></div>' +
      '<button class="btn sm dark" style="width:auto" data-a="rates-refresh">' + icon("rate", 18) + " Aktualisieren</button></div>" +
      '<p class="lbl">1 Einheit = X ' + esc(base) + "</p>" + rows +
      '<div class="field-row" style="margin:12px 0 16px"><input class="inp" id="new-cur" type="text" maxlength="3" placeholder="Neue Währung, z. B. LKR" style="text-transform:uppercase" /><button class="btn sm ghost" style="width:auto" data-a="rates-add">' + icon("plus", 18) + "</button></div>" +
      '<p class="hint" style="margin-bottom:14px">Geänderte Kurse gelten für neue Einträge. Bereits gespeicherte Ausgaben behalten ihren Kurs.</p>' +
      '<button class="btn" data-a="rates-save">' + icon("check", 20) + " Speichern</button>";
    return sheet("Wechselkurse", body);
  }

  /* ----- Umrechner ----- */

  var CALC_KEY = "reisekasse:calc";
  var calc = (function () { try { return JSON.parse(localStorage.getItem(CALC_KEY) || "null") || {}; } catch (e) { return {}; } })();
  function renderConverter(s) {
    var curs = Object.keys(s.rates).sort();
    var base = R.activeTripCode() ? s.trip.baseCurrency : "EUR";
    var from = s.rates[calc.from] ? calc.from : (curs.filter(function (c) { return c !== base; })[0] || base);
    var to = s.rates[calc.to] ? calc.to : base;
    calc.from = from; calc.to = to;
    function opts(sel) { return curs.map(function (c) { return '<option value="' + c + '"' + (c === sel ? " selected" : "") + ">" + flagFor(c) + " " + c + "</option>"; }).join(""); }
    var body = '<div class="field"><label for="c-amt">Betrag</label><input id="c-amt" type="text" inputmode="decimal" placeholder="0" value="' + esc(calc.amount || "") + '" style="font-size:24px;font-weight:700" /></div>' +
      '<div class="field-row" style="align-items:flex-end"><div class="field"><label for="c-from">Von</label><select id="c-from">' + opts(from) + "</select></div>" +
      '<button class="sheet-x" style="margin-bottom:16px;flex-shrink:0" data-a="calc-swap" aria-label="Tauschen">' + icon("swap", 18) + "</button>" +
      '<div class="field"><label for="c-to">Nach</label><select id="c-to">' + opts(to) + "</select></div></div>" +
      '<div class="card" style="text-align:center"><div class="num" id="c-res" style="font-size:38px;font-weight:800">' + calcResult(s) + "</div>" +
      '<div class="hint" id="c-one">' + calcOne(s) + "</div></div>";
    return sheet("Währungsrechner", body);
  }
  function calcResult(s) {
    var v = strToAmount(calc.amount);
    if (!(v > 0) || !s.rates[calc.from] || !s.rates[calc.to]) return "—";
    return money(v * s.rates[calc.from] / s.rates[calc.to], calc.to);
  }
  function calcOne(s) {
    if (!s.rates[calc.from] || !s.rates[calc.to]) return "";
    return "1 " + calc.from + " = " + money(s.rates[calc.from] / s.rates[calc.to], calc.to) + " · " + esc(R.rateStatusText());
  }
  function saveCalc() { try { localStorage.setItem(CALC_KEY, JSON.stringify(calc)); } catch (e) {} }

  /* ----- Profil ----- */

  function renderProfile(s) {
    var st = R.appStats();
    var body = '<div class="field"><label for="p-name">Dein Name</label><input id="p-name" type="text" maxlength="20" placeholder="z. B. Max" value="' + esc(s.sync.person || "") + '" /></div>' +
      '<div class="field"><span class="lbl">Darstellung</span>' + themeSeg() + "</div>" +
      '<div class="card" style="margin-bottom:16px"><b>' + st.trips + (st.trips === 1 ? " Reise" : " Reisen") + " · " + st.entries + " Einträge · " + st.photos + " Fotos</b>" +
      (st.currencies.length ? '<div style="font-size:22px;letter-spacing:4px;margin-top:6px">' + st.currencies.map(flagFor).join("") + "</div>" : "") + "</div>" +
      backupGroup() +
      '<div class="group" style="margin-bottom:16px">' + scannerItem() + "</div>" +
      '<button class="btn" data-a="profile-save">' + icon("check", 20) + " Speichern</button>" +
      '<p class="hint" style="text-align:center;margin-top:12px">TripCash ' + APP_VERSION + " · offline</p>";
    return sheet("Profil & App", body);
  }

  /* ----- Galerie ----- */

  function renderGallery() {
    var refs = R.allPhotoRefs();
    var body = refs.length ? '<div class="gal">' + refs.map(function (r) {
      return '<button data-a="view-photo" data-id="' + esc(r.photoId) + '"><img data-photo-id="' + esc(r.photoId) + '" alt="" /><span>' + esc(r.expense.note || R.catFor(r.expense.category).label) + "</span></button>";
    }).join("") + "</div>" : '<div class="empty"><h3>Noch keine Fotos</h3><p>Scanne einen Bon oder häng beim Eintragen ein Foto an.</p></div>';
    return sheet("Belege & Fotos", body, { full: true });
  }
  function loadGallery() {
    document.querySelectorAll(".gal img[data-photo-id]").forEach(function (img) {
      R.fetchPhoto(img.getAttribute("data-photo-id")).then(function (u) { if (u) img.src = u; });
    });
  }
  function renderViewer() {
    var ref = null;
    R.allPhotoRefs().forEach(function (r) { if (r.photoId === ui.photoView) ref = r; });
    var cap = ref ? (ref.expense.note || R.catFor(ref.expense.category).label) + " · " + dDE(ref.expense.date, true) + " · " + money(ref.expense.amount, ref.expense.currency) : "";
    return '<div class="viewer" data-a="close-viewer"><img id="viewer-img" alt="Beleg" /><p>' + esc(cap) + "</p>" +
      '<button class="sheet-x" data-a="close-viewer" aria-label="Schließen">' + icon("x", 18) + "</button></div>";
  }

  /* ----- Excel-Import ----- */

  var importDraft = null;
  function importKey(e) { return [e.date, Math.round(Number(e.amount) * 100), (e.currency || "").toUpperCase(), (e.note || "").trim().toLowerCase()].join("|"); }
  function splitDuplicates(rows) {
    if (!importDraft || importDraft.target !== "current") return { fresh: rows, dupes: 0 };
    var have = {};
    R.getState().expenses.forEach(function (e) { have[importKey(e)] = true; });
    var fresh = rows.filter(function (r) { return !have[importKey(r)]; });
    return { fresh: fresh, dupes: rows.length - fresh.length };
  }

  function renderImport(s) {
    var d = importDraft;
    if (!d) return "";
    if (d.busy) return sheet("Excel-Import", '<div class="busy">Tabelle wird gelesen …</div>');
    var r = d.result;
    if (d.error || !r || !r.ok) {
      return sheet("Excel-Import", '<div class="imp-err">' + esc(d.error || (r && r.reason) || "Die Datei konnte nicht gelesen werden.") + "</div>" +
        '<p class="hint" style="margin-bottom:16px">Die Tabelle braucht eine Spalte mit dem <b>Betrag</b> und am besten eine mit dem <b>Datum</b>. Eine Überschriften-Zeile wie „Datum | Was | Betrag | Währung“ hilft.</p>' +
        '<button class="btn ghost" data-a="close">Schließen</button>');
    }
    var split = splitDuplicates(r.rows), rows = split.fresh;
    var base = d.target === "new" ? "EUR" : s.trip.baseCurrency;
    var sum = 0;
    rows.forEach(function (e) {
      var rate = e.currency === base ? 1 : (e.rate > 0 ? e.rate : (s.rates[e.currency] || 0) / (s.rates[base] || 1));
      sum += e.amount * rate;
    });
    var dates = rows.map(function (e) { return e.date; }).sort();
    var names = { date: "Datum", amount: "Betrag", currency: "Währung", category: "Kategorie", note: "Beschreibung", place: "Ort", cash: "Bar", reimbursed: "Erstattet", rate: "Kurs" };
    var cols = Object.keys(r.labels || {}).map(function (f) { return '<span class="map-chip"><b>' + names[f] + "</b> ← „" + esc(r.labels[f]) + "“</span>"; }).join("");
    var unknown = {};
    rows.forEach(function (e) { if (!s.rates[e.currency]) unknown[e.currency] = true; });
    var def = (d.fileName || "Meine Reise").replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim().slice(0, 40);
    def = def.charAt(0).toUpperCase() + def.slice(1);
    var preview = rows.slice(0, 6).map(function (e) {
      return '<div class="row" style="padding:10px 12px">' + pict(e.category, true) + '<span class="row-main"><span class="row-title">' + esc(e.note || R.catFor(e.category).label) +
        '</span><span class="row-meta">' + dDE(e.date, true) + "</span></span><span class=\"row-amt\"><b>" + money(e.amount, e.currency) + "</b></span></div>";
    }).join("");
    var body = '<div class="imp-sum"><b>' + rows.length + (rows.length === 1 ? " Ausgabe" : " Ausgaben") + " erkannt</b>" +
      '<div class="hint">' + (dates.length ? dDE(dates[0], true) + (dates[dates.length - 1] !== dates[0] ? " – " + dDE(dates[dates.length - 1], true) : "") + " · " : "") + "Summe ≈ " + money(sum, base) + "</div>" +
      (r.skipped ? '<div class="hint">' + r.skipped + " Zeile" + (r.skipped === 1 ? "" : "n") + " übersprungen (Summen, leere Beträge)</div>" : "") +
      (split.dupes ? '<div class="hint">' + split.dupes + " schon vorhanden — werden nicht doppelt angelegt</div>" : "") + "</div>" +
      (cols ? '<div class="field"><span class="lbl">Erkannte Spalten</span><div class="map-chips">' + cols + "</div></div>" : "") +
      (preview ? '<div class="field"><span class="lbl">Vorschau</span><div class="rows">' + preview + "</div>" +
        (rows.length > 6 ? '<p class="hint" style="text-align:center">… und ' + (rows.length - 6) + " weitere</p>" : "") + "</div>" : "") +
      (Object.keys(unknown).length ? '<p class="hint" style="margin-bottom:12px">Neue Währung: <b>' + Object.keys(unknown).map(esc).join(", ") + "</b> — Kurs danach unter Mehr → Wechselkurse prüfen.</p>" : "") +
      '<p class="hint" style="margin-bottom:14px">Kategorien werden aus der Beschreibung geraten (Hotel → Unterkunft, Taxi → Transport). Jeden Eintrag kannst du danach antippen und ändern.</p>' +
      (d.target === "new" ? '<div class="field"><label for="imp-name">Name der Reise</label><input id="imp-name" type="text" maxlength="40" value="' + esc(def) + '" /></div>'
        : '<p class="hint" style="margin-bottom:14px">Wird in <b>' + esc(s.trip.name) + "</b> übernommen.</p>") +
      (rows.length ? '<button class="btn" data-a="import-go">' + icon("check", 20) + " " + rows.length + " übernehmen</button>" : '<button class="btn ghost" data-a="close">Nichts Neues — schließen</button>');
    return sheet("Excel-Import", body, { full: true });
  }

  function startImport(file, target) {
    if (!file || !window.TripCashExcel) return;
    var s = R.getState();
    importDraft = { busy: true, fileName: file.name, target: target };
    ui.sheet = "import";
    render();
    window.TripCashExcel.parseFile(file, {
      baseCurrency: target === "new" ? "EUR" : s.trip.baseCurrency,
      year: parseInt((s.trip.startDate || R.todayISO()).slice(0, 4), 10)
    }).then(function (res) { importDraft = { result: res, fileName: file.name, target: target }; render(); })
      .catch(function () { importDraft = { error: "Die Datei konnte nicht gelesen werden. Ist es eine Excel- oder CSV-Datei?", fileName: file.name, target: target }; render(); });
  }

  function runImport() {
    if (!importDraft || !importDraft.result) return;
    var rows = splitDuplicates(importDraft.result.rows).fresh;
    if (importDraft.target === "new") {
      var nm = document.getElementById("imp-name");
      R.createTrip(((nm && nm.value) || "").trim() || "Meine Reise");
      var ds = rows.map(function (e) { return e.date; }).sort();
      if (ds.length) R.updateTrip({ startDate: ds[0], endDate: ds[ds.length - 1] });
    }
    var res = R.importExpenses(rows);
    importDraft = null;
    ui.sheet = null; ui.view = "trip"; ui.tab = "overview";
    showToast(res.added + " Ausgaben übernommen" + (res.newCurrencies.length ? " — Kurs für " + res.newCurrencies.join(", ") + " prüfen" : ""));
    render();
  }

  /* ---------------- Datei speichern ---------------- */

  function saveFile(blob, filename) {
    var touch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    try {
      var file = new File([blob], filename, { type: blob.type });
      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: filename }).then(function () { return true; }, function (err) {
          if (err && err.name === "AbortError") return false;
          download(blob, filename); return true;
        });
      }
    } catch (e) {}
    download(blob, filename);
    return Promise.resolve(true);
  }
  function download(blob, filename) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  function doBackup() {
    R.buildBackup().then(function (data) {
      var blob = new Blob([JSON.stringify(data)], { type: "application/json" });
      return saveFile(blob, "TripCash-Sicherung-" + R.todayISO() + ".json").then(function (ok) {
        if (ok) { R.markBackupDone(); showToast("Sicherung erstellt"); render(); }
      });
    }).catch(function () { showToast("Sicherung fehlgeschlagen — bitte nochmal"); render(); });
  }

  function doRestore(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var data = null;
      try { data = JSON.parse(reader.result); } catch (e) {}
      if (!data || data.app !== "TripCash") { window.alert("Das ist keine TripCash-Sicherung."); return; }
      var n = Object.keys(data.slices || {}).length;
      var when = data.exportedAt ? new Date(data.exportedAt).toLocaleString("de-DE") : "?";
      if (!window.confirm("Sicherung vom " + when + " mit " + n + (n === 1 ? " Reise" : " Reisen") + " wiederherstellen?\n\nAlles, was gerade in der App ist, wird ersetzt.")) return;
      R.restoreBackup(data).then(function (err) { if (err) window.alert(err); else window.location.reload(); });
    };
    reader.readAsText(file);
  }

  /* ---------------- Onboarding ---------------- */

  var obName = "";
  function renderOnboarding(s) {
    var step = ui.ob, inner;
    if (step === 0) {
      inner = '<div class="ob-sign">' + ["essen", "transport", "unterkunft", "freizeit"].map(function (c) {
        return '<div style="background:' + R.catColor(c) + '">' + icon(R.catFor(c).icon, 26, "#fff") + "</div>";
      }).join("") + "</div>" +
        "<h1>Jede Ausgabe in <em>drei Sekunden</em> eingetragen.</h1>" +
        "<p>TripCash ist deine Reisekasse fürs Handy — ohne Internet, ohne Excel-Gefummel.</p>" +
        '<div class="ob-feats">' +
        '<div class="ob-feat"><span class="qi">' + icon("plus", 20) + "</span>Betrag tippen, Kategorie wählen, fertig</div>" +
        '<div class="ob-feat"><span class="qi">' + icon("scan", 20) + "</span>Kassenbon abfotografieren — Summe wird erkannt</div>" +
        '<div class="ob-feat"><span class="qi">' + icon("chart", 20) + "</span>Statistik pro Tag, Kategorie und Budget</div>" +
        '<div class="ob-feat"><span class="qi">' + icon("table", 20) + "</span>Excel-Tabelle übernehmen und exportieren</div></div>";
      inner = '<div class="ob-stage">' + inner + '</div><div class="ob-foot"><button class="btn" data-a="ob-next">Los geht’s</button></div>';
    } else if (step === 1) {
      inner = '<div class="ob-stage"><h1>Wie heißt du?</h1><p>Damit dich die App begrüßen kann. Bleibt auf deinem Handy.</p>' +
        '<input class="inp" id="ob-name" type="text" maxlength="20" placeholder="Dein Vorname" value="' + esc(obName || s.sync.person || "") + '" /></div>' +
        '<div class="ob-foot"><button class="btn" data-a="ob-next">Weiter</button></div>';
    } else {
      inner = '<div class="ob-stage"><h1>Wohin geht’s?</h1><p>Leg deine erste Reise an. Budget und Zeitraum kannst du später ergänzen.</p>' +
        '<input class="inp" id="ob-trip" type="text" maxlength="40" placeholder="z. B. Thailand 2027" /></div>' +
        '<div class="ob-foot"><button class="btn" data-a="ob-create">Reise anlegen</button>' +
        '<label class="btn ghost" style="background:var(--board-2);color:#fff;box-shadow:none">' + icon("table", 20) + " Ich habe eine Excel-Tabelle" + excelInput("ob") + "</label>" +
        '<button class="ob-link" data-a="ob-skip">Erst mal umschauen</button></div>';
    }
    var dots = '<div class="ob-dots">' + [0, 1, 2].map(function (i) { return '<i class="' + (i === step ? "on" : "") + '"></i>'; }).join("") + "</div>";
    return '<div class="ob">' + inner + dots + "</div>";
  }

  /* ---------------- Tooltip für Diagramme ---------------- */

  var tipEl = null;
  function showTip(el, x, y) {
    if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "tip"; document.body.appendChild(tipEl); }
    tipEl.innerHTML = esc(el.getAttribute("data-tip")) + (el.getAttribute("data-tip2") ? "<span>" + esc(el.getAttribute("data-tip2")) + "</span>" : "");
    tipEl.style.display = "block";
    var r = el.getBoundingClientRect();
    var left = x != null ? x : r.left + r.width / 2;
    left = Math.max(70, Math.min(window.innerWidth - 70, left));
    tipEl.style.left = left + "px";
    tipEl.style.top = Math.max(40, r.top) + "px";
  }
  function hideTip() { if (tipEl) tipEl.style.display = "none"; }

  /* ---------------- Events (delegiert) ---------------- */

  function closeSheet() { ui.sheet = null; qa = null; importDraft = null; tripDraft = null; render(); }

  appEl.addEventListener("click", function (evt) {
    var el = evt.target.closest("[data-a]");
    if (!el || !appEl.contains(el)) { hideTip(); return; }
    var a = el.getAttribute("data-a");
    var s = R.getState();

    switch (a) {
      case "sheet-bg": if (evt.target === el) closeSheet(); return;
      case "close": closeSheet(); return;
      case "tab": ui.tab = el.getAttribute("data-tab"); ui.sheet = null; render(); var m = document.getElementById("main"); if (m) m.scrollTop = 0; return;
      case "home": ui.view = "home"; ui.sheet = null; render(); return;
      case "open-trip": R.switchTrip(el.getAttribute("data-code")); ui.view = "trip"; ui.tab = "overview"; ui.catFilter = null; ui.search = ""; render(); return;
      case "new-trip": tripDraft = { isNew: true }; ui.sheet = "trip"; render(); setTimeout(function () { var n = document.getElementById("t-name"); if (n) n.focus(); }, 50); return;
      case "edit-trip": tripDraft = { isNew: false }; ui.sheet = "trip"; render(); return;
      case "trip-save": saveTripSheet(); return;
      case "add": openAdd("expense"); render(); return;
      case "withdraw": openAdd("withdraw"); render(); return;
      case "edit": var en = findExpense(el.getAttribute("data-id")); if (en) { openAdd(null, en); render(); } return;
      case "key": pressKey(el.getAttribute("data-k")); return;
      case "qa-cur":
        qa.cur = el.getAttribute("data-cur");
        el.parentNode.querySelectorAll(".chip").forEach(function (c) { c.classList.toggle("on", c === el); });
        updateAmountDom(); return;
      case "qa-cat":
        var prevStay = qa.cat === "unterkunft";
        qa.cat = el.getAttribute("data-cat");
        if ((qa.cat === "unterkunft") !== prevStay && qa.details) { render(); return; }
        el.parentNode.querySelectorAll(".cat").forEach(function (c) { c.classList.toggle("on", c === el); c.setAttribute("aria-checked", c === el); });
        return;
      case "qa-cash": qa.cash = el.getAttribute("data-v") === "1"; el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); return;
      case "qa-refund": qa.refund = el.getAttribute("data-v") === "1"; el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); return;
      case "qa-details": qa.details = !qa.details; render(); return;
      case "qa-save": saveQa(); return;
      case "qa-delete":
        if (!qa.confirmDel) { qa.confirmDel = true; el.innerHTML = icon("trash", 18) + " Wirklich löschen?"; return; }
        var de = findExpense(qa.id);
        if (de && de.stayId) R.deleteStay(de.stayId); else if (de) R.deleteExpense(de.id);
        qa = null; ui.sheet = null; showToast("Gelöscht"); render(); return;
      case "del-photo": evt.stopPropagation(); R.deletePhoto(el.getAttribute("data-id"), qa && qa.id); loadThumbs(); return;
      case "del-temp-photo": qa.photos.splice(+el.getAttribute("data-i"), 1); loadThumbs(); return;
      case "view-photo": ui.photoView = el.getAttribute("data-id"); render(); return;
      case "close-viewer": ui.photoView = null; render(); return;
      case "undo":
        var u = ui.toast && ui.toast.undo;
        if (u && u.stayId) R.deleteStay(u.stayId); else if (u && u.id) R.deleteExpense(u.id);
        ui.toast = null; render(); return;
      case "filter-cat":
        var fc = el.getAttribute("data-cat") || null;
        ui.catFilter = ui.tab === "list" && ui.catFilter === fc ? null : fc;
        ui.tab = "list"; render(); return;
      case "converter": ui.sheet = "converter"; render(); return;
      case "calc-swap": var f = calc.from; calc.from = calc.to; calc.to = f; saveCalc(); render(); return;
      case "profile": ui.sheet = "profile"; render(); return;
      case "profile-save":
        var pn = document.getElementById("p-name");
        R.updateSync({ dbUrl: "", person: pn ? pn.value : "" });
        ui.sheet = null; showToast("Gespeichert"); render(); return;
      case "theme":
        R.setTheme(el.getAttribute("data-theme"));
        render(); return;
      case "gallery": ui.sheet = "gallery"; render(); return;
      case "rates": ui.sheet = "rates"; render(); return;
      case "rates-refresh":
        el.disabled = true;
        R.refreshRatesIfNeeded(true).then(function () { render(); });
        return;
      case "rates-add":
        var nc = document.getElementById("new-cur"), code = (nc.value || "").trim().toUpperCase();
        if (!/^[A-Z]{3}$/.test(code)) { nc.focus(); return; }
        collectRates();
        if (!s.rates[code]) { s.rates[code] = 1; R.updateRates(s.rates); }
        render(); return;
      case "rates-save": collectRates(); ui.sheet = null; showToast("Kurse gespeichert"); render(); return;
      case "report": ui.reportView = true; render(); return;
      case "close-report": ui.reportView = false; render(); return;
      case "print-report": try { window.print(); } catch (e) {} return;
      case "export-xlsx":
        if (!window.TripCashExcel) return;
        showToast("Excel-Datei wird erstellt …"); render();
        window.TripCashExcel.exportXlsx().then(function (f) { return saveFile(f.blob, f.filename); })
          .then(function () { showToast("Excel-Datei erstellt"); render(); })
          .catch(function () { showToast("Export fehlgeschlagen — bitte nochmal"); render(); });
        return;
      case "import-go": runImport(); return;
      case "backup": doBackup(); return;
      case "prep-scanner": prepScanner(); return;
      case "delete-trip":
        if (el.getAttribute("data-armed") !== "1") {
          el.setAttribute("data-armed", "1");
          el.querySelector(".grow").textContent = "Nochmal tippen: Reise & alle Einträge löschen";
          return;
        }
        R.deleteTrip(R.activeTripCode());
        ui.view = "home"; showToast("Reise gelöscht"); render(); return;
      case "ob-next":
        var on = document.getElementById("ob-name");
        if (on) obName = on.value.trim();
        ui.ob++; render();
        setTimeout(function () { var i = document.querySelector(".ob .inp"); if (i) i.focus(); }, 60);
        return;
      case "ob-create":
        var tn = (document.getElementById("ob-trip").value || "").trim() || "Meine Reise";
        R.completeOnboarding(obName);
        R.createTrip(tn);
        ui.view = "trip"; ui.tab = "overview"; render(); return;
      case "ob-skip": R.completeOnboarding(obName); ui.view = "home"; render(); return;
    }
  });

  function collectRates() {
    var s = R.getState();
    var nr = Object.assign({}, s.rates);
    document.querySelectorAll("[data-rate]").forEach(function (inp) {
      var v = parseFloat(String(inp.value).replace(",", "."));
      if (v > 0) nr[inp.getAttribute("data-rate")] = v;
    });
    nr[s.trip.baseCurrency] = 1;
    R.updateRates(nr);
  }

  appEl.addEventListener("change", function (evt) {
    var t = evt.target;
    var file = t.files && t.files[0];
    if (t.classList.contains("excel-input")) {
      t.value = "";
      var target = t.getAttribute("data-target");
      if (target === "ob") { R.completeOnboarding(obName); target = "new"; }
      startImport(file, target);
    } else if (t.classList.contains("scan-input")) {
      t.value = "";
      startScan(file);
    } else if (t.classList.contains("photo-input")) {
      var files = Array.prototype.slice.call(t.files || []);
      t.value = "";
      files.forEach(function (f) { R.compressImage(f).then(function (u) { if (qa) { qa.photos.push(u); loadThumbs(); } }).catch(function () {}); });
    } else if (t.classList.contains("restore-input")) {
      t.value = "";
      if (file) doRestore(file);
    } else if (t.id === "qa-cur-sel" && t.value) {
      qa.cur = t.value; render();
    } else if (t.id === "c-from" || t.id === "c-to") {
      calc.from = document.getElementById("c-from").value; calc.to = document.getElementById("c-to").value; saveCalc(); updateCalc();
    } else if (t.getAttribute("data-qa") && qa) {
      qa[t.getAttribute("data-qa")] = t.value; updateAmountDom();
    }
  });

  appEl.addEventListener("input", function (evt) {
    var t = evt.target;
    if (t.id === "search") {
      ui.search = t.value;
      var lb = document.getElementById("list-body");
      if (lb) lb.innerHTML = renderListBody(R.getState());
    } else if (t.getAttribute("data-qa") && qa) {
      qa[t.getAttribute("data-qa")] = t.value;
      if (t.getAttribute("data-qa") !== "note" && t.getAttribute("data-qa") !== "place") updateAmountDom();
    } else if (t.id === "c-amt") {
      calc.amount = t.value; saveCalc(); updateCalc();
    }
  });

  function updateCalc() {
    var s = R.getState();
    var r = document.getElementById("c-res"), o = document.getElementById("c-one");
    if (r) r.textContent = calcResult(s);
    if (o) o.innerHTML = calcOne(s);
  }

  // Tooltips: antippen oder mit der Maus drüber
  appEl.addEventListener("pointerover", function (evt) {
    var el = evt.target.closest && evt.target.closest("[data-tip]");
    if (el && evt.pointerType === "mouse") showTip(el, evt.clientX);
  });
  appEl.addEventListener("pointerout", function (evt) { if (evt.pointerType === "mouse") hideTip(); });
  appEl.addEventListener("pointerdown", function (evt) {
    var el = evt.target.closest && evt.target.closest("[data-tip]");
    if (el && evt.pointerType !== "mouse") showTip(el, evt.clientX); else if (!el) hideTip();
  });
  appEl.addEventListener("scroll", hideTip, true);

  // Physische Tastatur im Schnell-Eintrag (Desktop)
  document.addEventListener("keydown", function (evt) {
    if (ui.sheet !== "add" || !qa) return;
    var tag = (evt.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "select" || tag === "textarea") return;
    if (/^[0-9]$/.test(evt.key)) pressKey(evt.key);
    else if (evt.key === "," || evt.key === ".") pressKey(",");
    else if (evt.key === "Backspace") pressKey("del");
    else if (evt.key === "Enter") saveQa();
    else if (evt.key === "Escape") closeSheet();
    else return;
    evt.preventDefault();
  });

  /* ---------------- Bericht (Druck) ---------------- */
  function reportDonut(byCat, total) {
    if (!total) return "";
    var R2 = 40, C = 2 * Math.PI * R2, off = 0;
    var segs = byCat.map(function (c) {
      var frac = c.value / total;
      var seg = '<circle r="' + R2 + '" cx="60" cy="60" fill="none" stroke="' + c.color + '" stroke-width="22" ' +
        'stroke-dasharray="' + (frac * C - (byCat.length > 1 ? 2 : 0)) + " " + C + '" stroke-dashoffset="' + (-off * C) + '" transform="rotate(-90 60 60)" />';
      off += frac;
      return seg;
    }).join("");
    return '<svg viewBox="0 0 120 120" class="rp-donut">' + segs + "</svg>";
  }

  function renderReport(s) {
    var d = R.computeDerived("all", false);
    var dAll = R.computeDerived("all", true);
    var st = R.SOLO ? null : R.computeSettlement();
    var weekdays = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

    // Tagesgruppen
    var groups = [], byDate = {};
    s.expenses.forEach(function (e) {
      if (!byDate[e.date]) { byDate[e.date] = []; groups.push(e.date); }
      byDate[e.date].push(e);
    });

    var catRows = d.byCat.map(function (c) {
      var cat = R.catFor(c.id);
      return '<div class="rp-legend"><i style="background:' + c.color + '"></i>' + cat.emoji + " " + esc(cat.label) +
        '<b class="mono">' + R.fmtMoney(c.value, d.base) + "</b></div>";
    }).join("");

    var settleHtml = "";
    if (st) {
      var pl = st.persons.map(function (p) {
        return '<div class="rp-line">' + esc(p.name) + " hat gezahlt<b class=\"mono\">" + R.fmtMoney(p.paid, st.base) + "</b></div>";
      }).join("");
      var tf = st.transfers.length
        ? st.transfers.map(function (t) {
            return '<div class="rp-transfer">' + esc(t.from) + " → " + esc(t.to) + ": <b class=\"mono\">" + R.fmtMoney(t.amount, st.base) + "</b></div>";
          }).join("")
        : '<div class="rp-transfer">✓ Alles ausgeglichen</div>';
      settleHtml = '<div class="rp-section"><h2>Ausgleich</h2>' + pl + tf + "</div>";
    }

    var budgetHtml = "";
    if (s.trip.budget > 0) {
      var pct = Math.min(100, Math.round(d.totalBase / s.trip.budget * 100));
      var over = d.totalBase > s.trip.budget;
      budgetHtml = '<div class="rp-section"><h2>Budget</h2>' +
        '<div class="budget-bar"><i style="width:' + pct + '%;background:' + (over ? "var(--red)" : "var(--gold)") + '"></i></div>' +
        '<div class="rp-line">' + R.fmtMoney(d.totalBase, d.base) + " von " + R.fmtMoney(s.trip.budget, d.base) +
        "<b>" + (over ? "überschritten" : pct + " %") + "</b></div></div>";
    }

    var days = groups.map(function (date) {
      var wd = "";
      try { wd = weekdays[new Date(date + "T12:00:00").getDay()] + ", "; } catch (e) {}
      var dayTotal = 0;
      var rows = byDate[date].map(function (e) {
        if (e.kind === "settlement") {
          return '<tr class="rp-settle"><td>✓</td><td>Ausgleich: ' + esc(e.from) + " → " + esc(e.to) + '</td><td></td><td class="mono">' + R.fmtMoney(e.amount, e.currency) + "</td></tr>";
        }
        if (e.kind === "withdrawal") {
          return '<tr class="rp-settle"><td>💵</td><td>Bargeld abgehoben' + (e.note ? '<span class="rp-info">' + esc(e.note) + "</span>" : "") + '</td><td class="mono rp-orig">' + flagFor(e.currency) + " " + R.fmtMoney(e.amount, e.currency) + '</td><td></td></tr>';
        }
        if (!e.reimbursed) dayTotal += R.convertExpense(e);
        var cat = R.catFor(e.category);
        var info = [R.SOLO ? "" : e.person, e.place, e.note].filter(Boolean).map(esc).join(" · ") +
          (e.shared === false && !R.SOLO ? " · privat" : "") + (e.cash ? " · bar" : "") + (e.reimbursed ? " · wird erstattet" : "");
        return "<tr><td>" + (cat.emoji || "•") + "</td><td>" + esc(cat.label) + (info ? '<span class="rp-info">' + info + "</span>" : "") + "</td>" +
          '<td class="mono rp-orig">' + flagFor(e.currency) + " " + R.fmtMoney(e.amount, e.currency) + "</td>" +
          '<td class="mono">' + R.fmtMoney(R.convertExpense(e), e.baseAtEntry) + "</td></tr>";
      }).join("");
      return '<div class="rp-day"><div class="rp-dayhead">' + wd + esc(dDE(date, true)) +
        '<b class="mono">' + R.fmtMoney(dayTotal, d.base) + "</b></div><table>" + rows + "</table></div>";
    }).join("");

    var range = s.trip.startDate ? s.trip.startDate + (s.trip.endDate ? " bis " + s.trip.endDate : "") : "";

    return '<div class="report">' +
      '<div class="report-topbar no-print">' +
      '<button class="btn ghost sm" data-a="close-report">' + icon("back", 18) + " Zurück</button>" +
      '<button class="btn sm" data-a="print-report">Als PDF sichern / Drucken</button>' +
      "</div>" +
      '<div class="rp-head"><div class="rp-logo">' + icon("wallet", 26, "#FFC629") + '</div>' +
      '<div><h1>' + esc(s.trip.name || "Meine Reise") + "</h1>" +
      '<div class="rp-meta">' + (range ? range + " · " : "") + d.dayCount + " Tage · " + s.expenses.filter(function(e){return e.kind!=="settlement" && e.kind!=="withdrawal";}).length + " Einträge · Basis " + flagFor(d.base) + " " + esc(d.base) + "</div></div></div>" +

      '<div class="rp-stats">' +
      '<div class="rp-stat"><span>Gesamt</span><b class="mono">' + R.fmtMoney(d.totalBase, d.base) + "</b></div>" +
      '<div class="rp-stat"><span>⌀ pro Tag</span><b class="mono">' + R.fmtMoney(d.avgPerDay, d.base) + "</b></div>" +
      (dAll.reimbursedTotal > 0 ? '<div class="rp-stat"><span>↩ Wird erstattet</span><b class="mono">' + R.fmtMoney(dAll.reimbursedTotal, d.base) + "</b></div>" +
        '<div class="rp-stat"><span>Reisekosten gesamt</span><b class="mono">' + R.fmtMoney(dAll.totalBase, d.base) + "</b></div>" : "") +
      "</div>" +
      budgetHtml +

      (d.byCat.length ? '<div class="rp-section"><h2>Nach Kategorien</h2><div class="rp-catwrap">' +
        reportDonut(d.byCat, d.totalBase) + '<div class="rp-legendwrap">' + catRows + "</div></div></div>" : "") +

      settleHtml +

      '<div class="rp-section"><h2>Alle Einträge</h2>' + (days || '<div class="rp-line">Noch keine Einträge.</div>') + "</div>" +

      '<div class="rp-foot">Erstellt mit TripCash · ' + new Date().toLocaleDateString("de-DE") + "</div>" +
      "</div>";
  }



  /* ---------------- Start ---------------- */

  function dismissBoot() {
    var boot = document.getElementById("boot");
    if (!boot) return;
    setTimeout(function () {
      boot.classList.add("out");
      setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 550);
    }, 500);
  }

  // Für die Statistik-Seite
  window.TripCashKit = { esc: esc, money: money, icon: icon, pict: pict, flagFor: flagFor, dDE: dDE, weekday: weekday, WD: WD, WD_LONG: WD_LONG,
    daysBetween: daysBetween, isExpense: isExpense, entryRow: entryRow, tripDays: tripDays };

  if (window.TripCashStats) window.TripCashStats.scope = function (v) { ui.scope = v; render(); };

  window.ReisekasseUI = {
    init: function () {
      if (R.activeTripCode() && R.listTrips().length) ui.view = "trip";
      render(); dismissBoot();
    },
    rerender: function () { if (ui.sheet || ui.photoView || ui.reportView) return; render(); },
    rerenderStatus: function () {},
    setView: function (v) { ui.view = v; render(); }
  };
})();
