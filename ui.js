/* TripCash — Oberfläche (v36).
   Aufbau: Startseite (Reisen) → Reise mit vier Tabs (Übersicht, Liste,
   Statistik, Mehr) und dem gelben + für den Schnell-Eintrag.
   Alles wird als HTML-String gerendert; Klicks laufen über EINEN
   delegierten Handler (data-a="aktion"). */

(function () {
  "use strict";
  var R = window.Reisekasse;
  var appEl = document.getElementById("app");
  var APP_VERSION = "77";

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
    if (isEn()) return p[2] + "/" + p[1] + (withYear ? "/" + p[0] : "");
    return p[2] + "." + p[1] + "." + (withYear ? p[0] : "");
  }
  function monthName(ym) {
    var d = new Date(ym + "-15T12:00:00");
    try { return d.toLocaleDateString(isEn() ? "en-NZ" : "de-DE", { month: "long", year: "numeric" }); } catch (e) { return ym; }
  }
  function isEn() { return !!(window.TripCashI18n && window.TripCashI18n.lang() === "en"); }
  function tr(s) { return window.TripCashI18n ? window.TripCashI18n.t(s) : s; }
  // Eigene Texte (Beschreibung, Ort, Namen) nie übersetzen
  function own(s) { return '<span translate="no">' + esc(s) + "</span>"; }
  // Zahl aus Eingabefeld — versteht "1.234,50" und "1,234.50"
  function parseNum(v) {
    if (window.TripCashExcel) { var n = window.TripCashExcel.parseAmount(String(v || "")); return isNaN(n) ? 0 : n; }
    return parseFloat(String(v || "").replace(",", ".")) || 0;
  }
  function weekday(iso) { try { return new Date(iso + "T12:00:00").getDay(); } catch (e) { return 0; } }
  function daysBetween(a, b) { return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  function addDays(iso, n) {
    var d = new Date(iso + "T12:00:00");
    d.setDate(d.getDate() + n);
    return window.tcISO(d);
  }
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
      refund: '<path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" />',
      bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" /><path d="M10 20.5a2 2 0 0 0 4 0" />',
      gauge: '<path d="M4 17a8 8 0 1 1 16 0" /><path d="M12 17l4-5" /><circle cx="12" cy="17" r="1.3" /><path d="M6.3 12.5l1 .6M12 8.6V9.8M17.7 12.5l-1 .6" />'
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

  // Tageslimit: fest eingestellt oder aus Restbudget / Resttage
  function dailyLimit(s) {
    var t = s.trip;
    if (t.dailyBudget > 0) return { limit: t.dailyBudget, fixed: true };
    if (!(t.budget > 0) || !t.endDate) return null;
    var today = R.todayISO();
    if (today > t.endDate) return null;
    var spentBefore = 0;
    s.expenses.forEach(function (e) { if (isExpense(e) && !e.reimbursed && e.date !== today) spentBefore += R.convertExpense(e); });
    var daysLeft = daysBetween(today < (t.startDate || today) ? t.startDate : today, t.endDate) + 1;
    if (daysLeft <= 0) return null;
    return { limit: Math.max(0, (t.budget - spentBefore) / daysLeft), fixed: false };
  }

  function todaySum(s) {
    var t = R.todayISO(), sum = 0;
    s.expenses.forEach(function (e) { if (isExpense(e) && !e.reimbursed && !e.prepaid && e.date === t) sum += R.convertExpense(e); });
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
        '<span class="row-meta">' + (e.note ? own(e.note) : "in den Geldbeutel") + "</span></span>" +
        '<span class="row-amt"><b>+' + money(e.amount, e.currency) + "</b></span></button>";
    }
    if (e.kind === "settlement") {
      return '<div class="row"><span class="pict" style="background:var(--muted)">' + icon("check", 20, "#fff") + '</span><span class="row-main"><span class="row-title">Ausgleich</span>' +
        '<span class="row-meta">' + esc(e.from) + " → " + esc(e.to) + '</span></span><span class="row-amt"><b>' + money(e.amount, e.currency) + "</b></span></div>";
    }
    var cat = R.catFor(e.category);
    var meta = [];
    if (e.note || e.sub) meta.push(esc(e.note && e.sub ? e.sub : e.note ? cat.label : cat.label));
    if (opts && opts.withDate) meta.push(WD[weekday(e.date)] + " " + dDE(e.date));
    if (e.stayNights > 1) meta.push((e.category === "unterkunft" ? "Nacht " : "Tag ") + (e.stayIndex + 1) + "/" + e.stayNights);
    if (e.place) meta.push(own(e.place));
    var tags = (e.cash ? '<span class="tag cash">bar</span>' : "") + (e.reimbursed ? '<span class="tag refund">erstattet</span>' : "") +
      (e.prepaid ? '<span class="tag">vorab</span>' : "") + (e.split && e.split.name ? '<span class="tag">mit ' + esc(e.split.name) + "</span>" : "") +
      (e.photoIds && e.photoIds.length ? '<span class="tag">' + icon("image", 12) + e.photoIds.length + "</span>" : "");
    var shared = e.split && e.split.name;
    var conv = e.currency !== base || shared ? '<span>' + (shared ? "dein Teil " : "") + money(R.convertExpense(e), base) + "</span>" : "";
    return '<button class="row" data-a="edit" data-id="' + esc(e.id) + '">' + pict(e.category) +
      '<span class="row-main"><span class="row-title"' + (e.note ? ' translate="no"' : "") + ">" + esc(e.note || e.sub || cat.label) + "</span>" +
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

  /* ----- YourTripNZ: optionaler Neuseeland-Modus (Schalter unter Mehr → Extras) ----- */
  function nzOn() { return !!R.getSettings().nzMode; }
  function brand() { return nzOn() ? "YourTripNZ" : "TripCash"; }
  function applyBrand() { try { document.title = brand(); } catch (e) {} }
  // Schnellstart: Apps öffnen per Weblink — ist die App installiert, öffnet Android sie oft direkt
  var NZ_APPS = [
    { id: "campermate", name: "CamperMate", ic: "🚐", url: "https://campermate.com", grp: "camp" },
    { id: "wikicamps", name: "WikiCamps", ic: "⛺", url: "https://wikicamps.co.nz", grp: "camp" },
    { id: "doc", name: "DOC Campsites", ic: "🏕️", url: "https://www.doc.govt.nz/parks-and-recreation/places-to-stay/", grp: "camp" },
    { id: "docbook", name: "DOC Bookings", ic: "🥾", url: "https://bookings.doc.govt.nz", grp: "camp" },
    { id: "gmaps", name: "Google Maps", ic: "🗺️", url: "https://www.google.com/maps", grp: "road" },
    { id: "metservice", name: "MetService", ic: "🌦️", url: "https://www.metservice.com", grp: "road" },
    { id: "niwa", name: "NIWA Weather", ic: "⛅", url: "https://weather.niwa.co.nz", grp: "road" },
    { id: "gaspy", name: "Gaspy", ic: "⛽", url: "https://www.gaspy.nz", grp: "road" },
    { id: "interislander", name: "Interislander", ic: "⛴️", url: "https://www.interislander.co.nz", grp: "road" },
    { id: "bluebridge", name: "Bluebridge", ic: "🚢", url: "https://www.bluebridge.co.nz", grp: "road" },
    { id: "asb", name: "ASB", ic: "🏦", url: "https://www.asb.co.nz", grp: "money" },
    { id: "wise", name: "Wise", ic: "💱", url: "https://wise.com", grp: "money" },
    { id: "woolworths", name: "Woolworths", ic: "🛒", url: "https://www.woolworths.co.nz", grp: "money" },
    { id: "paknsave", name: "Pak'nSave", ic: "🟨", url: "https://www.paknsave.co.nz", grp: "money" },
    { id: "newworld", name: "New World", ic: "🍎", url: "https://www.newworld.co.nz", grp: "money" },
    { id: "backpackerboard", name: "Backpacker Board", ic: "🎒", url: "https://www.backpackerboard.co.nz", grp: "work" },
    { id: "seek", name: "Seek Jobs", ic: "💼", url: "https://www.seek.co.nz", grp: "work" },
    { id: "myir", name: "myIR (IRD)", ic: "🧾", url: "https://myir.ird.govt.nz", grp: "work" },
    { id: "onenz", name: "One NZ", ic: "📶", url: "https://one.nz", grp: "work" },
    { id: "spark", name: "Spark", ic: "📡", url: "https://www.spark.co.nz", grp: "work" },
    { id: "2degrees", name: "2degrees", ic: "📱", url: "https://www.2degrees.nz", grp: "work" },
    { id: "whatsapp", name: "WhatsApp", ic: "💬", url: "https://wa.me/", grp: "work" },
    { id: "facebook", name: "Facebook-Gruppen", nameEn: "Facebook groups", ic: "👥", url: "https://www.facebook.com/groups/", grp: "work" }
  ];
  function nzHidden() { return R.getSettings().nzHidden || {}; }
  function gmapsUrl(e) {
    if (e.geo && e.geo.length === 2) return "https://www.google.com/maps/search/?api=1&query=" + e.geo[0] + "," + e.geo[1];
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent((e.note ? e.note + ", " : "") + (e.place || "") + ", New Zealand");
  }

  /* ---------- YourTripNZ: Wetter (Open-Meteo) & Campingplätze (OpenStreetMap/Overpass) — nur mit Internet, letzter Stand bleibt offline ---------- */
  var NZC_KEY = "tc-nz-cache";
  function nzCache() { try { return JSON.parse(localStorage.getItem(NZC_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function nzCacheSet(k, v) { var c = nzCache(); c[k] = v; try { localStorage.setItem(NZC_KEY, JSON.stringify(c)); } catch (e) {} }
  var WX = { 0: ["☀️", "Klar", "Clear"], 1: ["🌤️", "Überwiegend klar", "Mostly clear"], 2: ["⛅", "Teils bewölkt", "Partly cloudy"], 3: ["☁️", "Bewölkt", "Overcast"],
    45: ["🌫️", "Nebel", "Fog"], 48: ["🌫️", "Nebel mit Reif", "Freezing fog"], 51: ["🌦️", "Leichter Niesel", "Light drizzle"], 53: ["🌦️", "Niesel", "Drizzle"], 55: ["🌧️", "Starker Niesel", "Heavy drizzle"],
    56: ["🌧️", "Eisniesel", "Freezing drizzle"], 57: ["🌧️", "Eisniesel", "Freezing drizzle"], 61: ["🌦️", "Leichter Regen", "Light rain"], 63: ["🌧️", "Regen", "Rain"], 65: ["🌧️", "Starkregen", "Heavy rain"],
    66: ["🌧️", "Eisregen", "Freezing rain"], 67: ["🌧️", "Eisregen", "Freezing rain"], 71: ["🌨️", "Leichter Schnee", "Light snow"], 73: ["🌨️", "Schnee", "Snow"], 75: ["❄️", "Starker Schnee", "Heavy snow"], 77: ["🌨️", "Schneegriesel", "Snow grains"],
    80: ["🌦️", "Schauer", "Showers"], 81: ["🌧️", "Kräftige Schauer", "Heavy showers"], 82: ["⛈️", "Heftige Schauer", "Violent showers"], 85: ["🌨️", "Schneeschauer", "Snow showers"], 86: ["🌨️", "Schneeschauer", "Snow showers"],
    95: ["⛈️", "Gewitter", "Thunderstorm"], 96: ["⛈️", "Gewitter mit Hagel", "Thunderstorm, hail"], 99: ["⛈️", "Gewitter mit Hagel", "Thunderstorm, hail"] };
  function wxOf(code) { return WX[code] || ["🌡️", "Wetter", "Weather"]; }
  function nzKm(a, b) {
    var r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 12742 * Math.asin(Math.sqrt(h));
  }
  // Ort für Wetter/Camps: GPS (wenn erlaubt) → sonst letzter Eintrag mit Koordinaten oder bekanntem Ort
  function nzLastSpot(s) {
    var M = window.TripCashMap;
    for (var i = 0; i < s.expenses.length; i++) {
      var e = s.expenses[i];
      if (e.geo && e.geo.length === 2) return { lat: e.geo[0], lng: e.geo[1], label: e.place || e.note || (isEn() ? "last entry" : "letzter Eintrag") };
      if (e.place && M && M.findPlace) { var f = null; try { f = M.findPlace(e.place); } catch (x) {} if (f) return { lat: f.lat, lng: f.lng, label: e.place }; }
    }
    return null;
  }
  function nzSpot(s, useGps) {
    return (window.TripCashMap && window.TripCashMap.loadPlaces ? window.TripCashMap.loadPlaces().catch(function () {}) : Promise.resolve()).then(function () {
      if (!useGps || !navigator.geolocation) return nzLastSpot(s);
      return new Promise(function (res) {
        navigator.geolocation.getCurrentPosition(function (p) { res({ lat: +p.coords.latitude.toFixed(4), lng: +p.coords.longitude.toFixed(4), label: isEn() ? "your location" : "dein Standort" }); },
          function () { res(nzLastSpot(s)); }, { timeout: 10000, maximumAge: 300000 });
      });
    });
  }
  // Mehrere Adressen nacheinander probieren (Zeitlimit je Versuch); Fehler mit Grund sammeln
  function fetchJsonAny(urls, ms) {
    var errs = [];
    function one(i) {
      if (i >= urls.length) { var e = new Error("net"); e.detail = errs.join(" · "); throw e; }
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, ms || 30000) : null;
      var host = urls[i].replace(/^https:\/\/([^/]+).*/, "$1");
      return fetch(urls[i], ctl ? { signal: ctl.signal } : {}).then(function (r) {
        if (timer) clearTimeout(timer);
        return r.text().then(function (t) {
          var j = null; try { j = JSON.parse(t); } catch (x) {}
          if (!r.ok || !j) throw new Error(host + ": HTTP " + r.status + (j && j.reason ? " " + j.reason : (!r.ok ? "" : " (keine Daten)")));
          return j;
        });
      }).catch(function (err) {
        if (timer) clearTimeout(timer);
        var m = err && err.name === "AbortError" ? host + ": Zeitüberschreitung" : (err && /HTTP/.test(err.message) ? err.message : host + ": " + ((err && err.message) || "Fehler"));
        errs.push(m);
        return one(i + 1);
      });
    }
    return Promise.resolve().then(function () { return one(0); });
  }
  function spotOk(sp) { return sp && isFinite(sp.lat) && isFinite(sp.lng) && Math.abs(sp.lat) <= 90 && Math.abs(sp.lng) <= 180; }
  function nzFail(k, err) {
    ui.nzBusy = null;
    ui.nzErr = { k: k, m: err && err.message === "nospot" ? "nospot" : (navigator.onLine === false ? "offline" : "server"), d: (err && (err.detail || (err.message !== "nospot" && err.message))) || "" };
    render();
  }
  function nzErrHtml(k, okTxtDe, okTxtEn) {
    var en = isEn(), e = ui.nzErr && ui.nzErr.k === k ? ui.nzErr : null;
    if (!e) return "";
    var t = e.m === "nospot" ? (en ? "No location yet — allow GPS or add an entry with a place." : "Noch kein Ort — GPS erlauben oder einen Eintrag mit Ort anlegen.")
      : e.m === "offline" ? (en ? "No internet right now. " + okTxtEn : "Gerade kein Internet. " + okTxtDe)
      : (en ? "The service didn't answer — try again in a moment. " : "Der Dienst hat nicht geantwortet — gleich nochmal versuchen. ") + (en ? okTxtEn : okTxtDe);
    return '<p class="hint nz-err">' + esc(t) + (e.d ? '<small class="nz-errd">' + esc(e.d) + "</small>" : "") + "</p>";
  }
  function nzWeatherLoad(s, useGps) {
    ui.nzBusy = "wx"; render();
    nzSpot(s, useGps).then(function (sp) {
      if (!spotOk(sp)) throw new Error("nospot");
      var ll = "latitude=" + (+sp.lat).toFixed(3) + "&longitude=" + (+sp.lng).toFixed(3);
      var full = "https://api.open-meteo.com/v1/forecast?" + ll + "&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,uv_index_max,sunrise,sunset&timezone=auto&forecast_days=7";
      var lite = "https://api.open-meteo.com/v1/forecast?" + ll + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Pacific%2FAuckland&forecast_days=7";
      return fetchJsonAny([full, lite], 25000).then(function (j) {
        if (!j.daily || !j.daily.time) { var e = new Error("net"); e.detail = "open-meteo: keine Tagesdaten"; throw e; }
        nzCacheSet("wx", { at: Date.now(), spot: sp, cur: j.current || null, daily: j.daily });
      });
    }).then(function () { ui.nzBusy = null; ui.nzErr = null; render(); }, function (err) { nzFail("wx", err); });
  }
  function nzCampsLoad(s, useGps) {
    ui.nzBusy = "camp"; render();
    nzSpot(s, useGps).then(function (sp) {
      if (!spotOk(sp)) throw new Error("nospot");
      // Campingplätze, Hütten + Gratis-Stellplätze (in NZ oft als Parkplatz mit motorhome=yes oder camping=yes eingetragen)
      var ar = "(around:100000," + sp.lat + "," + sp.lng + ")";
      var q = '[out:json][timeout:60];(nwr["tourism"~"^(camp_site|caravan_site|alpine_hut|wilderness_hut)$"]' + ar + ';nwr["amenity"="parking"]["motorhome"~"^(yes|designated)$"]' + ar +
        ';nwr["camping"~"^(yes|designated|permissive)$"]' + ar + ';nwr["amenity"="parking"]["caravans"~"^(yes|designated)$"]' + ar + ";);out center tags 900;";
      var qs = "?data=" + encodeURIComponent(q);
      return fetchJsonAny(["https://overpass-api.de/api/interpreter" + qs, "https://overpass.private.coffee/api/interpreter" + qs, "https://overpass.kumi.systems/api/interpreter" + qs], 45000).then(function (j) {
          var list = (j.elements || []).map(function (el) {
            var t = el.tags || {}, lat = el.lat != null ? el.lat : el.center && el.center.lat, lng = el.lon != null ? el.lon : el.center && el.center.lon;
            if (lat == null) return null;
            var op = (t.operator || "") + " " + (t["operator:short"] || "");
            var type = t.tourism && /^(camp_site|caravan_site|alpine_hut|wilderness_hut)$/.test(t.tourism) ? t.tourism : "freedom";
            return { name: t.name || "", type: type, doc: /department of conservation|\bdoc\b/i.test(op), fee: t.fee || "", charge: t.charge || "",
              free: t.fee === "no" || (type === "freedom" && t.fee !== "yes"), sc: t.self_contained || t["motorhome:self_contained"] || "", toilets: t.toilets || "", water: t.drinking_water || "", showers: t.shower || "", dogs: t.dog || "", sites: t.capacity || "",
              lat: +(+lat).toFixed(5), lng: +(+lng).toFixed(5), km: Math.round(nzKm([sp.lat, sp.lng], [lat, lng]) * 10) / 10, web: t.website || t["contact:website"] || "" };
          }).filter(Boolean).sort(function (a, b) { return a.km - b.km; });
          // gleiche Stelle doppelt (Platz + Parkplatz) → einmal
          var seenP = {}; list = list.filter(function (x) { var k = x.lat.toFixed(3) + "," + x.lng.toFixed(3) + (x.name ? "|" + x.name.toLowerCase() : ""); if (seenP[k]) return false; seenP[k] = 1; return true; }).slice(0, 300);
          nzCacheSet("camp", { at: Date.now(), spot: sp, list: list });
        });
    }).then(function () { ui.nzBusy = null; ui.nzErr = null; render(); }, function (err) { nzFail("camp", err); });
  }
  function agoTxt(ts) {
    var en = isEn(), m = Math.round((Date.now() - ts) / 60000);
    if (m < 2) return en ? "just now" : "gerade eben";
    if (m < 60) return en ? m + " min ago" : "vor " + m + " Min.";
    var h = Math.round(m / 60); if (h < 36) return en ? h + " h ago" : "vor " + h + " Std.";
    var d = Math.round(h / 24); return en ? d + " days ago" : "vor " + d + " Tagen";
  }
  function nzWeatherHtml() {
    var en = isEn(), c = nzCache().wx, busy = ui.nzBusy === "wx", err = ui.nzErr && ui.nzErr.k === "wx" ? ui.nzErr.m : null;
    var head = '<div class="sec-head"><h2 class="sec-title">' + (en ? "Weather" : "Wetter") + "</h2>" + (c ? '<button class="sec-link" data-a="nz-wx" data-v="gps">' + (busy ? "…" : (en ? "Update" : "Aktualisieren")) + "</button>" : "") + "</div>";
    var body = "";
    if (c && c.daily && c.daily.time) {
      var d = c.daily, cur = c.cur;
      if (cur) { var w0 = wxOf(cur.weather_code); body += '<div class="wx-now"><span class="wx-big">' + w0[0] + '</span><div><b>' + Math.round(cur.temperature_2m) + '°</b><span>' + esc(en ? w0[2] : w0[1]) + " · " + Math.round(cur.wind_speed_10m) + ' km/h</span></div><small translate="no">📍 ' + esc(c.spot.label) + "</small></div>"; }
      body += '<div class="wx-days">' + d.time.map(function (t, i) {
        var w = wxOf(d.weather_code[i]), rain = d.precipitation_sum[i], pp = d.precipitation_probability_max ? d.precipitation_probability_max[i] : null;
        var wd = new Date(t + "T12:00:00").toLocaleDateString(en ? "en-NZ" : "de-DE", { weekday: "short" });
        return '<div class="wx-day' + (rain >= 10 ? " wet" : "") + '"><span>' + (i === 0 ? (en ? "Today" : "Heute") : esc(wd)) + '</span><span class="wx-ic">' + w[0] + '</span><b>' + Math.round(d.temperature_2m_max[i]) + '°</b><small>' + Math.round(d.temperature_2m_min[i]) + '°</small><em>' + (rain >= 0.5 ? (Math.round(rain * 10) / 10) + " mm" : (pp != null ? pp + " %" : "–")) + "</em></div>";
      }).join("") + "</div>";
      var tips = [], uv = d.uv_index_max && d.uv_index_max[0], wind = d.wind_speed_10m_max && d.wind_speed_10m_max[0];
      if (uv >= 8) tips.push(en ? "UV " + Math.round(uv) + " today — sunscreen, NZ sun burns fast." : "UV " + Math.round(uv) + " heute — Sonnencreme, die NZ-Sonne brennt schnell.");
      if (wind >= 50) tips.push(en ? "Strong wind (" + Math.round(wind) + " km/h) — careful with a high van like the Estima." : "Starker Wind (" + Math.round(wind) + " km/h) — Vorsicht mit hohem Van wie dem Estima.");
      var wetDays = d.precipitation_sum.filter(function (x) { return x >= 10; }).length;
      if (wetDays >= 3) tips.push(en ? wetDays + " rainy days ahead — good time for work or a hut." : wetDays + " Regentage vor dir — gute Zeit für Arbeit oder eine Hütte.");
      if (d.sunset && d.sunset[0]) tips.push((en ? "Sunset today " : "Sonnenuntergang heute ") + d.sunset[0].slice(11, 16));
      if (tips.length) body += '<div class="wx-tips">' + tips.map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("") + "</div>";
      body += '<p class="hint wx-meta">' + (en ? "As of " : "Stand ") + agoTxt(c.at) + ' · Open-Meteo · <button class="linkbtn" data-a="nz-wx" data-v="last">' + (en ? "use last entry instead" : "lieber letzten Eintrag nehmen") + "</button></p>";
      body += '<p class="hint">' + (en ? "A forecast, not a guarantee — before hikes, passes or with storms check the official warnings at MetService."
        : "Eine Vorhersage, keine Garantie — vor Wanderungen, Pässen oder bei Unwetter die offiziellen Warnungen bei MetService checken.") + ' <a href="https://www.metservice.com/warnings/home" target="_blank" rel="noopener">MetService ↗</a></p>';
    } else {
      body += '<div class="nz-empty"><p>' + (en ? "7-day forecast for where you are — needs internet once, then stays readable offline." : "7-Tage-Vorhersage für deinen Ort — braucht einmal Internet, bleibt danach offline lesbar.") + '</p><button class="btn sm" data-a="nz-wx" data-v="gps">' + (busy ? "…" : "🌦️ " + (en ? "Load weather" : "Wetter laden")) + "</button></div>";
    }
    if (err) body += nzErrHtml("wx", c ? "Die zuletzt geladene Vorhersage bleibt." : "", c ? "The last saved forecast stays." : "");
    return '<div class="sec">' + head + body + "</div>";
  }
  var NZ_CTYPE = { camp_site: ["🏕️", "Campingplatz", "Campsite"], caravan_site: ["🚐", "Stellplatz", "Campervan site"], alpine_hut: ["🛖", "Hütte", "Hut"], wilderness_hut: ["🛖", "Hütte", "Hut"], freedom: ["🅿️", "Freedom-Stellplatz", "Freedom camping spot"] };
  function nzCampFiltered(c, f) { return c.list.filter(function (x) { return f === "all" || (f === "doc" && x.doc) || (f === "free" && x.free) || (f === "hut" && /hut/.test(x.type)); }); }
  function mountCampMap() {
    var el = document.getElementById("nz-camp-map"), c = nzCache().camp;
    if (!el || !c || !c.list || !window.TripCashMap || !window.TripCashMap.mountPoints) return;
    var en = isEn(), list = nzCampFiltered(c, ui.nzCampF || "all");
    var key = (ui.nzCampF || "all") + "|" + c.at;
    if (el.getAttribute("data-k") === key && el.querySelector(".leaflet-container, .leaflet-pane")) return;
    el.setAttribute("data-k", key);
    window.TripCashMap.mountPoints("camps", el, { center: { lat: c.spot.lat, lng: c.spot.lng, label: c.spot.label },
      points: list.map(function (x) {
        var ty = NZ_CTYPE[x.type] || NZ_CTYPE.camp_site;
        var bits = [en ? ty[2] : ty[1]];
        if (x.doc) bits.push("DOC");
        if (x.free) bits.push(en ? "free" : "gratis"); else if (x.charge) bits.push(x.charge); else if (x.fee === "yes") bits.push(en ? "paid" : "kostet");
        if (x.sc === "yes") bits.push(en ? "self-contained only" : "nur self-contained");
        return { lat: x.lat, lng: x.lng, emoji: ty[0], cls: x.free ? "free" : x.doc ? "doc" : "",
          html: '<b translate="no">' + esc(x.name || (en ? ty[2] : ty[1])) + "</b><br>" + esc(bits.join(" · ")) + "<br>" + String(x.km).replace(".", en ? "." : ",") + ' km · <a href="https://www.google.com/maps/search/?api=1&query=' + x.lat + "," + x.lng + '" target="_blank" rel="noopener">Google Maps ↗</a>' };
      }) }).catch(function () {});
  }
  function nzCampsHtml() {
    var en = isEn(), c = nzCache().camp, busy = ui.nzBusy === "camp", err = ui.nzErr && ui.nzErr.k === "camp" ? ui.nzErr.m : null, f = ui.nzCampF || "all";
    var head = '<div class="sec-head"><h2 class="sec-title">' + (en ? "Campsites & huts nearby" : "Campingplätze & Hütten in der Nähe") + "</h2>" + (c ? '<button class="sec-link" data-a="nz-camp" data-v="gps">' + (busy ? "…" : (en ? "Update" : "Aktualisieren")) + "</button>" : "") + "</div>";
    var body = "";
    if (c && c.list) {
      var TYPE = NZ_CTYPE;
      var chips = [["all", en ? "All" : "Alle"], ["doc", "DOC"], ["free", en ? "Free" : "Gratis"], ["hut", en ? "Huts" : "Hütten"]];
      body += '<div class="chips nz-chips">' + chips.map(function (x) { return '<button class="chip' + (f === x[0] ? " on" : "") + '" data-a="nz-campf" data-v="' + x[0] + '">' + esc(x[1]) + "</button>"; }).join("") + "</div>";
      var list = nzCampFiltered(c, f);
      body += '<div id="nz-camp-map" class="nz-map"></div><p class="hint" style="margin:4px 2px 10px">' + (en ? "🟢 free · 🔵 DOC · tap a spot for details" : "🟢 gratis · 🔵 DOC · Punkt antippen für Details") + "</p>";
      var lim = ui.nzCampAll ? list.length : 12;
      body += list.length ? '<div class="group">' + list.slice(0, lim).map(function (x) {
        var ty = TYPE[x.type] || TYPE.camp_site, bits = [];
        if (x.doc) bits.push("DOC");
        bits.push(x.free ? (en ? "free" : "gratis") : x.charge ? esc(x.charge) : x.fee === "yes" ? (en ? "paid" : "kostet") : "");
        if (x.sc === "yes") bits.push(en ? "self-contained only" : "nur self-contained");
        if (x.toilets === "yes") bits.push("🚻"); if (x.water === "yes") bits.push("💧"); if (x.showers === "yes" || x.showers === "hot") bits.push("🚿"); if (x.dogs === "no") bits.push(en ? "no dogs" : "keine Hunde");
        return '<a class="item" href="https://www.google.com/maps/search/?api=1&query=' + x.lat + "," + x.lng + '" target="_blank" rel="noopener"><span class="ic">' + ty[0] + '</span><span class="grow" translate="no">' + esc(x.name || (en ? ty[2] : ty[1])) +
          "<small>" + (x.name ? esc(en ? ty[2] : ty[1]) : (en ? "no name" : "ohne Namen")) + bits.filter(Boolean).map(function (b) { return " · " + b; }).join("") + '</small></span><span class="nz-go">' + String(x.km).replace(".", en ? "." : ",") + " km ↗</span></a>";
      }).join("") + "</div>" : '<p class="hint">' + (en ? "Nothing in this filter within 100 km." : "Nichts mit diesem Filter im Umkreis von 100 km.") + "</p>";
      if (list.length > lim) body += '<button class="btn ghost sm" data-a="nz-campall" style="margin-top:8px">' + (en ? "Show all " + list.length : "Alle " + list.length + " zeigen") + "</button>";
      body += '<p class="hint wx-meta">' + (en ? "Around " : "Rund um ") + '<span translate="no">' + esc(c.spot.label) + "</span> · " + agoTxt(c.at) + ' · OpenStreetMap · <button class="linkbtn" data-a="nz-camp" data-v="last">' + (en ? "use last entry instead" : "lieber letzten Eintrag nehmen") + "</button></p>";
      body += '<p class="hint">' + (en ? "The spots come from OpenStreetMap — not every free spot is in there. CamperMate or WikiCamps often know more. Check rules and fees there before you go."
        : "Die Plätze kommen aus OpenStreetMap — da ist nicht jeder Gratis-Platz drin. CamperMate oder WikiCamps kennen oft mehr. Regeln und Preise vor der Fahrt dort checken.") +
        ' <a href="https://campermate.com" target="_blank" rel="noopener">CamperMate ↗</a> · <a href="https://wikicamps.co.nz" target="_blank" rel="noopener">WikiCamps ↗</a></p>';
    } else {
      body += '<div class="nz-empty"><p>' + (en ? "DOC campsites, freedom camping spots and huts within 100 km — loaded once, then saved offline for the road." : "DOC-Campingplätze, Stellplätze und Hütten im Umkreis von 100 km — einmal laden, dann offline dabei.") + '</p><button class="btn sm" data-a="nz-camp" data-v="gps">' + (busy ? "…" : "🏕️ " + (en ? "Find campsites" : "Plätze suchen")) + "</button></div>";
    }
    if (err) body += nzErrHtml("camp", c ? "Die gespeicherte Liste bleibt." : "", c ? "The saved list stays." : "");
    return '<div class="sec">' + head + body + "</div>";
  }
  function shareCard() {
    var en = isEn();
    return '<button class="notice pay-card share-card" data-a="share-trip" translate="no"><span class="inst-ic">🖼️</span><div class="grow"><b>' + (en ? "Trip poster & PDF" : "Reise-Poster & PDF") + '</b><span class="hint">' +
      (en ? "Your trip as a picture with map and highlights — or as a PDF report. To share with family & friends." : "Deine Reise als Bild mit Karte und Highlights — oder als PDF-Bericht. Zum Teilen mit Familie & Freunden.") + "</span></div>" + icon("chev", 18) + "</button>";
  }
  function renderNZ(s) {
    var en = isEn(), hid = nzHidden(), edit = !!ui.nzEdit;
    var groups = [["camp", en ? "Camping & hikes" : "Camping & Wandern"], ["road", en ? "On the road" : "Unterwegs"], ["money", en ? "Money & groceries" : "Geld & Einkaufen"], ["work", en ? "Work & phone" : "Arbeit & Handy"]];
    var html = '<div class="nz-hero"><div><b>Kia ora' + (s.sync.person ? ", " + esc(s.sync.person) : "") + '!</b><span>' + (en ? "New Zealand extras that work with your own data." : "Neuseeland-Extras, die mit deinen eigenen Daten arbeiten.") + '</span><button class="nz-howto" data-a="nz-guide">' + (en ? "How it works →" : "So funktioniert's →") + '</button></div><span class="nz-fern">🌿</span></div>';
    var appsHtml = "";
    groups.forEach(function (gr) {
      var apps = NZ_APPS.filter(function (a) { return a.grp === gr[0] && (edit || !hid[a.id]); });
      if (!apps.length) return;
      appsHtml += '<div class="nz-grp">' + esc(gr[1]) + "</div>" + '<div class="nz-apps">' + apps.map(function (a) {
        var nm = en && a.nameEn ? a.nameEn : a.name;
        return edit
          ? '<button class="nz-app' + (hid[a.id] ? " off" : "") + '" data-a="nz-toggle" data-v="' + a.id + '"><span class="nz-ic">' + a.ic + "</span><span>" + esc(nm) + '</span><i>' + (hid[a.id] ? "＋" : "✓") + "</i></button>"
          : '<a class="nz-app" href="' + esc(a.url) + '" target="_blank" rel="noopener"><span class="nz-ic">' + a.ic + "</span><span>" + esc(nm) + "</span></a>";
      }).join("") + "</div>";
    });
    // Letzte Orte in Google Maps öffnen
    var seen = {}, recent = [];
    s.expenses.forEach(function (e) {
      if (recent.length >= 6 || !(e.place || e.geo)) return;
      var key = e.place || (e.geo || []).join(",");
      if (seen[key]) return; seen[key] = true; recent.push(e);
    });
    html += (payCard(s) || '<button class="notice pay-card" data-a="pay-open"><span class="inst-ic">💼</span><div class="grow"><b>' + (en ? "Work & pay" : "Arbeit & Lohn") + '</b><span class="hint">' + (en ? "Log your pay — see earnings per job and your tax refund estimate." : "Lohn eintragen — Verdienst pro Job und Steuer-Rückerstattung im Blick.") + "</span></div></button>") + shareCard() + nzWeatherHtml() + nzCampsHtml();
    if (recent.length) html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">' + (en ? "Your recent places" : "Deine letzten Orte") + '</h2></div><div class="group">' + recent.map(function (e) {
      return '<a class="item" href="' + esc(gmapsUrl(e)) + '" target="_blank" rel="noopener"><span class="ic">' + icon("pin", 18) + '</span><span class="grow" translate="no">' + esc(e.place || e.note || "") + "<small>" + esc(dDE(e.date, true)) + (e.note && e.place ? " · " + esc(e.note) : "") + '</small></span><span class="nz-go">Google Maps ↗</span></a>';
    }).join("") + "</div></div>";
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">' + (en ? "Coming next" : "Kommt als Nächstes") + '</h2></div><div class="group">' +
      [["💡", en ? "Wish #3 from your survey" : "Wunsch #3 aus deiner Umfrage", "v78"]].map(function (x) {
        return '<div class="item"><span class="ic">' + x[0] + '</span><span class="grow">' + esc(x[1]) + '</span><span class="nz-soon">' + x[2] + "</span></div>";
      }).join("") + "</div></div>";
    // Schnellstart (optional, eingeklappt) — die Apps hat er meist schon auf dem Startbildschirm
    var open = !!ui.nzApps;
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">' + (en ? "Quick launch" : "Schnellstart") + '</h2><button class="sec-link" data-a="nz-apps">' + (open ? (en ? "Hide" : "Einklappen") : (en ? "Show" : "Zeigen")) + "</button></div>" +
      (open ? appsHtml + '<button class="btn ghost sm" data-a="nz-edit" style="margin:10px 0 0">' + icon("pen", 16) + " " + (edit ? (en ? "Done" : "Fertig") : (en ? "Choose apps" : "Apps auswählen")) + "</button>"
        : '<p class="hint" style="margin:0 2px">' + (en ? "Optional: open your NZ apps from here. Handy only if they're not on your home screen anyway." : "Optional: deine NZ-Apps von hier öffnen. Nur praktisch, wenn sie nicht eh auf dem Startbildschirm liegen.") + "</p>") + "</div>";
    html += '<p class="hint" style="text-align:center">' + (en ? "YourTripNZ can be switched off any time under More → Extras — TripCash stays as it is." : "YourTripNZ lässt sich jederzeit unter Mehr → Extras ausschalten — TripCash bleibt, wie es ist.") + "</p>";
    return html;
  }

  function tabbar() {
    function t(id, label, ic) {
      return '<button class="tab' + (ui.tab === id ? " on" : "") + '" data-a="tab" data-tab="' + id + '">' + icon(ic, 22) + "<span>" + label + "</span></button>";
    }
    var nz = nzOn();
    return '<nav class="tabbar' + (nz ? " six" : "") + '">' + t("overview", "Übersicht", "grid") + t("list", "Liste", "list") +
      '<button class="fab" data-a="add" aria-label="Ausgabe eintragen">' + icon("plus", 30, "var(--signal-ink)") + "</button>" +
      t("stats", "Statistik", "chart") + (nz ? '<button class="tab nz-tab' + (ui.tab === "nz" ? " on" : "") + '" data-a="tab" data-tab="nz"><span class="nz-tab-ic">🥝</span><span>NZ</span></button>' : "") + t("more", "Mehr", "more") + "</nav>";
  }

  /* ---------------- Render ---------------- */

  var lastPageKey = "", lastSheetKey = null, scrollMem = {}, pendingSheetScroll = null;
  // Eintrag aus einem Fenster heraus bearbeitet (z. B. Tag in der Statistik) → nach dem Schließen zurück in dieses Fenster
  function leaveAdd() {
    qa = null;
    if (ui.sheetBack) { ui.sheet = ui.sheetBack.sheet; pendingSheetScroll = ui.sheetBack.scroll; ui.sheetBack = null; }
    else ui.sheet = null;
  }
  function render() {
    var s = R.getState();
    var html;
    if (window.TripCashMap) window.TripCashMap.destroy();
    if (locked) { appEl.innerHTML = renderLock(); return; }
    if (!R.isOnboarded()) {
      html = renderOnboarding(s);
    } else if (ui.reportView) {
      html = renderReport(s);
    } else if (ui.widget && R.activeTripCode()) {
      html = renderWidget(s);
    } else if (ui.view === "home" || !R.activeTripCode()) {
      ui.view = "home";
      html = renderHome(s);
    } else {
      html = renderTrip(s);
    }
    html += renderSheet(s);
    if (ui.mapView && !locked) html += renderMapView(s);
    if (ui.photoView) html += renderViewer();
    if (ui.toast) html += '<div class="toast" role="status"><span class="grow">' + esc(ui.toast.text) + "</span>" +
      (ui.toast.undo ? '<button data-a="undo">Rückgängig</button>' : "") + "</div>";
    // Scroll-Position merken: nach Bearbeiten/Schließen bleibt die Liste an derselben Stelle
    var pageKey = ui.view + "|" + (ui.view === "home" ? "" : ui.tab + "|" + (R.activeTripCode() || "") + "|" + (ui.catFilter || "")) + "|" + (ui.reportView ? "r" : "");
    var oldMain = document.getElementById("main"), oldSheet = appEl.querySelector(".sheet-body");
    // Jede Ansicht (Übersicht, Liste, Statistik, Mehr, Startseite) merkt sich ihre eigene Position
    if (oldMain && lastPageKey) scrollMem[lastPageKey] = oldMain.scrollTop;
    var keepSheet = oldSheet && lastSheetKey === ui.sheet ? oldSheet.scrollTop : null;
    lastPageKey = pageKey; lastSheetKey = ui.sheet;
    appEl.innerHTML = html;
    var newMain = document.getElementById("main");
    if (newMain && scrollMem[pageKey]) newMain.scrollTop = scrollMem[pageKey];
    var newSheet = appEl.querySelector(".sheet-body");
    if (newSheet && pendingSheetScroll != null) { newSheet.scrollTop = pendingSheetScroll; pendingSheetScroll = null; }
    else if (newSheet && keepSheet) newSheet.scrollTop = keepSheet;
    // Lange Diagramme beim neuesten Tag anzeigen
    Array.prototype.forEach.call(appEl.querySelectorAll(".chart-scroll[data-end]"), function (el) { el.scrollLeft = el.scrollWidth; });
    afterRender();
    syncBackGuard();
  }

  /* ----- Zurück-Taste (Android): erst Fenster/Karte/Tab schließen, statt die App zu beenden ----- */
  // Ist etwas „offen“, liegt ein zusätzlicher Verlaufs-Eintrag bereit. Die Zurück-Taste entfernt ihn
  // (popstate) — wir schließen dann die oberste Ebene. Erst auf der Übersicht beendet Zurück die App.
  var backGuard = false;
  function backDepth() {
    if (locked || !R.isOnboarded()) return 0;
    if (window.TripCashBack && window.TripCashBack.open && window.TripCashBack.open()) return 1;
    if (ui.photoView || ui.mapView || ui.sheet || ui.reportView || ui.widget) return 1;
    if (ui.view === "trip" && R.activeTripCode() && ui.tab !== "overview") return 1;
    return 0;
  }
  // Der Extra-Eintrag bleibt liegen, auch wenn man per X schließt (kein history.back(): das wäre
  // asynchron und könnte sich mit dem nächsten Öffnen überschneiden). Drückt man dann auf der
  // Übersicht Zurück, kommt einmal „Nochmal Zurück zum Beenden“.
  function syncBackGuard() {
    if (backDepth() > 0 && !backGuard) { try { history.pushState({ tcBack: 1 }, ""); backGuard = true; } catch (e) {} }
  }
  function goBack() {
    if (window.TripCashBack && window.TripCashBack.open && window.TripCashBack.open()) { window.TripCashBack.close(); return; }
    if (ui.photoView) { ui.photoView = null; }
    else if (ui.mapView) {
      if (ui.mapView === "pickplace") { ui.mapView = "view"; mapPickTmp = null; ui.sheet = "places"; }
      else ui.mapView = null;
    }
    else if (ui.sheet) { closeSheet(); return; }
    else if (ui.reportView) { ui.reportView = false; }
    else if (ui.widget) { ui.widget = false; ui.view = "trip"; ui.tab = "overview"; }
    else if (ui.view === "trip" && ui.tab !== "overview") { ui.tab = "overview"; }
    render();
  }
  window.addEventListener("popstate", function () {
    if (!backGuard) return;
    backGuard = false;
    if (backDepth() === 0) { showToast(isEn() ? "Press back again to close TripCash" : "Nochmal Zurück zum Beenden"); render(); return; }
    goBack();
  });

  function afterRender() {
    mountMaps();
    if (ui.tab === "nz" && !ui.sheet) mountCampMap();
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
        '<div class="trip-top"><span class="trip-name" translate="no">' + esc(t.name) + '</span><span class="trip-total">' + money(t.total, t.base) + "</span></div>" +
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
    var cmp = trips.filter(function (t) { return t.avgPerDay > 0; });
    if (cmp.length >= 2) {
      var mx = Math.max.apply(null, cmp.map(function (t) { return t.avgPerDay; }));
      body += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Reisen im Vergleich</h2><span class="hint">Ø pro Tag</span></div><div class="card">' +
        cmp.sort(function (a, b) { return b.avgPerDay - a.avgPerDay; }).map(function (t) {
          return '<div class="cmp-row"><div class="cmp-top"><span>' + esc(t.name) + "</span><b>" + money(t.avgPerDay, t.base) + '</b></div><div class="cmp-bar"><i style="width:' + Math.max(2, t.avgPerDay / mx * 100) + '%"></i></div></div>';
        }).join("") +
        (cmp.some(function (t) { return t.base !== cmp[0].base; }) ? '<p class="hint" style="margin-top:6px">Achtung: Die Reisen haben unterschiedliche Hauswährungen.</p>' : "") +
        "</div></div>";
    }
    body += '<div class="btn-row" style="margin-bottom:12px">' +
      '<button class="btn" data-a="new-trip">' + icon("plus", 20) + " Neue Reise</button></div>" +
      '<label class="btn ghost" style="margin-bottom:22px">' + icon("table", 20) + " Reise aus Excel übernehmen" + excelInput("new") + "</label>";
    body += '<div class="group">' +
      '<button class="item" data-a="converter"><span class="ic">' + icon("swap", 18) + '</span><span class="grow">Währungsrechner<small>' + esc(R.rateStatusText()) + "</small></span>" + icon("chev", 18) + "</button>" +
      '<button class="item" data-a="profile"><span class="ic">' + icon("user", 18) + '</span><span class="grow">Profil, Darstellung &amp; Sicherung<small>' + esc(backupAgeText()) + "</small></span>" + icon("chev", 18) + "</button>" +
      "</div>";

    return '<header class="board"><div class="board-top"><div class="grow">' +
      '<div class="board-title" translate="no">' + brand() + '</div><div class="board-sub">' + (name ? "Hi " + esc(name) + " — " : "") + "deine Reisekosten, offline</div></div>" +
      '<button class="board-btn" data-a="profile" aria-label="Profil">' + icon("user", 20) + "</button></div></header>" +
      '<main class="main" id="main">' + body + "</main>";
  }

  /* ---------------- Reise ---------------- */

  function renderTrip(s) {
    var content;
    if (ui.tab === "list") content = renderList(s);
    else if (ui.tab === "stats") content = window.TripCashStats ? window.TripCashStats.render(s, ui) : "";
    else if (ui.tab === "more") content = renderMore(s);
    else if (ui.tab === "nz" && nzOn()) content = renderNZ(s);
    else content = renderOverview(s);
    // Übersicht: große Tafel scrollt mit dem Inhalt (mehr Platz auf kleinen Handys)
    if (ui.tab === "overview") return '<main class="main main-board" id="main">' + renderBoard(s) + '<div class="main-in">' + content + "</div></main>" + tabbar();
    return renderBoardSmall(s) + '<main class="main" id="main">' + content + "</main>" + tabbar();
  }

  function boardTop(s, sub) {
    return '<div class="board-top"><button class="board-btn" data-a="home" aria-label="Alle Reisen">' + icon("back", 22) + "</button>" +
      '<div class="grow"><div class="board-title" translate="no">' + esc(s.trip.name || "Meine Reise") + '</div><div class="board-sub">' + sub + "</div></div>" + bellBtn(s) + "</div>";
  }

  function renderBoardSmall(s) {
    var names = { list: "Alle Einträge", stats: "Statistik", more: "Reise & Einstellungen", nz: "YourTripNZ" };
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
        (over ? '<b style="color:#FF8A8A">' + money(-left) + " drüber</b>" : "<b>" + (isEn() ? money(left) + " left" : "noch " + money(left)) + "</b>") + "</div>" +
        (perDay != null ? '<div class="runway-text"><span>Pro Tag bis ' + dDE(s.trip.endDate) + "</span><b>" + money(perDay) + "</b></div>" : "") +
        "</div>";
    } else if (d.totalBase > 0) {
      runway = '<button class="runway-set" data-a="edit-trip">+ Budget festlegen</button>';
    }

    var dayStat = td ? { l: "Reisetag", v: (td.current > 0 ? Math.min(td.current, td.total) : 0) + " / " + td.total } : { l: d.dayCount === 1 ? "Tag" : "Tage", v: String(d.dayCount) };
    return '<header class="board">' + boardTop(s, esc(sub)) +
      '<div class="board-hero"><div class="board-label">Ausgegeben</div>' +
      '<div class="board-value">' + money(d.totalBase) + "</div>" + runway +
      '<div class="board-stats"><button class="bs-today" data-a="wg-open"><span>Heute ⚡</span><b>' + money(todaySum(s)) + "</b></button>" +
      "<div><span>Ø pro Tag</span><b>" + money(d.avgPerDay) + "</b></div>" +
      "<div><span>" + dayStat.l + "</span><b>" + dayStat.v + "</b></div></div></div></header>";
  }

  function weekRecap(s) {
    var today = R.todayISO();
    var from = addDays(today, -6), prevFrom = addDays(today, -13);
    var cur = 0, prev = 0, cats = {}, subs = {};
    s.expenses.forEach(function (e) {
      if (!isExpense(e) || e.reimbursed || e.prepaid) return;
      var v = R.convertExpense(e);
      if (e.date >= from && e.date <= today) {
        cur += v; cats[e.category] = (cats[e.category] || 0) + v;
        if (e.sub) subs[e.sub] = (subs[e.sub] || 0) + v;
      } else if (e.date >= prevFrom && e.date < from) prev += v;
    });
    if (!(cur > 0)) return "";
    var topSub = Object.keys(subs).sort(function (a, b) { return subs[b] - subs[a]; })[0];
    var topCat = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; })[0];
    var change = prev > 0 ? Math.round((cur - prev) / prev * 100) : null;
    return '<div class="sec"><div class="sec-head"><h2 class="sec-title">Letzte 7 Tage</h2><button class="sec-link" data-a="share-trip">Als Bild teilen</button></div><div class="card recap">' +
      '<div class="recap-main"><b class="num">' + money(cur) + "</b>" +
      (change != null ? '<span class="amp ' + (change > 10 ? "stop" : change < -10 ? "go" : "warn") + '">' + (change > 0 ? "+" : "") + change + " % zur Woche davor</span>" : "") + "</div>" +
      '<p class="hint" style="margin:6px 0 0">Ø ' + money(cur / 7) + " pro Tag · am meisten für <b>" + esc(topSub || R.catFor(topCat).label) + "</b> (" + money(topSub ? subs[topSub] : cats[topCat]) + ")</p></div></div>";
  }

  function quickActions() {
    return '<div class="quick">' +
      '<label><span class="qi sig">' + icon("scan", 20) + "</span>Bon scannen" + scanInput() + "</label>" +
      '<button data-a="withdraw"><span class="qi">' + icon("cash", 20) + "</span>Bargeld</button>" +
      (kmOn() ? '<button data-a="km"><span class="qi">' + icon("gauge", 20) + "</span>Kilometer</button>"
        : '<button data-a="converter"><span class="qi">' + icon("swap", 20) + "</span>Umrechner</button>") +
      '<button data-a="map-open"><span class="qi">' + icon("pin", 20) + "</span>Karte</button></div>";
  }

  /* ----- v69: Schnell-Widget „Heute“ — Ausgaben + Kilometer auf einen Blick, große Knöpfe ----- */
  function wgBars(vals, cls) {
    var mx = Math.max.apply(null, vals.concat([1]));
    return '<div class="wg-bars ' + (cls || "") + '">' + vals.map(function (v, i) { return '<i class="' + (i === vals.length - 1 ? "on" : "") + (v > 0 ? "" : " zero") + '" style="height:' + Math.max(6, v / mx * 100).toFixed(1) + '%"></i>'; }).join("") + "</div>";
  }
  function renderWidget(s) {
    var en = isEn(), d = R.computeDerived("all", false), today = R.todayISO();
    var by = {};
    s.expenses.forEach(function (e) { if (isExpense(e) && !e.reimbursed && !e.prepaid) by[e.date] = (by[e.date] || 0) + R.convertExpense(e); });
    var days = [], prev = 0;
    for (var i = 6; i >= 0; i--) days.push(addDays(today, -i));
    for (var j = 7; j <= 13; j++) prev += by[addDays(today, -j)] || 0;
    var vals = days.map(function (x) { return by[x] || 0; }), t = vals[6], wk = vals.reduce(function (a, b) { return a + b; }, 0);
    var avg = d.avgPerDay, lim = dailyLimit(s);
    var ref = lim ? lim.limit : avg, diff = ref - t;
    var todayLine = ref > 0 ? (diff >= 0 ? '<span class="wg-ok">' + (en ? "▼ " + money(diff) + (lim ? " left today" : " below Ø") : "▼ " + money(diff) + (lim ? " heute noch frei" : " unter Ø")) + "</span>"
      : '<span class="wg-bad">' + (en ? "▲ " + money(-diff) + (lim ? " over today's budget" : " above Ø") : "▲ " + money(-diff) + (lim ? " über Tagesbudget" : " über Ø")) + "</span>") : "";
    var wd = en ? ["S", "M", "T", "W", "T", "F", "S"] : ["S", "M", "D", "M", "D", "F", "S"];
    var dayLbl = '<div class="wg-dl">' + days.map(function (x) { return "<span>" + wd[weekday(x)] + "</span>"; }).join("") + "</div>";
    var wkCh = prev > 0 ? Math.round((wk - prev) / prev * 100) : null;
    var html = '<div class="wg" translate="no"><div class="wg-top"><button class="board-btn" data-a="wg-close" aria-label="' + (en ? "Back" : "Zurück") + '">' + icon("back", 22) + '</button>' +
      '<div class="grow"><b>' + (en ? "Today" : "Heute") + '</b><span>' + (en ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][weekday(today)] : WD[weekday(today)]) + ", " + dDE(today) + " · " + esc(s.trip.name || "") + "</span></div>" +
      '<button class="board-btn" data-a="wg-close" aria-label="' + (en ? "Open app" : "App öffnen") + '">' + icon("grid", 20) + "</button></div>";
    html += '<div class="wg-grid">';
    html += '<button class="wg-t wg-money" data-a="tab" data-tab="list"><span class="wg-l">' + (en ? "Spent today" : "Heute ausgegeben") + '</span><b class="wg-v">' + money(t) + '</b><span class="wg-s">' + todayLine + "</span>" + wgBars(vals, "gold") + dayLbl + "</button>";
    html += '<div class="wg-t wg-sm"><span class="wg-l">' + (en ? "Last 7 days" : "Letzte 7 Tage") + '</span><b class="wg-v2">' + money(wk) + '</b><span class="wg-s">' + (wkCh != null ? '<span class="' + (wkCh > 10 ? "wg-bad" : wkCh < -10 ? "wg-ok" : "") + '">' + (wkCh > 0 ? "+" : "") + wkCh + (en ? " % vs week before" : " % zur Vorwoche") + "</span>" : "Ø " + money(wk / 7)) + "</span></div>";
    html += '<div class="wg-t wg-sm"><span class="wg-l">' + (lim ? (en ? "Daily budget" : "Tagesbudget") : (en ? "Trip total" : "Reise gesamt")) + '</span><b class="wg-v2">' + money(lim ? lim.limit : d.totalBase) + '</b><span class="wg-s">' + (lim ? "Ø " + money(avg) : "Ø " + money(avg) + (en ? " a day" : " pro Tag")) + "</span></div>";
    if (kmOn()) {
      var k = kmStats(s), kd = [];
      for (var q = 6; q >= 0; q--) kd.push(addDays(today, -q));
      var kmBy = {}; k.days.forEach(function (x) { kmBy[x.date] = x.km; });
      var kv = kd.map(function (x) { return kmBy[x] || 0; }), kwk = kv.reduce(function (a, b) { return a + b; }, 0);
      html += '<button class="wg-t wg-km" data-a="km-add"><span class="wg-l">' + icon("gauge", 16) + " " + (en ? "Odometer" : "Tacho") + "</span>" +
        '<b class="wg-v">' + (k.last ? kmFmt(k.last.km) : "—") + "</b>" +
        '<span class="wg-s">' + (k.hasToday ? (k.today > 0 ? '<span class="wg-ok">+' + kmFmt(k.today) + (en ? " today" : " heute") + "</span>" : (en ? "Today's reading is in ✓" : "Heute eingetragen ✓")) : '<span class="wg-warn">' + (en ? "Today's reading missing — tap" : "Stand von heute fehlt — antippen") + "</span>") + "</span>" +
        wgBars(kv, "blue") + dayLbl +
        '<span class="wg-row"><span>' + (en ? "Driven " : "Gefahren ") + "<b>" + kmFmt(k.total) + "</b></span><span>Ø <b>" + kmFmt(k.perDay) + "</b></span><span>" + (en ? "7 days " : "7 Tage ") + "<b>" + kmFmt(kwk) + "</b></span></span></button>";
    }
    html += "</div>";
    html += '<div class="wg-acts"><button class="wg-a gold" data-a="wg-add"><span>＋</span>' + (en ? "Expense" : "Ausgabe") + '</button><button class="wg-a" data-a="wg-fuel"><span>⛽</span>' + (en ? "Fuel" : "Tanken") + "</button>" +
      (kmOn() ? '<button class="wg-a" data-a="km-add"><span>🚗</span>' + (en ? "Odometer" : "km-Stand") + "</button>" : '<button class="wg-a" data-a="withdraw"><span>💵</span>' + (en ? "Cash" : "Bargeld") + "</button>") + "</div>";
    var favs = (R.getSettings().favorites || []).slice(0, 8);
    if (favs.length) html += '<div class="wg-favs"><span class="wg-l">' + (en ? "One tap" : "Ein Tipp") + "</span>" + favs.map(function (f) {
      return '<button class="chip fav" data-a="fav-use" data-id="' + esc(f.id) + '"><i style="background:' + R.catColor(f.cat) + '"></i>' + esc(f.note || f.sub || R.catFor(f.cat).label) + " · " + money(f.amount, f.cur) + "</button>";
    }).join("") + "</div>";
    html += '<button class="wg-sw" data-a="toggle-start-today"><span class="grow"><b>⚡ ' + (en ? "Open TripCash straight to “Today”" : "Beim Öffnen direkt „Heute“ zeigen") + "</b><small>" +
      (en ? "Then the normal TripCash icon is your widget: tap it and you're right here. Works in every browser, Samsung Internet too." : "Dann ist das normale TripCash-Icon dein Widget: antippen und du bist direkt hier. Klappt in jedem Browser, auch in Samsung Internet.") +
      '</small></span><span class="switch' + (startToday() ? " on" : "") + '" role="switch" aria-checked="' + startToday() + '"></span></button>';
    html += '<button class="btn ghost wg-guide" data-a="guide" data-v="widget">📖 ' + (en ? "Picture guide: widget & extra icons" : "Bild-Anleitung: Widget & Extra-Icons") + "</button>";
    return html + "</div>";
  }
  function startToday() { return !!R.getSettings().startToday; }
  function openFuel() { openAdd("expense"); qa.cat = "transport"; qa.sub = "Sprit"; }
  // Start über Verknüpfung: index.html?go=widget|add|fuel|km
  function handleGo() {
    var m = /[?&]go=(\w+)/.exec(location.search || "");
    if (!m || !R.isOnboarded() || !R.activeTripCode()) return;
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    ui.view = "trip"; ui.tab = "overview";
    var go = m[1];
    if (go === "widget") ui.widget = true;
    else if (go === "add") { ui.widget = true; openAdd("expense"); }
    else if (go === "fuel") { ui.widget = true; openFuel(); }
    else if (go === "km" && kmOn()) { ui.widget = true; ui.kmEdit = null; ui.sheet = "km"; setTimeout(function () { var i = document.getElementById("km-val"); if (i) i.focus(); }, 250); }
  }

  function renderOverview(s) {
    var exps = s.expenses.filter(isExpense);
    if (!exps.length && !s.expenses.length) {
      return kmCard(s) + '<div class="empty"><div class="ob-sign" style="justify-content:center;gap:8px;margin-bottom:6px">' +
        R.CATEGORIES.slice(0, 4).map(function (c) { return pict(c.id); }).join("") + "</div>" +
        "<h3>Los geht’s</h3><p>Trag deine erste Ausgabe ein — Betrag tippen, Kategorie antippen, fertig.</p>" +
        '<div class="stack"><button class="btn" data-a="add">' + icon("plus", 20) + " Erste Ausgabe eintragen</button>" +
        '<label class="btn ghost">' + icon("scan", 20) + " Kassenbon scannen" + scanInput() + "</label>" +
        '<label class="btn ghost">' + icon("table", 20) + " Aus Excel importieren" + excelInput("current") + "</label>" +
        '<button class="btn ghost" data-a="map-open">' + icon("pin", 20) + " Karte ansehen</button></div></div>";
    }
    var html = quickActions() + installCard() + backupCard() + kmCard(s) + payCard(s);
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

    // Heute mit Ampel
    var todays = s.expenses.filter(function (e) { return e.date === today && e.kind !== "settlement"; });
    var tsum = todaySum(s), lim = dailyLimit(s), amp = "";
    if (lim) {
      var left = lim.limit - tsum, ratio = lim.limit > 0 ? tsum / lim.limit : 2;
      var cls = ratio < 0.75 ? "go" : ratio <= 1 ? "warn" : "stop";
      amp = '<span class="amp ' + cls + '">' + (left >= 0 ? (isEn() ? money(left) + " left" : "noch " + money(left)) : money(-left) + " drüber") + "</span>";
    }
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Heute</h2>' +
      (amp || (todays.length ? '<span class="num" style="font-weight:700">' + money(tsum) + "</span>" : "")) + "</div>" +
      (lim ? '<div class="limit-line"><div class="limit-bar"><i class="' + (tsum > lim.limit ? "over" : tsum > lim.limit * 0.75 ? "warn" : "") + '" style="width:' + Math.min(100, lim.limit > 0 ? tsum / lim.limit * 100 : 100) + '%"></i></div>' +
        '<span class="hint">' + money(tsum) + " von " + money(lim.limit) + (lim.fixed ? " Tageslimit" : " (Restbudget ÷ Resttage)") + "</span></div>" : "") +
      (todays.length ? '<div class="rows">' + todays.map(function (e) { return entryRow(e); }).join("") + "</div>"
        : '<div class="card hint">Heute noch nichts eingetragen. Tipp unten auf das gelbe +.</div>') + "</div>";

    // Geteilte Ausgaben: wer schuldet wem?
    var owed = R.splitBalances();
    if (owed.length) {
      html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Offen mit anderen</h2></div><div class="rows">' + owed.map(function (o) {
        return '<div class="row"><span class="pict" style="background:var(--bar)">' + icon("user", 20, "#fff") + '</span><span class="row-main"><span class="row-title" translate="no">' + esc(o.name) + "</span>" +
          '<span class="row-meta">' + (o.amount > 0 ? esc(o.name) + " schuldet dir" : "Du schuldest " + esc(o.name)) + "</span></span>" +
          '<span class="row-amt"><b style="color:' + (o.amount > 0 ? "var(--good)" : "var(--bad)") + '">' + money(Math.abs(o.amount)) + "</b>" +
          '<button class="link-btn" data-a="settle" data-name="' + esc(o.name) + '" data-amount="' + o.amount + '">Ausgeglichen</button></span></div>';
      }).join("") + "</div></div>";
    }

    // Wochenrückblick
    var wk = weekRecap(s);
    if (wk) html += wk;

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
    // Verteilte Kosten (Camper, Hotel …) nur einmal zeigen
    var seenStay = {};
    var recent = s.expenses.filter(function (e) { return e.date < today && e.kind !== "settlement"; })
      .sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? 1 : -1) : (b.createdAt || 0) - (a.createdAt || 0); })
      .filter(function (e) { if (!e.stayId) return true; if (seenStay[e.stayId]) return false; seenStay[e.stayId] = 1; return true; }).slice(0, 5);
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
      var cl = e.kind === "withdrawal" ? "bargeld abhebung cash withdrawal" : R.catFor(e.category).label + " " + tr(R.catFor(e.category).label) + " " + (e.sub || "") + " " + tr(e.sub || "");
      var hay = [e.note, e.place, cl, e.currency, String(e.amount), String(e.amount).replace(".", ",")].join(" ").toLowerCase();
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
      '<button class="item" data-a="export-xlsx"><span class="ic sig">' + icon("download", 18) + '</span><span class="grow">Als Excel-Datei exportieren<small>Tagestabelle wie gewohnt + alle Ausgaben, Kategorien</small></span>' + icon("chev", 18) + "</button>" +
      itemLabel("upload", "Aus Excel importieren", ".xlsx, .xls oder .csv in diese Reise", excelInput("current")) +
      item("share-trip", "print", isEn() ? "PDF trip report" : "PDF-Reisebericht", isEn() ? "Overview, categories, months, pay, km, every expense" : "Übersicht, Kategorien, Monate, Lohn, km, alle Ausgaben") +
      item("polar-open", "pin", isEn() ? "Import Polarsteps" : "Polarsteps importieren", R.getTrack() ? esc(R.getTrack().name) + " · " + R.getTrack().steps.length + (isEn() ? " places" : " Orte") : (isEn() ? "Route, places & GPS km from your Polarsteps app" : "Route, Orte & GPS-km aus deiner Polarsteps-App")) +
      item("map-open", "pin", "Karte", "Ausgaben auf der Karte — auch zum Vorladen für offline") +
      item("places-unknown", "pin", isEn() ? "Places" : "Orte", isEn() ? "Set places without a position, e.g. your workplace" : "Orte ohne Position festlegen, z. B. deinen Arbeitsplatz") +
      item("gallery", "image", "Belege &amp; Fotos", photos + (photos === 1 ? " Foto" : " Fotos")) +
      "</div></div>";
    var st = R.getSettings();
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Geld &amp; Kurse</h2></div><div class="group">' +
      item("rates", "rate", "Kurse ansehen &amp; anpassen", esc(R.rateStatusText())) +
      '<div class="item"><span class="ic">' + icon("wallet", 18) + '</span><span class="grow">Kartengebühr im Ausland<small>Wird bei Kartenzahlungen in Fremdwährung aufgeschlagen</small></span>' +
      '<input class="inp mini-inp" id="set-fee" type="text" inputmode="decimal" value="' + (st.cardFee > 0 ? String(st.cardFee).replace(".", ",") : "") + '" placeholder="0" aria-label="Kartengebühr in Prozent" /><span class="val">%</span></div>' +
      "</div></div>";
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Schneller eintragen</h2></div><div class="group">' +
      item("wg-open", "gauge", isEn() ? "Today — quick view" : "Heute — Schnellansicht", isEn() ? "Spending & km at a glance, big buttons, home-screen shortcuts" : "Ausgaben & km auf einen Blick, große Knöpfe, Verknüpfungen fürs Handy") +
      '<button class="item" data-a="toggle-start-today"><span class="ic">⚡</span><span class="grow">' + (isEn() ? "Open straight to “Today”" : "Beim Öffnen direkt „Heute“") + "<small>" + (isEn() ? "The TripCash icon becomes your widget" : "Das TripCash-Icon wird zu deinem Widget") + '</small></span><span class="switch' + (startToday() ? " on" : "") + '" role="switch" aria-checked="' + startToday() + '"></span></button>' +
      item("favorites", "plus", "Favoriten", (st.favorites || []).length ? (st.favorites || []).length + " gespeichert — 1 Tipp im Eintragen-Fenster" : "Noch keine — beim Eintragen unter Details merken") +
      '<button class="item" data-a="toggle-geo"><span class="ic">' + icon("pin", 18) + '</span><span class="grow">Standort mitspeichern<small>Zeigt deine Ausgaben auf der Karte</small></span><span class="switch' + (st.geo ? " on" : "") + '" role="switch" aria-checked="' + !!st.geo + '"></span></button>' +
      "</div></div>";
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Extras</h2></div><div class="group">' +
      '<button class="item" data-a="toggle-nz"><span class="ic">🥝</span><span class="grow" translate="no">YourTripNZ<small>' + (isEn() ? "NZ mode: your NZ apps, places in Google Maps — off = plain TripCash" : "Neuseeland-Modus: deine NZ-Apps, Orte in Google Maps — aus = normales TripCash") + '</small></span><span class="switch' + (nzOn() ? " on" : "") + '" role="switch" aria-checked="' + nzOn() + '"></span></button>' +
      '<button class="item" data-a="toggle-km"><span class="ic">' + icon("gauge", 18) + '</span><span class="grow">Kilometerstand (Auto)<small>Täglich den Tacho eintragen — gefahrene km, Ø pro Tag, Sprit pro km</small></span><span class="switch' + (kmOn() ? " on" : "") + '" role="switch" aria-checked="' + kmOn() + '"></span></button>' +
      (kmOn() ? item("km", "gauge", "Kilometer", R.odoList().length ? R.odoList().length + " Einträge" : "Noch keine Einträge") : "") +
      item("pay-open", "wallet", isEn() ? "Work & pay" : "Arbeit & Lohn", R.payList().length ? R.payList().length + (isEn() ? " payments" : " Zahlungen") : (isEn() ? "Pay, timesheet, tax refund" : "Lohn, Stunden, Steuer-Rückerstattung")) +
      item("converter", "swap", "Währungsrechner", esc(R.rateStatusText())) + "</div></div>";
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">Teilen</h2></div><div class="group">' +
      item("share-trip", "image", isEn() ? "Trip poster & PDF" : "Reise-Poster & PDF", isEn() ? "For WhatsApp, Instagram or the family" : "Für WhatsApp, Instagram oder die Familie") +
      item("wrapped-open", "rate", brand() + " Wrapped", window.TripCashShare && window.TripCashShare.wrappedReady && !window.TripCashShare.wrappedReady() ? (isEn() ? "🔒 Import Polarsteps first" : "🔒 Erst Polarsteps importieren") : (isEn() ? "Your trip recap as stories" : "Dein Reise-Rückblick als Storys")) + "</div></div>";
    html += backupGroup();
    html += '<div class="sec"><div class="sec-head"><h2 class="sec-title">App</h2></div>' + themeSeg() + '<div style="margin-top:8px">' + langSeg() + "</div>" + '<div class="group" style="margin-top:10px">' +
      item("profile", "user", "Profil", s.sync.person ? esc(s.sync.person) : "Name festlegen") +
      item("guide", "rate", isEn() ? "Guides with pictures" : "Anleitungen mit Bildern", isEn() ? "Widget & extra icons, Polarsteps export" : "Widget & Extra-Icons, Polarsteps-Export") +
      item("pin", "shield", "PIN-Sperre", R.getSettings().pinHash ? "An — App fragt beim Öffnen nach der PIN" : "Aus") +
      (isStandalone() ? "" : item("install", "download", "Als App installieren", "Eigenes Icon, Vollbild, Daten sicherer")) +
      scannerItem() + item("survey3", "pin", isEn() ? "NZ apps survey" : "NZ-Apps-Umfrage", R.getSettings().survey3Sent ? (isEn() ? "Thanks! You can send it again any time" : "Danke! Jederzeit nochmal schickbar") : (isEn() ? "Which apps should go into TripCash?" : "Welche Apps sollen in TripCash?")) + item("survey2", "plus", "Ideen-Umfrage", R.getSettings().survey2Sent ? (isEn() ? "Thanks! You can send it again any time" : "Danke! Jederzeit nochmal schickbar") : (isEn() ? "44 ideas — what should come next?" : "44 Ideen — was soll als Nächstes kommen?")) + item("survey", "pen", "Umfrage", R.getSettings().surveySent ? "Danke! Du kannst sie jederzeit nochmal schicken" : "3 Minuten — hilft, TripCash besser zu machen") + item("news", "rate", "Was ist neu?", (isEn() ? "Version " + APP_VERSION + " — all changes" : "Version " + APP_VERSION + " — alle Neuerungen")) + item("home", "plane", "Alle Reisen", R.listTrips().length + " Reise" + (R.listTrips().length === 1 ? "" : "n")) + "</div></div>";
    html += '<div class="sec"><div class="group"><button class="item danger" data-a="delete-trip"><span class="ic warn">' + icon("trash", 18) + '</span><span class="grow">Diese Reise löschen</span></button></div></div>';
    html += '<p class="hint" style="text-align:center" translate="no">' + brand() + " " + APP_VERSION + (isEn() ? " · everything stays on this device" : " · alles bleibt auf diesem Gerät") + "</p>";
    return html;
  }

  function scannerItem() {
    var st = scannerState;
    var sub = st.busy ? "Wird geladen … " + Math.round(st.p * 100) + " %" : (st.ready ? "Bereit — funktioniert offline" : "Englische Bons (Neuseeland) · einmalig ca. 7 MB laden, dann offline");
    return '<button class="item" data-a="prep-scanner" id="scanner-item"><span class="ic">' + icon("scan", 18) + '</span><span class="grow">Bon-Scanner<small id="scanner-sub">' + sub + "</small></span>" + icon("chev", 18) + "</button>";
  }
  var scannerState = { busy: false, p: 0, ready: false };

  function langSeg() {
    var cur = R.getSettings().lang || "auto";
    return '<div class="seg" role="radiogroup" aria-label="Sprache / Language">' + window.TripCashI18n.LANGS.map(function (l) {
      return '<button class="' + (cur === l.id ? "on" : "") + '" data-a="lang" data-lang="' + l.id + '" role="radio" aria-checked="' + (cur === l.id) + '"' +
        (l.id !== "auto" ? ' translate="no"' : "") + ">" + l.label + "</button>";
    }).join("") + "</div>";
  }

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
      '<button class="item" data-a="backup"><span class="ic' + (due ? " warn" : " sig") + '">' + icon("shield", 18) + '</span><span class="grow">Sicherung an mich schicken<small>' + esc(backupAgeText()) + "</small></span>" + icon("chev", 18) + "</button>" +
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
      case "backup-due": return renderBackupDue();
      case "pin": return renderPinSheet();
      case "favorites": return renderFavorites();
      case "news": return renderNews();
      case "sharetrip": return window.TripCashShare ? sheet(isEn() ? "Poster & PDF" : "Poster & PDF", window.TripCashShare.sheetBody()) : "";
      case "guide": if (!window.TripCashGuides) return ""; var gd = window.TripCashGuides.render(ui.guide); return sheet(gd.title, gd.body, { full: true });
      case "polar": return window.TripCashPolar ? sheet("Polarsteps", window.TripCashPolar.sheetBody(), { full: true }) : "";
      case "nzguide": return renderNZGuide();
      case "pay": return renderPay(s);
      case "payedit": return renderPayEdit(s);
      case "survey": return renderSurvey();
      case "notifs": return renderNotifs(s);
      case "install-help": return renderInstallHelp();
      case "day": return renderDay(s);
      case "period": return renderPeriod(s);
      case "places": return renderPlaces(s);
      case "km": return renderKm(s);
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
  function strToAmount(str) {
    var s = String(str || "");
    if (/^\d*,\d*$/.test(s)) return parseFloat(s.replace(",", ".")) || 0; // interner Ziffernblock-Wert
    return parseNum(s);
  }
  function fmtTyped(str) {
    if (!str) return "0";
    var en = isEn();
    var parts = str.split(",");
    var int = parts[0].replace(/^0+(?=\d)/, "");
    int = int.replace(/\B(?=(\d{3})+(?!\d))/g, en ? "," : ".");
    return int + (parts.length > 1 ? (en ? "." : ",") + parts[1] : "");
  }

  function openAdd(mode, entry) {
    var s = R.getState();
    var cur = lastPick.currency && s.rates[lastPick.currency] ? lastPick.currency : s.trip.baseCurrency;
    qa = {
      mode: mode || "expense", id: null, amt: "", cur: cur,
      cat: lastPick.category && R.catFor(lastPick.category).id === lastPick.category ? lastPick.category : R.CATEGORIES[0].id,
      cash: false, refund: false, note: "", place: "", date: R.todayISO(), checkout: "",
      details: false, photos: [], scan: null, confirmDel: false,
      sub: "", prepaid: false, spreadTo: "", items: [], splitOn: false, charged: "", splitName: "", splitMine: 0.5, splitPaidByMe: true, saveFav: false
    };
    if (entry) {
      qa.id = entry.id;
      qa.mode = entry.kind === "withdrawal" ? "withdraw" : "expense";
      qa.amt = amountToStr(entry.stayId ? R.stayTotal(entry.stayId) : entry.amount);
      qa.cur = entry.currency; qa.cat = entry.category || qa.cat;
      qa.cash = !!entry.cash; qa.refund = !!entry.reimbursed;
      qa.note = entry.note || ""; qa.place = entry.place || "";
      qa.date = entry.checkIn || entry.date; qa.checkout = entry.checkOut || "";
      qa.sub = entry.sub || ""; qa.prepaid = !!entry.prepaid;
      qa.geo = entry.geo && entry.geo.length === 2 ? entry.geo.slice() : null;
      qa.charged = entry.charged > 0 ? amountToStr(entry.charged) : "";
      if (entry.split && entry.split.name) { qa.splitName = entry.split.name; qa.splitMine = entry.split.mine; qa.splitPaidByMe = entry.split.paidByMe !== false; }
      if (entry.category !== "unterkunft" && entry.checkOut) { qa.spreadTo = addDays(entry.checkOut, -1); qa.checkout = ""; }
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
    var fee = !qa.cash && !(strToAmount(qa.charged) > 0) ? (R.getSettings().cardFee || 0) : 0;
    var age = R.ratesAgeDays();
    var charged = strToAmount(qa.charged);
    return "≈ " + money(charged > 0 ? charged : v * s.rates[qa.cur] * (1 + fee / 100), base) +
      (charged > 0 ? " laut Bank" : fee > 0 ? " inkl. " + String(fee).replace(".", ",") + " % Kartengebühr" : "") +
      (charged > 0 ? "" : age == null ? ' · <span style="color:var(--bad)">Kurs nie aktualisiert</span>' : age > 3 ? ' · <span style="color:var(--bad)">Kurs ' + age + " Tage alt</span>" : "");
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
    var splitBox = !withdraw && !editing && qa.splitOn ? splitBoxHtml() : "";

    var curs = currencyChoices(s);
    var curRow = '<div class="qa-cur" role="radiogroup" aria-label="Währung">' + curs.map(function (c) {
      return '<button class="chip' + (c === qa.cur ? " on" : "") + '" data-a="qa-cur" data-cur="' + c + '">' + flagFor(c) + " " + c + "</button>";
    }).join("") + '<select id="qa-cur-sel" aria-label="Andere Währung"><option value="">Andere …</option>' +
      Object.keys(s.rates).sort().map(function (c) { return '<option value="' + c + '">' + flagFor(c) + " " + c + "</option>"; }).join("") + "</select></div>";

    var cats = withdraw ? "" : '<div class="cats" role="radiogroup" aria-label="Kategorie">' + R.CATEGORIES.map(function (c) {
      return '<button class="cat' + (qa.cat === c.id ? " on" : "") + '" style="--c:' + R.catColor(c.id) + '" data-a="qa-cat" data-cat="' + c.id + '" role="radio" aria-checked="' + (qa.cat === c.id) + '">' + pict(c.id) + esc(c.label) + "</button>";
    }).join("") + "</div>";

    var subs = withdraw ? "" : '<div class="chips qa-subs" id="qa-subs">' + subChips() + "</div>";
    var favs = R.getSettings().favorites || [];
    var favRow = !withdraw && !editing && favs.length && !qa.amt && !qa.scan
      ? '<div class="chips fav-row" aria-label="Favoriten">' + favs.map(function (f) {
          return '<button class="chip fav" data-a="fav-use" data-id="' + esc(f.id) + '"><i style="background:' + R.catColor(f.cat) + '"></i>' + esc(f.note || f.sub || R.catFor(f.cat).label) +
            ' <b>' + money(f.amount, f.cur) + "</b></button>";
        }).join("") + "</div>" : "";

    var keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "del"];
    var pad = '<div class="pad">' + keys.map(function (k) {
      return '<button class="key' + (k === "," || k === "del" ? " soft" : "") + '" data-a="key" data-k="' + k + '" aria-label="' + (k === "del" ? "Löschen" : k) + '">' + (k === "del" ? icon("back", 24) : k === "," && isEn() ? "." : k) + "</button>";
    }).join("") + "</div>";

    var opts = withdraw ? "" : '<div class="qa-opts"><div class="seg" role="radiogroup" aria-label="Bezahlt mit">' +
      '<button class="' + (!qa.cash ? "on" : "") + '" data-a="qa-cash" data-v="0">Kartenzahlung</button>' +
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
          (editing || qa.splitOn ? "" : '<button class="btn ghost sm" data-a="split-on" style="margin:0 0 12px">' + icon("list", 18) + " In mehrere Posten aufteilen</button>") +
          '<div class="field"><label for="qa-place">Ort</label><div class="place-row"><input id="qa-place" data-qa="place" type="text" maxlength="40" placeholder="z. B. Queenstown" value="' + esc(qa.place) + '" />' +
          '<button class="pin-btn' + (qa.geo ? " on" : "") + '" data-a="map-pick" aria-label="Ort auf Karte wählen">' + icon("pin", 20) + "</button></div>" +
          '<p class="hint" style="margin:4px 2px 0">' + (qa.geo ? "Auf der Karte gesetzt ✓" : "Tipp aufs Pin-Symbol, um den Ort auf der Karte zu setzen.") +
          (nzOn() && (qa.geo || qa.place) ? ' · <a href="' + esc(gmapsUrl({ geo: qa.geo, place: qa.place, note: qa.note })) + '" target="_blank" rel="noopener">' + (isEn() ? "Open in Google Maps ↗" : "In Google Maps öffnen ↗") + "</a>" : "") + "</p></div>" +
          (stay ? "" : '<div class="field"><label for="qa-spread">Über mehrere Tage verteilen <span class="muted">(z. B. Mietwagen, Camper, SIM)</span></label>' +
            '<input id="qa-spread" data-qa="spreadTo" type="date" value="' + esc(qa.spreadTo) + '" aria-describedby="qa-spread-hint" />' +
            '<p class="hint" id="qa-spread-hint" style="margin:4px 2px 0">' + spreadText() + "</p></div>") +
          (qa.cur !== s.trip.baseCurrency
            ? '<div class="field"><label for="qa-charged">Laut Bank abgebucht (' + esc(s.trip.baseCurrency) + ', optional)</label><input id="qa-charged" data-qa="charged" type="text" inputmode="decimal" placeholder="z. B. 32,17" value="' + esc(qa.charged) + '" /></div>' : "") +
          '<div class="field"><span class="lbl">Wer zahlt am Ende?</span><div class="seg">' +
          '<button class="' + (!qa.refund ? "on" : "") + '" data-a="qa-refund" data-v="0">Ich selbst</button>' +
          '<button class="' + (qa.refund ? "on" : "") + '" data-a="qa-refund" data-v="1">Wird erstattet</button></div></div>' +
          '<div class="field"><label for="qa-split">Geteilt mit (optional)</label><input id="qa-split" data-qa="splitName" type="text" maxlength="20" placeholder="Name, z. B. Tom" value="' + esc(qa.splitName) + '" />' +
          '<div id="qa-split-opts" style="' + (qa.splitName ? "" : "display:none") + '">' +
          '<div class="seg" style="margin-top:8px">' + [[0.5, "Halbe-halbe"], [1 / 3, "Mein Teil ⅓"], [0.25, "Mein Teil ¼"]].map(function (o) {
            return '<button class="' + (Math.abs(qa.splitMine - o[0]) < 0.01 ? "on" : "") + '" data-a="qa-split-mine" data-v="' + o[0] + '">' + o[1] + "</button>";
          }).join("") + "</div>" +
          '<div class="seg" style="margin-top:6px"><button class="' + (qa.splitPaidByMe ? "on" : "") + '" data-a="qa-split-payer" data-v="1">Ich habe bezahlt</button>' +
          '<button class="' + (!qa.splitPaidByMe ? "on" : "") + '" data-a="qa-split-payer" data-v="0">Die andere Person</button></div></div></div>' +
          '<div class="field"><span class="lbl">Fixkosten vor der Reise?</span><div class="seg">' +
          '<button class="' + (!qa.prepaid ? "on" : "") + '" data-a="qa-prepaid" data-v="0">Unterwegs</button>' +
          '<button class="' + (qa.prepaid ? "on" : "") + '" data-a="qa-prepaid" data-v="1">Vorab (Flug, Versicherung)</button></div>' +
          '<p class="hint" style="margin:4px 2px 0">Vorab-Kosten zählen zur Summe, verfälschen aber nicht deinen Tagesschnitt.</p></div>' +
          (editing ? "" : '<div class="field"><span class="lbl">Als Favorit merken?</span><div class="seg">' +
            '<button class="' + (!qa.saveFav ? "on" : "") + '" data-a="qa-fav" data-v="0">Nein</button>' +
            '<button class="' + (qa.saveFav ? "on" : "") + '" data-a="qa-fav" data-v="1">Ja — beim nächsten Mal 1 Tipp</button></div></div>') +
          '<div class="field"><span class="lbl">Fotos &amp; Belege</span><div class="photos" id="qa-photos"></div>' +
          '<label class="btn ghost sm">' + icon("camera", 18) + ' Foto hinzufügen<input type="file" class="photo-input" accept="image/*" multiple hidden /></label></div>') +
        "</div>";
    }

    var del = editing ? '<button class="btn danger sm" data-a="qa-delete" style="margin-top:10px">' + icon("trash", 18) + (qa.confirmDel ? " Wirklich löschen?" : " Löschen") + "</button>" : "";

    var body = favRow + scan +
      '<div class="qa-amount"><div class="qa-value' + (qa.amt ? "" : " blank") + '" id="qa-value" aria-live="polite">' + fmtTyped(qa.amt) + "</div>" +
      '<div class="qa-conv" id="qa-conv">' + convText(s) + "</div></div>" + curRow + splitBox +
      (withdraw ? "" : cats + subs) + pad + opts + details + del;
    var foot = '<button class="btn" data-a="qa-save">' + icon("check", 20) + (editing ? " Änderungen speichern" : withdraw ? " Abhebung speichern" : " Speichern") + "</button>";
    return sheet(title, body, { full: true, headExtra: headScan, foot: foot });
  }

  function subChips() {
    var list = (R.SUBCATS && R.SUBCATS[qa.cat]) || [];
    return list.map(function (x) {
      return '<button class="chip' + (qa.sub === x ? " on" : "") + '" data-a="qa-sub" data-v="' + esc(x) + '">' + esc(x) + "</button>";
    }).join("");
  }

  function spreadText() {
    if (!qa.spreadTo || qa.spreadTo <= qa.date) return "Leer lassen = einmalige Ausgabe am Datum oben.";
    var n = daysBetween(qa.date, qa.spreadTo) + 1;
    var v = strToAmount(qa.amt);
    return n + " Tage" + (v > 0 ? " · " + money(v / n, qa.cur) + " pro Tag" : "");
  }

  /* ----- Bon aufteilen: mehrere Posten mit eigener Kategorie ----- */
  function splitBoxHtml() {
    var catOpts = function (sel) {
      return R.CATEGORIES.map(function (c) { return '<option value="' + c.id + '"' + (c.id === sel ? " selected" : "") + ">" + esc(c.label) + "</option>"; }).join("");
    };
    return '<div class="split-box" id="split-box"><div class="split-head"><b>Aufteilen nach Artikeln</b>' +
      '<button class="chip" data-a="split-off">Eine Summe</button></div>' +
      qa.items.map(function (it, i) {
        return '<div class="split-row" style="--c:' + R.catColor(it.cat) + '">' +
          '<input type="text" data-split="name" data-i="' + i + '" maxlength="50" value="' + esc(it.name) + '" placeholder="Artikel" translate="no" aria-label="Artikel" />' +
          '<input type="text" data-split="amt" data-i="' + i + '" inputmode="decimal" value="' + esc(fmtTyped(it.amt)) + '" placeholder="0,00" aria-label="Betrag" />' +
          '<select data-split="cat" data-i="' + i + '" aria-label="Kategorie">' + catOpts(it.cat) + "</select>" +
          '<button class="split-x" data-a="split-del" data-i="' + i + '" aria-label="Posten entfernen">×</button>' +
          (R.SUBCATS[it.cat] ? '<div class="split-subs">' + R.SUBCATS[it.cat].map(function (x) {
            return '<button class="chip' + (it.sub === x ? " on" : "") + '" data-a="split-sub" data-i="' + i + '" data-v="' + esc(x) + '">' + esc(x) + "</button>";
          }).join("") + "</div>" : "") +
          "</div>";
      }).join("") +
      '<button class="chip add" data-a="split-add">+ Posten</button>' +
      '<p class="hint" id="split-sum">' + splitSumText() + "</p></div>";
  }
  function splitSum() { return qa.items.reduce(function (a, it) { return a + strToAmount(it.amt); }, 0); }
  function splitSumText() {
    var total = strToAmount(qa.amt), sum = splitSum(), rest = Math.round((total - sum) * 100) / 100;
    if (!(total > 0)) return "Oben die Gesamtsumme eintippen.";
    if (Math.abs(rest) < 0.01) return '<span style="color:var(--good)">✓ Posten ergeben genau die Summe</span>';
    if (rest > 0) return "Noch offen: <b>" + money(rest, qa.cur) + "</b> — wird als eigener Posten in der gewählten Kategorie gespeichert.";
    return '<span style="color:var(--bad)">Posten sind ' + money(-rest, qa.cur) + " mehr als die Summe</span>";
  }
  function updateSplitDom() {
    var el = document.getElementById("split-sum");
    if (el) el.innerHTML = splitSumText();
  }
  function saveSplit(s) {
    var total = strToAmount(qa.amt);
    var list = qa.items.map(function (it) { return { name: (it.name || "").trim(), amount: strToAmount(it.amt), cat: it.cat, sub: it.sub || "" }; })
      .filter(function (it) { return it.amount > 0; });
    var sum = list.reduce(function (a, it) { return a + it.amount; }, 0);
    if (!list.length || sum > total + 0.005) return false;
    var rest = Math.round((total - sum) * 100) / 100;
    if (rest >= 0.01) list.push({ name: "", amount: rest, cat: qa.cat, sub: qa.sub || "" });
    var shop = qa.note.trim(), first = null;
    list.forEach(function (it) {
      var e = R.addExpense(Object.assign({
        amount: it.amount, currency: qa.cur, category: it.cat, sub: it.sub, person: s.sync.person || "Ich", shared: true,
        reimbursed: qa.refund, cash: qa.cash, prepaid: qa.prepaid, charged: 0, split: null,
        date: qa.date || R.todayISO(), place: qa.place.trim(),
        note: (shop && it.name ? shop + ": " + it.name : it.name || shop).slice(0, 60)
      }, qa.geo ? { geo: qa.geo } : qa.geoPending ? { geoPending: qa.geoPending } : {}));
      if (!first) { first = e; qa.photos.forEach(function (u) { R.addPhoto(e.id, u); }); }
      tagLocation(e.id);
    });
    saveLastPick(qa.cat, qa.cur);
    var n = list.length;
    qa = null; ui.sheet = null;
    showToast("Gespeichert: " + n + " Posten · " + money(total, list.length ? first.currency : ""));
    render();
    return true;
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
    if (v) { v.textContent = fmtTyped(qa.amt); v.classList.toggle("blank", !qa.amt); }
    var c = document.getElementById("qa-conv");
    if (c) c.innerHTML = convText(s);
    var n = document.getElementById("qa-nights");
    if (n) n.textContent = nightsText();
    var sp = document.getElementById("qa-spread-hint");
    if (sp) sp.textContent = spreadText();
    if (qa.splitOn) updateSplitDom();
    var so = document.getElementById("qa-split-opts");
    if (so) so.style.display = qa.splitName ? "" : "none";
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
    if (qa.splitOn && qa.mode !== "withdraw" && !qa.id) {
      if (saveSplit(s)) return;
      var sb = document.getElementById("split-sum");
      if (sb) { sb.classList.remove("shake"); void sb.offsetWidth; sb.classList.add("shake"); }
      return;
    }
    if (qa.mode === "withdraw") {
      if (qa.id) R.updateExpense(qa.id, { amount: amount, currency: qa.cur, date: qa.date || R.todayISO(), note: qa.note.trim() });
      else created = R.addWithdrawal({ amount: amount, currency: qa.cur, date: qa.date || R.todayISO(), note: qa.note.trim(), person: s.sync.person || "Ich" });
      label = money(amount, qa.cur) + " in den Geldbeutel";
    } else {
      var isStayCat = qa.cat === "unterkunft";
      var checkOut = isStayCat ? (qa.checkout || null) : (qa.spreadTo && qa.spreadTo > qa.date ? addDays(qa.spreadTo, 1) : null);
      var stay = !!(qa.date && checkOut && checkOut > qa.date);
      var charged = strToAmount(qa.charged);
      var splitName = (qa.splitName || "").trim();
      var payload = {
        amount: amount, currency: qa.cur, category: qa.cat, person: s.sync.person || "Ich", shared: true,
        reimbursed: qa.refund, cash: qa.cash, sub: qa.sub || "", prepaid: qa.prepaid,
        charged: qa.cur !== s.trip.baseCurrency && charged > 0 ? charged : 0,
        split: splitName ? { name: splitName, mine: qa.splitMine, paidByMe: qa.splitPaidByMe } : null,
        checkIn: stay || isStayCat ? qa.date : null, checkOut: checkOut,
        date: qa.date || R.todayISO(), place: qa.place.trim(), note: qa.note.trim()
      };
      if (qa.geo) payload.geo = qa.geo;
      else if (qa.geoPending) payload.geoPending = qa.geoPending;
      if (!qa.id && qa.saveFav) R.addFavorite({ amount: amount, cur: qa.cur, cat: qa.cat, sub: qa.sub, note: qa.note.trim(), cash: qa.cash });
      var old = qa.id ? findExpense(qa.id) : null;
      if (old && old.stayId) R.replaceStay(old.stayId, payload);
      else if (old && stay) {
        var keep = old.photoIds || []; old.photoIds = [];
        R.deleteExpense(old.id);
        var rs = R.addStay(payload);
        if (keep.length) R.updateExpense(rs[0].id, { photoIds: keep });
      }
      else if (old) R.updateExpense(old.id, payload);
      else if (stay) {
        var made = R.addStay(payload);
        qa.photos.forEach(function (u) { R.addPhoto(made[0].id, u); });
        created = { stayId: made[0].stayId };
        tagLocation(made[0].id);
      } else {
        var e = R.addExpense(payload);
        qa.photos.forEach(function (u) { R.addPhoto(e.id, u); });
        created = { id: e.id };
        tagLocation(e.id);
      }
      if (!qa.id) saveLastPick(qa.cat, qa.cur);
      label = money(amount, qa.cur) + " · " + R.catFor(qa.cat).label;
    }
    var wasEdit = !!qa.id;
    leaveAdd();
    showToast(wasEdit ? "Geändert: " + label : "Gespeichert: " + label, created);
    render();
  }

  // Standort an den Eintrag hängen (nur wenn in den Einstellungen eingeschaltet)
  function tagLocation(id) {
    if (!R.getSettings().geo || !navigator.geolocation) return;
    var pre = findExpense(id);
    if (pre && pre.geo) return; // Ort wurde von Hand gesetzt
    // Nur Einträge von heute — nachgetragene Ausgaben fanden woanders statt
    var en = findExpense(id);
    if (!en || en.date !== R.todayISO()) return;
    try {
      navigator.geolocation.getCurrentPosition(function (pos) {
        R.setLocation(id, pos.coords.latitude, pos.coords.longitude);
      }, function () {}, { timeout: 10000, maximumAge: 15 * 60000, enableHighAccuracy: false });
    } catch (e) {}
  }

  function useFavorite(id) {
    var f = (R.getSettings().favorites || []).filter(function (x) { return x.id === id; })[0];
    if (!f) return;
    var s = R.getState();
    if (!s.rates[f.cur]) {
      openAdd("expense");
      qa.amt = amountToStr(f.amount); qa.cat = f.cat; qa.sub = f.sub || ""; qa.note = f.note || ""; qa.cash = !!f.cash; qa.details = true;
      qa.scan = { state: "err", msg: "Diese Reise kennt " + f.cur + " noch nicht. Bitte Währung wählen (oder unter Mehr → Wechselkurse anlegen) und speichern." };
      render(); return;
    }
    var cur = f.cur;
    var e = R.addExpense({ amount: f.amount, currency: cur, category: f.cat, sub: f.sub || "", note: f.note || "", cash: !!f.cash,
      person: s.sync.person || "Ich", shared: true, date: R.todayISO(), place: "" });
    tagLocation(e.id);
    qa = null; ui.sheet = null;
    showToast("Gespeichert: " + money(f.amount, cur) + " · " + (f.note || R.catFor(f.cat).label), { id: e.id });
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
    if (window.TripCashMap && window.TripCashMap.loadPlaces) window.TripCashMap.loadPlaces().catch(function () {});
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
      // Ort von der Adresse auf dem Bon (z. B. "Gorge Road, Queenstown")
      if (!qa.place && window.TripCashMap && window.TripCashMap.placeName) {
        var pn = window.TripCashMap.placeName(r.text || "");
        if (pn) { qa.place = pn; found.push(pn); }
      }
      if (r.category) qa.cat = r.category;
      if (r.sub) qa.sub = r.sub;
      // Genaue Position des Ladens: Adresse vom Bon bei OpenStreetMap nachschlagen (nur mit Internet)
      if (!qa.geo && (r.address || (r.merchant && qa.place))) findShop(r.merchant, r.address, qa.place);
      if (r.items && r.items.length >= 2) {
        qa.items = r.items.map(function (it) { return { name: it.name, amt: amountToStr(it.amount), cat: it.category || qa.cat, sub: it.sub || "" }; });
        qa.splitOn = true;
        found.push(r.items.length + (isEn() ? " items" : " Artikel"));
      }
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

  // Genaue Position des Ladens über OpenStreetMap (Nominatim), nur mit Internet.
  // 1) Adresse vom Bon  2) sonst Geschäftsname im erkannten Ort/Stadtteil.
  // Gibt es im Ort mehrere Filialen und keinen Stadtteil, wird nicht geraten — der Pin bleibt auf dem Ort.
  // null = Netzfehler (später nochmal versuchen), [] = nichts gefunden
  function nominatim(params) {
    var q = Object.keys(params).map(function (k) { return k + "=" + encodeURIComponent(params[k]); }).join("&");
    return fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=nz&" + q, { headers: { "Accept-Language": "en" } })
      .then(function (res) { return res.ok ? res.json() : (res.status >= 500 || res.status === 429 ? null : []); }).catch(function () { return null; });
  }
  function kmBetween(a, b) {
    var dLat = (b[0] - a[0]) * 111, dLng = (b[1] - a[1]) * 111 * Math.cos(a[0] * Math.PI / 180);
    return Math.sqrt(dLat * dLat + dLng * dLng);
  }
  function inNZ(lat, lng) { return lat < -33 && lat > -48 && lng > 165 && lng < 179; }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  var SHOP_CLASSES = /^(shop|amenity|tourism|leisure|craft|office)$/;

  // Sucht den Laden: 1) Adresse vom Bon  2) Name im Stadtteil  3) Name im Umkreis des Orts.
  // Ergebnis: { lat, lng, label } | { none: true } | { multi: true } | { error: true }
  // Bei mehreren Filialen im Ort ohne Stadtteil wird nicht geraten.
  function lookupShop(merchant, address, place) {
    if (!window.fetch || navigator.onLine === false) return Promise.resolve({ error: true });
    var parts = (place || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
    var city = parts.length ? parts[parts.length - 1] : "", suburb = parts.length > 1 ? parts[0] : "";
    var pc = place && window.TripCashMap && window.TripCashMap.findPlace ? window.TripCashMap.findPlace(place) : null;
    var center = pc ? [pc.lat, pc.lng] : null;
    function near(hit) { return !center || kmBetween(center, [+hit.lat, +hit.lon]) < (suburb ? 25 : 40); }
    function shopHits(l) { return (l || []).filter(function (x) { return SHOP_CLASSES.test(x.category || x["class"] || "") && near(x); }); }
    function byName() {
      var name = (merchant || "").replace(/^the\s+/i, "").trim();
      if (!name || name.length < 3 || !center) return Promise.resolve({ none: true });
      var d = 0.14, vb = [center[1] - d * 1.3, center[0] + d, center[1] + d * 1.3, center[0] - d].join(",");
      var q1 = suburb ? nominatim({ q: name + ", " + suburb + ", " + city, limit: 3 }) : Promise.resolve([]);
      return q1.then(function (l1) {
        if (l1 === null) return { error: true };
        var h = shopHits(l1)[0];
        if (h) return { lat: +h.lat, lng: +h.lon, label: merchant + (suburb ? ", " + suburb : "") };
        return wait(1100).then(function () { return nominatim({ q: name, viewbox: vb, bounded: 1, limit: 8 }); }).then(function (l2) {
          if (l2 === null) return { error: true };
          var hits = shopHits(l2);
          if (!hits.length) return { none: true };
          var far = hits.some(function (x) { return kmBetween([+hits[0].lat, +hits[0].lon], [+x.lat, +x.lon]) > 1.5; });
          if (far) return { multi: true };
          return { lat: +hits[0].lat, lng: +hits[0].lon, label: merchant + (city ? ", " + city : "") };
        });
      });
    }
    if (!address) return byName();
    return nominatim({ q: address + (suburb ? ", " + suburb : "") + (city ? ", " + city : ""), limit: 1 }).then(function (l) {
      if (l === null) return { error: true };
      var h = (l || []).filter(near)[0];
      if (h) return { lat: +h.lat, lng: +h.lon, label: address };
      return wait(1100).then(byName);
    });
  }

  // Beim Scannen: sofort suchen. Ohne Internet → am Eintrag merken und später nachholen.
  function findShop(merchant, address, place) {
    var my = qa, job = { merchant: merchant || "", address: address || "", place: place || "", tries: 0 };
    function note(txt) {
      if (qa !== my || !qa || !qa.scan || qa.scan.state !== "done") return;
      qa.scan.msg = qa.scan.msg.replace('<div class="hint">', esc(" · " + txt) + '<div class="hint">');
      if (ui.sheet === "add") render();
    }
    lookupShop(merchant, address, place).then(function (r) {
      if (qa !== my || !qa || qa.geo) return;
      if (r.error) { qa.geoPending = job; note(isEn() ? "shop location follows when you're online" : "Laden-Position folgt, sobald du Internet hast"); return; }
      if (r.multi) { note(isEn() ? "several branches — pin on the town" : "mehrere Filialen — Pin auf den Ort"); return; }
      if (r.none || !inNZ(r.lat, r.lng)) return;
      qa.geo = [Math.round(r.lat * 1e5) / 1e5, Math.round(r.lng * 1e5) / 1e5];
      qa.shopAddr = r.label;
      if (qa.scan && qa.scan.state === "done") qa.scan.msg = qa.scan.msg.replace("</b>", "</b>📍 ");
      note(r.label);
    });
  }

  // Offene Laden-Suchen nachholen (beim Start, wenn Internet zurück ist, beim Zurückkehren in die App)
  var geoQueueBusy = false;
  function processGeoQueue() {
    if (geoQueueBusy || navigator.onLine === false || !R.activeTripCode()) return;
    var todo = R.getState().expenses.filter(function (e) { return e.geoPending; }).slice(0, 12);
    if (!todo.length) return;
    geoQueueBusy = true;
    var cache = {}, found = 0, i = 0;
    function next() {
      if (i >= todo.length) {
        geoQueueBusy = false;
        if (found) { showToast(isEn() ? "📍 Shop location added for " + found + (found === 1 ? " entry" : " entries") : "📍 Laden-Position für " + found + (found === 1 ? " Eintrag" : " Einträge") + " nachgetragen"); if (!ui.sheet && !ui.mapView) render(); }
        return;
      }
      var e = todo[i++], j = e.geoPending, key = j.merchant + "|" + j.address + "|" + j.place;
      var p = cache[key] ? Promise.resolve(cache[key]) : lookupShop(j.merchant, j.address, j.place).then(function (r) { cache[key] = r; return wait(1100).then(function () { return r; }); });
      p.then(function (r) {
        if (r.error) {
          if ((j.tries || 0) >= 5) R.updateExpense(e.id, { geoPending: null });
          else R.updateExpense(e.id, { geoPending: Object.assign({}, j, { tries: (j.tries || 0) + 1 }) });
          geoQueueBusy = false; return; // Netz weg → später weiter
        }
        if (r.lat && inNZ(r.lat, r.lng)) { R.updateExpense(e.id, { geo: [Math.round(r.lat * 1e5) / 1e5, Math.round(r.lng * 1e5) / 1e5], geoPending: null }); found++; }
        else R.updateExpense(e.id, { geoPending: null });
        next();
      });
    }
    next();
  }
  window.addEventListener("online", function () { setTimeout(processGeoQueue, 1500); setTimeout(lookupUnknownPlaces, 4000); });
  // Unbekannte Ortsnamen einmalig bei OpenStreetMap nachschlagen (nur mit Internet, höchstens 25 pro Durchgang)
  var placeLookupBusy = false;
  function lookupUnknownPlaces() {
    if (placeLookupBusy || navigator.onLine === false || !window.TripCashMap || !window.TripCashMap.unknownPlaces || !R.activeTripCode()) return;
    var cache = Object.assign({}, R.getSettings().geoCache || {});
    var todo = window.TripCashMap.unknownPlaces(R.getState().expenses).filter(function (u) { return !(u.key in cache); }).slice(0, 25);
    if (!todo.length) return;
    placeLookupBusy = true;
    var found = 0, i = 0;
    function next() {
      if (i >= todo.length) {
        placeLookupBusy = false; R.setSetting("geoCache", cache);
        if (found) { showToast(isEn() ? "📍 " + found + " more places found on the map" : "📍 " + found + " weitere Orte auf der Karte gefunden"); if (!ui.sheet) render(); }
        return;
      }
      var u = todo[i++];
      nominatim({ q: u.label + ", New Zealand", limit: 1 }).then(function (l) {
        if (l === null) { placeLookupBusy = false; R.setSetting("geoCache", cache); return; } // Netz weg → später weiter
        var h = l && l[0];
        cache[u.key] = h && inNZ(+h.lat, +h.lon) ? [Math.round(+h.lat * 1e4) / 1e4, Math.round(+h.lon * 1e4) / 1e4] : 0;
        if (cache[u.key]) found++;
        R.setSetting("geoCache", Object.assign({}, R.getSettings().geoCache || {}, (function (o) { o[u.key] = cache[u.key]; return o; })({})));
        return wait(1100).then(next);
      });
    }
    window.TripCashMap.loadPlaces().then(next, function () { placeLookupBusy = false; });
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
      '<div class="field"><label for="t-daily">Tageslimit (optional)</label><input id="t-daily" type="text" inputmode="decimal" placeholder="leer = Restbudget ÷ Resttage" value="' + (t.dailyBudget > 0 ? String(t.dailyBudget).replace(".", ",") : "") + '" /></div>' +
      '<p class="hint" style="margin:-4px 2px 16px">Mit Zeitraum und Budget zeigt dir die Übersicht jeden Tag mit Ampel, wie viel heute noch drin ist.</p>' +
      '<button class="btn" data-a="trip-save">' + icon("check", 20) + (isNew ? " Reise anlegen" : " Speichern") + "</button>";
    return sheet(isNew ? "Neue Reise" : "Reise bearbeiten", body);
  }

  function saveTripSheet() {
    var s = R.getState();
    var name = (document.getElementById("t-name").value || "").trim();
    if (!name) { document.getElementById("t-name").focus(); return; }
    var bud = parseNum(document.getElementById("t-budget").value);
    var daily = parseNum(document.getElementById("t-daily").value);
    var base = document.getElementById("t-base").value;
    var start = document.getElementById("t-start").value, end = document.getElementById("t-end").value;
    if (start && end && end < start) { var x = start; start = end; end = x; }
    if (tripDraft && tripDraft.isNew) {
      R.createTrip(name, undefined, bud);
      ui.view = "trip"; ui.tab = "overview";
    }
    s = R.getState();
    if (base !== s.trip.baseCurrency) rebase(base);
    R.updateTrip({ name: name, startDate: start || (tripDraft && tripDraft.isNew ? R.todayISO() : ""), endDate: end, budget: bud > 0 ? bud : 0, dailyBudget: daily > 0 ? daily : 0, baseCurrency: base });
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
      '<div class="field"><span class="lbl">Sprache</span>' + langSeg() + "</div>" +
      '<div class="card" style="margin-bottom:16px"><b>' + st.trips + (st.trips === 1 ? " Reise" : " Reisen") + " · " + st.entries + " Einträge · " + st.photos + " Fotos</b>" +
      (st.currencies.length ? '<div style="font-size:22px;letter-spacing:4px;margin-top:6px">' + st.currencies.map(flagFor).join("") + "</div>" : "") + "</div>" +
      backupGroup() +
      '<div class="group" style="margin-bottom:16px">' + scannerItem() + "</div>" +
      '<button class="btn" data-a="profile-save">' + icon("check", 20) + " Speichern</button>" +
      '<p class="hint" style="text-align:center;margin-top:12px">TripCash ' + APP_VERSION + " · offline</p>";
    return sheet("Profil & App", body);
  }

  /* ----- Ein Tag im Detail: wofür ging das Geld drauf? (wie eine Zeile in seiner Excel) ----- */
  function excelCols(en) {
    return [
      { k: "sonstiges", label: R.catFor("sonstiges").label, color: R.catColor("sonstiges"), f: function (e) { return e.category === "sonstiges"; } },
      { k: "sprit", label: en ? "Fuel" : "Tank", color: R.catColor("transport"), f: function (e) { return e.category === "transport" && e.sub === "Sprit"; } },
      { k: "transport", label: R.catFor("transport").label, color: R.catColor("transport"), f: function (e) { return e.category === "transport" && e.sub !== "Sprit"; } },
      { k: "unterkunft", label: R.catFor("unterkunft").label, color: R.catColor("unterkunft"), f: function (e) { return e.category === "unterkunft"; } },
      { k: "freizeit", label: R.catFor("freizeit").label, color: R.catColor("freizeit"), f: function (e) { return e.category === "freizeit"; } },
      { k: "essen", label: R.catFor("essen").label, color: R.catColor("essen"), f: function (e) { return e.category === "essen"; } },
      { k: "einkauf", label: R.catFor("einkauf").label, color: R.catColor("einkauf"), f: function (e) { return e.category === "einkauf"; } }
    ];
  }
  function partsOf(list, en) {
    return excelCols(en).map(function (c) { return { c: c, v: list.filter(c.f).reduce(function (a, e) { return a + R.convertExpense(e); }, 0) }; }).filter(function (p) { return p.v > 0; });
  }
  function partsHtml(parts, total, base, sorted) {
    if (sorted) parts = parts.slice().sort(function (a, b) { return b.v - a.v; });
    var bar = total > 0 ? '<div class="day-stack">' + parts.map(function (p) { return '<i style="width:' + (p.v / total * 100) + "%;background:" + p.c.color + (p.c.k === "sprit" ? ";background-image:repeating-linear-gradient(135deg,transparent 0 4px,rgba(255,255,255,.28) 4px 7px)" : "") + '"></i>'; }).join("") + "</div>" : "";
    return bar + '<div class="day-parts">' + parts.map(function (p, ix) {
      return '<div class="day-part' + (sorted && ix === 0 && parts.length > 1 ? " top" : "") + '" style="--tc:' + p.c.color + '"><i style="background:' + p.c.color + '"></i><span class="grow">' + esc(tr(p.c.label)) + "</span><b>" + money(p.v, base) + '</b><small>' + Math.round(p.v / total * 100) + " %</small></div>";
    }).join("") + "</div>";
  }

  // Monat oder Woche im Detail
  function periodRange(p) {
    if (p.type === "month") {
      var d = new Date(p.key + "-01T12:00:00"); d.setMonth(d.getMonth() + 1); d.setDate(0);
      return { from: p.key + "-01", to: window.tcISO(d) };
    }
    return { from: p.key, to: addDays(p.key, 6) };
  }
  function renderPeriod(s) {
    var p = ui.period, en = isEn(), base = s.trip.baseCurrency, rg = periodRange(p), today = R.todayISO();
    var list = s.expenses.filter(function (e) { return isExpense(e) && !e.prepaid && !e.reimbursed && e.date >= rg.from && e.date <= rg.to; });
    var total = list.reduce(function (a, e) { return a + R.convertExpense(e); }, 0);
    // Tage im Zeitraum, begrenzt auf Reisezeit und heute
    var from = s.trip.startDate && s.trip.startDate > rg.from ? s.trip.startDate : rg.from;
    var to = rg.to > today ? today : rg.to;
    var nDays = to >= from ? daysBetween(from, to) + 1 : 0;
    var avg = nDays ? total / nDays : 0;
    var tripAvg = R.computeDerived("all", false).avgPerDay;
    var title = p.type === "month" ? monthName(p.key) : (en ? "Week from " : "Woche ab ") + dDE(p.key, true);
    var head = '<div class="day-head"><button class="board-btn day-nav" data-a="period-step" data-v="-1" aria-label="' + (en ? "Previous" : "Davor") + '">' + icon("back", 20) + "</button>" +
      '<div class="grow"><div class="day-date">' + esc(title) + '</div><div class="day-total">' + money(total, base) + "</div>" +
      '<div class="hint">' + (en ? "Ø " + money(avg, base) + " per day · " + nDays + " days" : "Ø " + money(avg, base) + " pro Tag · " + nDays + " Tage") +
      (tripAvg > 0 && avg > 0 ? ' · <b style="color:' + (avg <= tripAvg ? "var(--good)" : "var(--bad)") + '">' + (avg <= tripAvg ? "▼ " : "▲ ") + Math.abs(Math.round((avg / tripAvg - 1) * 100)) + " % " + (en ? "vs. trip average" : "zum Reiseschnitt") + "</b>" : "") + "</div>" +
      '</div><button class="board-btn day-nav fwd" data-a="period-step" data-v="1" aria-label="' + (en ? "Next" : "Danach") + '">' + icon("back", 20) + "</button></div>";
    if (!list.length) return sheet(p.type === "month" ? (en ? "Month" : "Monat") : (en ? "Week" : "Woche"), head + '<div class="empty" style="padding:22px 8px"><p>' + (en ? "No expenses in this period." : "In diesem Zeitraum keine Ausgaben.") + "</p></div>");
    // Mini-Diagramm: jeder Tag ein Balken (gestapelt), antippbar
    var byDay = {};
    list.forEach(function (e) { var d = byDay[e.date] || (byDay[e.date] = {}); d[e.category] = (d[e.category] || 0) + R.convertExpense(e); });
    var dayKeys = [], dt = rg.from;
    while (dt <= rg.to) { dayKeys.push(dt); dt = addDays(dt, 1); }
    var maxD = Math.max.apply(null, dayKeys.map(function (k) { var c = byDay[k] || {}; return Object.keys(c).reduce(function (a, x) { return a + c[x]; }, 0); }).concat([1]));
    var mini = '<div class="pd-chart' + (dayKeys.length > 10 ? " dense" : "") + '">' + dayKeys.map(function (k) {
      var c = byDay[k] || {}, sum = Object.keys(c).reduce(function (a, x) { return a + c[x]; }, 0);
      var segs = R.CATEGORIES.map(function (cat) { return c[cat.id] ? '<i style="flex:' + c[cat.id].toFixed(2) + " 0 0;background:" + R.catColor(cat.id) + '"></i>' : ""; }).join("");
      return '<button class="pd-day' + (k > today ? " future" : "") + '" data-a="day-detail" data-v="' + k + '" aria-label="' + esc(dDE(k, true) + " " + money(sum, base)) + '">' +
        '<span class="pd-bar" style="height:' + (sum ? Math.max(4, sum / maxD * 100) : 0) + '%">' + segs + "</span>" +
        "<small>" + (p.type === "month" ? Number(k.slice(8, 10)) : esc(tr(WD[weekday(k)]))) + "</small></button>";
    }).join("") + "</div>";
    var top = list.slice().sort(function (a, b) { return R.convertExpense(b) - R.convertExpense(a); }).slice(0, 5);
    var body = head + mini + '<p class="hint" style="margin:2px 2px 12px">' + (en ? "Tap a day for details." : "Tag antippen für Details.") + "</p>" +
      (function () {
        // Gleiche Rechnung wie in der Monatsliste: nach Kategorie (Transport inkl. Tank)
        var byCat = {};
        list.forEach(function (e) { byCat[e.category] = (byCat[e.category] || 0) + R.convertExpense(e); });
        var top = Object.keys(byCat).sort(function (x, y) { return byCat[y] - byCat[x]; })[0];
        if (!top) return "";
        var fuel = top === "transport" ? list.filter(function (e) { return e.category === "transport" && e.sub === "Sprit"; }).reduce(function (x, e) { return x + R.convertExpense(e); }, 0) : 0;
        return '<div class="top-note"><i style="background:' + R.catColor(top) + '"></i><span>' + (en ? "Most money went to " : "Am meisten ging für ") + "<b>" + esc(tr(R.catFor(top).label)) + "</b>" + (en ? "" : " drauf") + " — " + Math.round(byCat[top] / total * 100) + " %" +
          (fuel > 0 ? (en ? " (fuel " : " (davon Tank ") + Math.round(fuel / total * 100) + " %)" : "") + "</span></div>";
      })() +
      partsHtml(partsOf(list, en), total, base, true) +
      '<div class="nt-sec">' + (en ? "Biggest expenses" : "Größte Ausgaben") + "</div>" + '<div class="list">' + top.map(function (e) { return entryRow(e); }).join("") + "</div>";
    return sheet(p.type === "month" ? (en ? "Month" : "Monat") : (en ? "Week" : "Woche"), body);
  }

  function renderDay(s) {
    var date = ui.dayView, base = s.trip.baseCurrency, en = isEn();
    var list = s.expenses.filter(function (e) { return isExpense(e) && e.date === date && !e.prepaid; });
    var total = list.reduce(function (a, e) { return a + R.convertExpense(e); }, 0);
    var parts = partsOf(list, en);
    var lim = dailyLimit(s);
    var head = '<div class="day-head"><button class="board-btn day-nav" data-a="day-step" data-v="-1" aria-label="' + (en ? "Previous day" : "Vortag") + '">' + icon("back", 20) + "</button>" +
      '<div class="grow"><div class="day-date">' + esc(tr(WD_LONG[weekday(date)])) + ", " + dDE(date, true) + '</div><div class="day-total">' + money(total, base) + "</div>" +
      (s.trip.dailyBudget > 0 ? '<div class="hint">' + (total <= s.trip.dailyBudget ? (en ? "Under your daily limit by " : "Unter deinem Tageslimit um ") + money(s.trip.dailyBudget - total, base) : (en ? "Over your daily limit by " : "Über deinem Tageslimit um ") + money(total - s.trip.dailyBudget, base)) + "</div>" : "") +
      '</div><button class="board-btn day-nav fwd" data-a="day-step" data-v="1" aria-label="' + (en ? "Next day" : "Nächster Tag") + '">' + icon("back", 20) + "</button></div>";
    var bar = total > 0 ? '<div class="day-stack">' + parts.map(function (p) { return '<i style="width:' + (p.v / total * 100) + "%;background:" + p.c.color + (p.c.k === "sprit" ? ";background-image:repeating-linear-gradient(135deg,transparent 0 4px,rgba(255,255,255,.28) 4px 7px)" : "") + '"></i>'; }).join("") + "</div>" : "";
    var rows = parts.map(function (p) {
      return '<div class="day-part"><i style="background:' + p.c.color + '"></i><span class="grow">' + esc(tr(p.c.label)) + "</span><b>" + money(p.v, base) + '</b><small>' + Math.round(p.v / total * 100) + " %</small></div>";
    }).join("");
    var body = head + (list.length ? bar + '<div class="day-parts">' + rows + "</div>" +
      '<div class="nt-sec">' + (en ? "Entries" : "Einträge") + " · " + list.length + "</div>" + '<div class="list">' + list.slice().sort(function (a, b) { return R.convertExpense(b) - R.convertExpense(a); }).map(function (e) { return entryRow(e); }).join("") + "</div>"
      : '<div class="empty" style="padding:22px 8px"><p>' + (en ? "No expenses on this day." : "An diesem Tag keine Ausgaben.") + "</p></div>") +
      '<button class="btn ghost sm" data-a="day-add" style="margin-top:12px">' + icon("plus", 18) + " " + (en ? "Add expense for this day" : "Ausgabe für diesen Tag eintragen") + "</button>";
    return sheet(en ? "Day" : "Tag", body);
  }

  /* ----- Extra: Kilometerstand (Auto) ----- */
  function kmOn() { return !!R.getSettings().extraKm; }
  // Tageswerte aus den Ständen: Lücken (Tag ohne Eintrag) werden gleichmäßig verteilt und als geschätzt markiert
  function kmStats(s) {
    var list = R.odoList();
    var res = { list: list, days: [], total: 0, first: null, last: null, perDay: 0, today: 0, warn: {} };
    if (!list.length) return res;
    // pro Tag den höchsten Stand nehmen
    var byDate = {};
    list.forEach(function (o) { if (!byDate[o.date] || o.km > byDate[o.date].km) byDate[o.date] = o; });
    var dates = Object.keys(byDate).sort();
    res.first = byDate[dates[0]]; res.last = byDate[dates[dates.length - 1]];
    var dayKm = {}, est = {};
    for (var i = 1; i < dates.length; i++) {
      var a = byDate[dates[i - 1]], b = byDate[dates[i]], diff = b.km - a.km;
      if (diff < 0) { res.warn[b.id] = a.km; continue; } // kleiner als vorher: Tippfehler oder anderes Auto
      if (diff > 3000) res.warn[b.id] = a.km;
      var gap = daysBetween(a.date, b.date);
      // Große Lücke (> 7 Tage): nicht auf einzelne Tage verteilen — zählt nur zur Summe
      for (var g = gap > 7 ? gap + 1 : 1; g <= gap; g++) {
        var d = addDays(a.date, g);
        dayKm[d] = (dayKm[d] || 0) + diff / gap;
        if (gap > 1) est[d] = true;
      }
      res.total += diff;
    }
    var d0 = addDays(dates[0], 1), today = R.todayISO(), end = dates[dates.length - 1];
    for (var dd = d0; dd <= end; dd = addDays(dd, 1)) res.days.push({ date: dd, km: dayKm[dd] || 0, est: !!est[dd] });
    var span = daysBetween(dates[0], end);
    res.perDay = span > 0 ? res.total / span : 0;
    res.today = byDate[today] && dates.length > 1 ? (dayKm[today] || 0) : 0;
    res.hasToday = !!byDate[today];
    // Spritkosten im selben Zeitraum → Kosten pro km
    var fuel = 0;
    s.expenses.forEach(function (e) { if (isExpense(e) && e.category === "transport" && e.sub === "Sprit" && e.date > dates[0] && e.date <= end) fuel += R.convertExpense(e); });
    res.fuel = fuel;
    res.costKm = res.total > 0 && fuel > 0 ? fuel / res.total : 0;
    return res;
  }
  // 100 verrückte Vergleiche zu den gefahrenen km (gerundete, bekannte Werte; "ca." wo nur ungefähr bekannt)
  // d: Strecke in km · de/en: Text nach "x-mal" · deOf/enOf: nach "Schon x %" · pct: nur in Prozent · pl: "So viel wie x …"
  // v: Geschwindigkeit in km/h → "bräuchte dafür …"
  function F(d, ic, de, en, deOf, enOf, o) { return Object.assign({ km: d, ic: ic, de: de, en: en, deOf: deOf, enOf: enOf }, o || {}); }
  function P(d, ic, de, en) { return { km: d, ic: ic, de: de, en: en, pct: true }; }
  function S(d, ic, de, en) { return { km: d, ic: ic, de: de, en: en, pl: true }; }
  function V(kmh, ic, de, en) { return { kmh: kmh, ic: ic, de: de, en: en }; }
  var KM_FACTS = [
    // Weltall
    P(384400, "🌙", "der Strecke zum Mond", "of the way to the Moon"),
    P(149600000, "☀️", "der Strecke zur Sonne", "of the way to the Sun"),
    P(54600000, "🔴", "der Strecke zum Mars (bei größter Annäherung)", "of the way to Mars (at its closest)"),
    P(38000000, "🟡", "der Strecke zur Venus (bei größter Annäherung, ca.)", "of the way to Venus (at its closest, approx.)"),
    P(1392700, "🌞", "des Sonnendurchmessers", "of the Sun's diameter"),
    P(439264, "🪐", "einer Jupiter-Umrundung (Äquator)", "of a lap around Jupiter (equator)"),
    F(400, "🛰️", "hoch zur ISS", "up to the ISS", "der Strecke hoch zur ISS", "the way up to the ISS"),
    F(540, "🔭", "hoch zum Hubble-Teleskop (ca.)", "up to the Hubble telescope (approx.)", "der Strecke zum Hubble-Teleskop", "the way up to Hubble"),
    F(100, "🚀", "bis zur Grenze des Weltalls (Kármán-Linie)", "up to the edge of space (Kármán line)", "der Strecke ins Weltall", "the way to space"),
    F(35786, "📡", "hoch zu den geostationären Satelliten", "up to geostationary satellites", "der Strecke zu den Fernsehsatelliten", "the way up to TV satellites"),
    F(10921, "🌕", "um den Mond herum", "around the Moon", "einer Mondumrundung", "a lap around the Moon"),
    F(21344, "🟠", "um den Mars herum", "around Mars", "einer Marsumrundung", "a lap around Mars"),
    F(3474, "🌑", "quer durch den Mond", "straight through the Moon", "des Monddurchmessers", "the Moon's diameter"),
    F(12742, "🌐", "quer durch die Erde", "straight through the Earth", "des Erddurchmessers", "the Earth's diameter"),
    // Erde
    F(40075, "🌍", "um die ganze Erde (Äquator)", "around the whole Earth (equator)", "einer Erdumrundung", "a trip around the Earth"),
    F(20004, "🧭", "vom Nordpol zum Südpol", "from the North Pole to the South Pole", "der Strecke Nordpol–Südpol", "the North-to-South-Pole trip"),
    F(20037, "🔄", "bis ans andere Ende der Welt (halber Erdumfang)", "to the other side of the world (half the Earth)", "des Wegs ans andere Ende der Welt", "the way to the other side of the world"),
    F(18200, "✈️", "Frankfurt–Auckland (Luftlinie, ca.)", "Frankfurt–Auckland as the crow flies (approx.)", "der Luftlinie Frankfurt–Auckland", "Frankfurt–Auckland as the crow flies"),
    F(15300, "🛫", "den längsten Linienflug (Singapur–New York, ca.)", "the longest scheduled flight (Singapore–New York, approx.)", "des längsten Linienflugs der Welt", "the world's longest scheduled flight"),
    F(2160, "🦘", "Auckland–Sydney (Luftlinie, ca.)", "Auckland–Sydney as the crow flies (approx.)", "der Strecke Auckland–Sydney", "Auckland–Sydney"),
    F(30000, "🌎", "die Panamericana (ca.)", "the Pan-American Highway (approx.)", "der Panamericana", "the Pan-American Highway"),
    F(9289, "🚂", "mit der Transsib (Moskau–Wladiwostok)", "on the Trans-Siberian (Moscow–Vladivostok)", "der Transsibirischen Eisenbahn", "the Trans-Siberian Railway"),
    F(3940, "🛣️", "die Route 66", "Route 66", "der Route 66", "Route 66"),
    F(4500, "🇺🇸", "New York–Los Angeles (Straße, ca.)", "New York–Los Angeles by road (approx.)", "der Fahrt New York–Los Angeles", "the New York–LA drive"),
    F(7821, "🍁", "den Trans-Canada Highway", "the Trans-Canada Highway", "des Trans-Canada Highways", "the Trans-Canada Highway"),
    F(14500, "🐨", "einmal rund um Australien (Highway 1, ca.)", "around Australia on Highway 1 (approx.)", "einer Australien-Umrundung", "a lap around Australia"),
    F(8850, "🐉", "die Chinesische Mauer (Ming-Zeit) entlang", "along the Great Wall of China (Ming era)", "der Chinesischen Mauer", "the Great Wall of China"),
    F(6650, "🐊", "den Nil entlang (ca.)", "along the Nile (approx.)", "des Nils", "the Nile"),
    F(6400, "🦜", "den Amazonas entlang (ca.)", "along the Amazon (approx.)", "des Amazonas", "the Amazon"),
    F(2300, "🐠", "das Great Barrier Reef entlang (ca.)", "along the Great Barrier Reef (approx.)", "des Great Barrier Reefs", "the Great Barrier Reef"),
    F(446, "🏜️", "durch den Grand Canyon", "through the Grand Canyon", "des Grand Canyons", "the Grand Canyon"),
    F(4800, "🐪", "quer durch die Sahara (ca.)", "across the Sahara (approx.)", "einer Sahara-Durchquerung", "a Sahara crossing"),
    F(636, "🧊", "den Baikalsee entlang", "along Lake Baikal", "des Baikalsees", "Lake Baikal"),
    F(82, "🚢", "durch den Panamakanal", "through the Panama Canal", "des Panamakanals", "the Panama Canal"),
    F(193, "⚓", "durch den Suezkanal", "through the Suez Canal", "des Suezkanals", "the Suez Canal"),
    F(3500, "🏔️", "den Appalachian Trail (ca.)", "the Appalachian Trail (approx.)", "des Appalachian Trails", "the Appalachian Trail"),
    F(4265, "🌲", "den Pacific Crest Trail", "the Pacific Crest Trail", "des Pacific Crest Trails", "the Pacific Crest Trail"),
    F(4800, "🚴", "das Race Across America (ca.)", "the Race Across America (approx.)", "des Race Across America", "the Race Across America"),
    // Deutschland & Europa
    F(190, "🚗", "Leipzig–Berlin (Autobahn, ca.)", "Leipzig–Berlin by motorway (approx.)", "der Strecke Leipzig–Berlin", "Leipzig–Berlin"),
    F(155, "🧱", "die komplette Berliner Mauer entlang", "along the entire Berlin Wall", "der Berliner Mauer", "the Berlin Wall"),
    F(780, "🥨", "Hamburg–München (Autobahn, ca.)", "Hamburg–Munich by motorway (approx.)", "der Strecke Hamburg–München", "Hamburg–Munich"),
    F(1050, "🥐", "Berlin–Paris (Straße, ca.)", "Berlin–Paris by road (approx.)", "der Strecke Berlin–Paris", "Berlin–Paris"),
    F(13200, "🇩🇪", "das komplette deutsche Autobahnnetz (ca.)", "the entire German autobahn network (approx.)", "des deutschen Autobahnnetzes", "the German autobahn network"),
    F(1233, "🌊", "den ganzen Rhein entlang", "along the whole Rhine", "des Rheins", "the Rhine"),
    F(2857, "🎻", "die ganze Donau entlang", "along the whole Danube", "der Donau", "the Danube"),
    F(1094, "🏞️", "die ganze Elbe entlang", "along the whole Elbe", "der Elbe", "the Elbe"),
    F(346, "🎡", "die Themse entlang", "along the Thames", "der Themse", "the Thames"),
    F(777, "🗼", "die Seine entlang", "along the Seine", "der Seine", "the Seine"),
    F(273, "⛵", "einmal um den Bodensee (ca.)", "around Lake Constance (approx.)", "einer Bodensee-Runde", "a lap of Lake Constance"),
    F(37, "🦕", "den Loch Ness entlang", "along Loch Ness", "des Loch Ness", "Loch Ness"),
    F(800, "🐚", "den Jakobsweg (Camino Francés, ca.)", "the Camino de Santiago (Camino Francés, approx.)", "des Jakobswegs", "the Camino de Santiago"),
    F(3500, "🚵", "die Tour de France (ca.)", "the Tour de France (approx.)", "der Tour de France", "the Tour de France"),
    F(50.45, "🚄", "durch den Eurotunnel", "through the Channel Tunnel", "des Eurotunnels", "the Channel Tunnel"),
    F(57.1, "🚇", "durch den Gotthard-Basistunnel", "through the Gotthard Base Tunnel", "des Gotthard-Basistunnels", "the Gotthard Base Tunnel"),
    F(33.8, "🏊", "durch den Ärmelkanal geschwommen", "swum across the English Channel", "einer Ärmelkanal-Durchquerung", "an English Channel swim"),
    F(14, "🌉", "über die Straße von Gibraltar", "across the Strait of Gibraltar", "der Straße von Gibraltar", "the Strait of Gibraltar"),
    F(31, "🕌", "den Bosporus entlang", "along the Bosphorus", "des Bosporus", "the Bosphorus"),
    F(7.845, "🌁", "über die Øresundbrücke", "across the Øresund Bridge", "der Øresundbrücke", "the Øresund Bridge"),
    F(55, "🌏", "über die Hongkong-Zhuhai-Macau-Brücke", "across the Hong Kong–Zhuhai–Macau Bridge", "der Hongkong-Zhuhai-Macau-Brücke", "the HK–Zhuhai–Macau Bridge"),
    F(2.737, "🌉", "über die Golden Gate Bridge", "across the Golden Gate Bridge", "der Golden Gate Bridge", "the Golden Gate Bridge"),
    // Neuseeland
    F(2033, "🇳🇿", "ganz Neuseeland auf dem State Highway 1 (Cape Reinga–Bluff)", "all of New Zealand on State Highway 1 (Cape Reinga–Bluff)", "ganz Neuseeland auf dem SH1 (Cape Reinga–Bluff)", "all of NZ on SH1 (Cape Reinga–Bluff)"),
    F(92, "⛴️", "mit der Fähre Wellington–Picton", "on the Wellington–Picton ferry", "der Fähre Wellington–Picton", "the Wellington–Picton ferry"),
    F(118, "🏔️", "die Milford Road (Te Anau–Milford Sound)", "the Milford Road (Te Anau–Milford Sound)", "der Milford Road", "the Milford Road"),
    F(3000, "🥾", "den Te Araroa (ganz Neuseeland zu Fuß, ca.)", "the Te Araroa (all of NZ on foot, approx.)", "des Te Araroa (ganz Neuseeland zu Fuß)", "the Te Araroa (all of NZ on foot)"),
    F(19.4, "🌋", "das Tongariro Alpine Crossing", "the Tongariro Alpine Crossing", "des Tongariro Alpine Crossing", "the Tongariro Alpine Crossing"),
    F(53.5, "🌿", "den Milford Track", "the Milford Track", "des Milford Tracks", "the Milford Track"),
    F(60, "🏖️", "den Abel Tasman Coast Track", "the Abel Tasman Coast Track", "des Abel Tasman Coast Tracks", "the Abel Tasman Coast Track"),
    F(32, "🏕️", "den Routeburn Track", "the Routeburn Track", "des Routeburn Tracks", "the Routeburn Track"),
    F(60, "⛰️", "den Kepler Track", "the Kepler Track", "des Kepler Tracks", "the Kepler Track"),
    F(425, "🛶", "den ganzen Waikato River (längster Fluss Neuseelands)", "along the whole Waikato River (NZ's longest)", "des Waikato River", "the Waikato River"),
    F(193, "🎣", "einmal um den Lake Taupō (ca.)", "around Lake Taupō (approx.)", "einer Runde um den Lake Taupō", "a lap of Lake Taupō"),
    F(88, "🏝️", "den Ninety Mile Beach (eigentlich nur ca. 88 km)", "Ninety Mile Beach (actually only about 88 km)", "des Ninety Mile Beach", "Ninety Mile Beach"),
    F(640, "🏙️", "Auckland–Wellington (Straße, ca.)", "Auckland–Wellington by road (approx.)", "der Strecke Auckland–Wellington", "Auckland–Wellington"),
    F(480, "🗺️", "Christchurch–Queenstown (Straße, ca.)", "Christchurch–Queenstown by road (approx.)", "der Strecke Christchurch–Queenstown", "Christchurch–Queenstown"),
    F(223, "🚞", "mit dem TranzAlpine (Christchurch–Greymouth)", "on the TranzAlpine (Christchurch–Greymouth)", "des TranzAlpine", "the TranzAlpine"),
    F(681, "🚆", "mit dem Northern Explorer (Auckland–Wellington)", "on the Northern Explorer (Auckland–Wellington)", "des Northern Explorer", "the Northern Explorer"),
    F(15000, "🌊", "die ganze Küste Neuseelands entlang (ca.)", "along NZ's entire coastline (approx.)", "der Küste Neuseelands", "NZ's coastline"),
    F(25000, "🐑", "alle Schafe Neuseelands hintereinander (ca. 25 Mio. × 1 m)", "all of NZ's sheep nose to tail (approx. 25 million × 1 m)", "aller Schafe Neuseelands hintereinander", "all of NZ's sheep in a row"),
    F(7950, "🤝", "alle Neuseeländer Hand in Hand (ca. 5,3 Mio. × 1,5 m)", "all New Zealanders holding hands (approx. 5.3 million × 1.5 m)", "aller Neuseeländer Hand in Hand", "all Kiwis holding hands"),
    // Gestapelt / hintereinander
    S(8.849, "⛰️", "Mount Everests übereinander gestapelt", "Mount Everests stacked on top of each other"),
    S(3.724, "🗻", "Aoraki / Mount Cooks übereinander gestapelt", "Aoraki / Mount Cooks stacked up"),
    S(4.806, "🏔️", "Mont Blancs übereinander", "Mont Blancs stacked up"),
    S(2.962, "🇩🇪", "Zugspitzen übereinander", "Zugspitzes stacked up"),
    S(5.895, "🦒", "Kilimandscharos übereinander", "Kilimanjaros stacked up"),
    S(10.935, "🌊", "Tauchgänge bis zum tiefsten Punkt des Meeres (Marianengraben)", "dives to the deepest point of the ocean (Mariana Trench)"),
    S(0.828, "🏙️", "Burj Khalifas übereinander", "Burj Khalifas stacked up"),
    S(0.328, "🗼", "Sky Towers (Auckland) übereinander", "Sky Towers (Auckland) stacked up"),
    S(0.368, "📺", "Berliner Fernsehtürme übereinander", "Berlin TV Towers stacked up"),
    S(0.33, "🗼", "Eiffeltürme übereinander", "Eiffel Towers stacked up"),
    S(0.157, "⛪", "Kölner Dome übereinander", "Cologne Cathedrals stacked up"),
    S(1.02, "🌉", "Auckland Harbour Bridges hintereinander", "Auckland Harbour Bridges end to end"),
    S(0.105, "⚽", "Fußballfelder hintereinander", "football pitches end to end"),
    S(0.043, "🪂", "Kawarau-Bungy-Sprünge (43 m) übereinander", "Kawarau bungy jumps (43 m) stacked up"),
    S(42.195, "🏃", "Marathons", "marathons"),
    S(21.0975, "👟", "Halbmarathons", "half marathons"),
    S(226, "🏊", "Ironman-Triathlons", "Ironman triathlons"),
    S(246, "🏛️", "Spartathlons (Athen–Sparta)", "Spartathlons (Athens–Sparta)"),
    // ---- Weitere Berge & Bauwerke (gestapelt)
    S(4.478, "🏔️", "Matterhörner übereinander", "Matterhorns stacked up"),
    S(8.611, "🧗", "K2s übereinander", "K2s stacked up"),
    S(6.961, "🦙", "Aconcaguas übereinander", "Aconcaguas stacked up"),
    S(6.190, "🐻", "Denalis übereinander", "Denalis stacked up"),
    S(3.776, "🗾", "Fujis übereinander", "Mount Fujis stacked up"),
    S(3.798, "🇦🇹", "Großglockner übereinander", "Grossglockners stacked up"),
    S(1.141, "🧙", "Brocken übereinander", "Brockens (Harz) stacked up"),
    S(1.345, "🏴", "Ben Nevis übereinander", "Ben Nevises stacked up"),
    S(2.228, "🦘", "Mount Kosciuszkos übereinander", "Mount Kosciuszkos stacked up"),
    S(2.518, "🌋", "Taranakis übereinander", "Mount Taranakis stacked up"),
    S(2.797, "🌋", "Ruapehus übereinander", "Mount Ruapehus stacked up"),
    S(2.291, "🗻", "Ngauruhoes (Schicksalsberg) übereinander", "Ngauruhoes (Mount Doom) stacked up"),
    S(1.281, "🌋", "Vesuve übereinander", "Vesuviuses stacked up"),
    S(1.085, "🦓", "Tafelberge übereinander", "Table Mountains stacked up"),
    S(12.262, "🕳️", "Kola-Bohrlöcher (tiefstes Loch der Welt) übereinander", "Kola boreholes (deepest hole on Earth) stacked up"),
    S(0.443, "🏢", "Empire State Buildings übereinander", "Empire State Buildings stacked up"),
    S(0.632, "🏙️", "Shanghai Towers übereinander", "Shanghai Towers stacked up"),
    S(0.634, "🗼", "Tokyo Skytrees übereinander", "Tokyo Skytrees stacked up"),
    S(0.553, "🍁", "CN Towers übereinander", "CN Towers stacked up"),
    S(0.508, "🏯", "Taipei 101s übereinander", "Taipei 101s stacked up"),
    S(0.541, "🗽", "One World Trade Center übereinander", "One World Trade Centers stacked up"),
    S(0.452, "🏙️", "Petronas Towers übereinander", "Petronas Towers stacked up"),
    S(0.184, "🛸", "Space Needles übereinander", "Space Needles stacked up"),
    S(0.096, "🕰️", "Big Bens übereinander", "Big Bens stacked up"),
    S(0.093, "🗽", "Freiheitsstatuen (mit Sockel) übereinander", "Statues of Liberty (with pedestal) stacked up"),
    S(0.056, "🍕", "schiefe Türme von Pisa übereinander", "Leaning Towers of Pisa stacked up"),
    S(0.139, "🏜️", "Cheops-Pyramiden übereinander", "Great Pyramids of Giza stacked up"),
    S(0.1615, "⛪", "Ulmer Münster übereinander", "Ulm Minsters stacked up"),
    S(0.110, "🎼", "Elbphilharmonien übereinander", "Elbphilharmonies stacked up"),
    S(0.259, "🏦", "Commerzbank-Towers übereinander", "Commerzbank Towers stacked up"),
    S(0.065, "🎭", "Sydney Opera Houses übereinander", "Sydney Opera Houses stacked up"),
    // ---- Brücken, Tunnel, Rennstrecken (hintereinander / Runden)
    S(3.911, "🌉", "Akashi-Kaikyō-Brücken hintereinander", "Akashi Kaikyō Bridges end to end"),
    S(1.834, "🌉", "Brooklyn Bridges hintereinander", "Brooklyn Bridges end to end"),
    S(0.244, "🇬🇧", "Tower Bridges hintereinander", "Tower Bridges end to end"),
    S(3.618, "⚓", "Köhlbrandbrücken hintereinander", "Köhlbrand Bridges end to end"),
    S(2.46, "🌫️", "Viaducs de Millau hintereinander", "Millau Viaducts end to end"),
    S(2.831, "🌉", "Rügenbrücken hintereinander", "Rügen Bridges end to end"),
    S(1.149, "🦘", "Sydney Harbour Bridges hintereinander", "Sydney Harbour Bridges end to end"),
    S(53.85, "🚅", "Fahrten durch den Seikan-Tunnel", "trips through the Seikan Tunnel"),
    S(24.5, "🇳🇴", "Fahrten durch den Lærdalstunnel", "trips through the Lærdal Tunnel"),
    S(34.6, "🚇", "Fahrten durch den Lötschberg-Basistunnel", "trips through the Lötschberg Base Tunnel"),
    S(1.27, "🏔️", "Fahrten durch den Homer Tunnel (Milford Road)", "trips through the Homer Tunnel (Milford Road)"),
    S(8.85, "🚂", "Fahrten durch den Kaimai-Tunnel", "trips through the Kaimai Tunnel"),
    S(3.337, "🏎️", "Formel-1-Runden in Monaco", "Formula 1 laps of Monaco"),
    S(20.832, "🏁", "Runden auf der Nürburgring-Nordschleife", "laps of the Nürburgring Nordschleife"),
    S(13.626, "🏎️", "Runden in Le Mans", "laps of Le Mans"),
    S(804.7, "🏁", "Indy-500-Rennen", "Indy 500 races"),
    S(0.4, "🏟️", "Stadionrunden (400 m)", "stadium laps (400 m)"),
    S(0.1, "🥇", "100-Meter-Läufe", "100-metre sprints"),
    S(0.05, "🏊", "Bahnen im 50-m-Becken", "lengths of a 50 m pool"),
    S(51.5, "🏅", "olympische Triathlons", "Olympic triathlons"),
    S(90, "⛷️", "Wasaläufe", "Vasaloppets"),
    S(89, "🇿🇦", "Comrades-Marathons (ca.)", "Comrades Marathons (approx.)"),
    S(171, "🏔️", "Ultra-Trails du Mont-Blanc (ca.)", "Ultra-Trails du Mont-Blanc (approx.)"),
    S(3400, "🇮🇹", "Giros d'Italia (ca.)", "Giros d'Italia (approx.)"),
    // ---- Flüsse & Wege
    F(4350, "🛶", "den Mekong entlang (ca.)", "along the Mekong (approx.)", "des Mekong", "the Mekong"),
    F(6300, "🐼", "den Jangtse entlang (ca.)", "along the Yangtze (approx.)", "des Jangtse", "the Yangtze"),
    F(3766, "🎺", "den Mississippi entlang (ca.)", "along the Mississippi (approx.)", "des Mississippi", "the Mississippi"),
    F(3530, "🪆", "die Wolga entlang", "along the Volga", "der Wolga", "the Volga"),
    F(2525, "🙏", "den Ganges entlang", "along the Ganges", "des Ganges", "the Ganges"),
    F(527, "🍎", "den Main entlang", "along the Main", "des Mains", "the Main"),
    F(544, "🍇", "die Mosel entlang", "along the Moselle", "der Mosel", "the Moselle"),
    F(452, "🐀", "die Weser entlang", "along the Weser", "der Weser", "the Weser"),
    F(362, "🏰", "den Neckar entlang", "along the Neckar", "des Neckars", "the Neckar"),
    F(400, "🐻", "die Spree entlang (ca.)", "along the Spree (approx.)", "der Spree", "the Spree"),
    F(338, "💧", "den Clutha River entlang", "along the Clutha River", "des Clutha River", "the Clutha River"),
    F(290, "🛶", "den Whanganui River entlang", "along the Whanganui River", "des Whanganui River", "the Whanganui River"),
    F(440, "🦌", "den Kungsleden (ca.)", "the Kungsleden (approx.)", "des Kungsleden", "the Kungsleden"),
    F(154, "🏴", "den West Highland Way", "the West Highland Way", "des West Highland Way", "the West Highland Way"),
    F(170, "🌲", "den Rennsteig (ca.)", "the Rennsteig (approx.)", "des Rennsteigs", "the Rennsteig"),
    F(78.4, "🥝", "den Heaphy Track", "the Heaphy Track", "des Heaphy Tracks", "the Heaphy Track"),
    F(32, "🐧", "den Rakiura Track", "the Rakiura Track", "des Rakiura Tracks", "the Rakiura Track"),
    F(145, "🛶", "die Whanganui Journey (Kanu)", "the Whanganui Journey (canoe)", "der Whanganui Journey", "the Whanganui Journey"),
    F(46, "🌊", "den Lake Waikaremoana Track", "the Lake Waikaremoana Track", "des Lake Waikaremoana Tracks", "the Lake Waikaremoana Track"),
    F(55, "🌴", "den Paparoa Track", "the Paparoa Track", "des Paparoa Tracks", "the Paparoa Track"),
    F(61, "🦭", "den Hump Ridge Track", "the Hump Ridge Track", "des Hump Ridge Tracks", "the Hump Ridge Track"),
    // ---- Traumstraßen & Züge
    F(243, "🏄", "die Great Ocean Road", "the Great Ocean Road", "der Great Ocean Road", "the Great Ocean Road"),
    F(8.3, "🌊", "die Atlantikstraße in Norwegen", "Norway's Atlantic Road", "der Atlantikstraße", "the Atlantic Road"),
    F(460, "🏰", "die Romantische Straße (ca.)", "the Romantic Road (approx.)", "der Romantischen Straße", "the Romantic Road"),
    F(450, "🏔️", "die Deutsche Alpenstraße (ca.)", "the German Alpine Road (approx.)", "der Deutschen Alpenstraße", "the German Alpine Road"),
    F(1322, "🇮🇸", "die Ringstraße um Island", "Iceland's Ring Road", "der Ringstraße um Island", "Iceland's Ring Road"),
    F(1300, "🏔️", "den Karakorum Highway (ca.)", "the Karakoram Highway (approx.)", "des Karakorum Highways", "the Karakoram Highway"),
    F(182, "🌴", "den Overseas Highway nach Key West", "the Overseas Highway to Key West", "des Overseas Highways", "the Overseas Highway"),
    F(1055, "🌅", "den Pacific Coast Highway (ca.)", "the Pacific Coast Highway (approx.)", "des Pacific Coast Highways", "the Pacific Coast Highway"),
    F(2834, "🏜️", "den Stuart Highway durchs Outback", "the Stuart Highway through the Outback", "des Stuart Highways", "the Stuart Highway"),
    F(2232, "🐻", "den Alaska Highway (ca.)", "the Alaska Highway (approx.)", "des Alaska Highways", "the Alaska Highway"),
    F(291, "🚞", "mit dem Glacier Express", "on the Glacier Express", "des Glacier Express", "the Glacier Express"),
    F(122, "🚃", "mit dem Bernina Express", "on the Bernina Express", "des Bernina Express", "the Bernina Express"),
    F(515, "🚄", "mit dem Shinkansen Tokio–Osaka", "on the Shinkansen Tokyo–Osaka", "der Shinkansen-Strecke Tokio–Osaka", "the Tokyo–Osaka Shinkansen"),
    F(492, "🚆", "mit dem Eurostar London–Paris (ca.)", "on the Eurostar London–Paris (approx.)", "der Eurostar-Strecke", "the Eurostar line"),
    // ---- Städte (Straße bzw. Luftlinie, ca.)
    F(585, "🍺", "München–Berlin (Autobahn, ca.)", "Munich–Berlin by motorway (approx.)", "der Strecke München–Berlin", "Munich–Berlin"),
    F(575, "⛪", "Köln–Berlin (Autobahn, ca.)", "Cologne–Berlin by motorway (approx.)", "der Strecke Köln–Berlin", "Cologne–Berlin"),
    F(290, "⚓", "Hamburg–Berlin (Autobahn, ca.)", "Hamburg–Berlin by motorway (approx.)", "der Strecke Hamburg–Berlin", "Hamburg–Berlin"),
    F(395, "💶", "Frankfurt–München (Autobahn, ca.)", "Frankfurt–Munich by motorway (approx.)", "der Strecke Frankfurt–München", "Frankfurt–Munich"),
    F(110, "🎻", "Dresden–Leipzig (Autobahn, ca.)", "Dresden–Leipzig by motorway (approx.)", "der Strecke Dresden–Leipzig", "Dresden–Leipzig"),
    F(230, "🚙", "Stuttgart–München (Autobahn, ca.)", "Stuttgart–Munich by motorway (approx.)", "der Strecke Stuttgart–München", "Stuttgart–Munich"),
    F(6385, "🗽", "Berlin–New York (Luftlinie, ca.)", "Berlin–New York as the crow flies (approx.)", "der Luftlinie Berlin–New York", "Berlin–New York"),
    F(10260, "🦁", "Frankfurt–Singapur (Luftlinie, ca.)", "Frankfurt–Singapore as the crow flies (approx.)", "der Luftlinie Frankfurt–Singapur", "Frankfurt–Singapore"),
    F(10480, "🎬", "Auckland–Los Angeles (Luftlinie, ca.)", "Auckland–Los Angeles as the crow flies (approx.)", "der Luftlinie Auckland–Los Angeles", "Auckland–LA"),
    F(5570, "☕", "London–New York (Luftlinie, ca.)", "London–New York as the crow flies (approx.)", "der Luftlinie London–New York", "London–New York"),
    F(3290, "🏖️", "Sydney–Perth (Luftlinie, ca.)", "Sydney–Perth as the crow flies (approx.)", "der Luftlinie Sydney–Perth", "Sydney–Perth"),
    F(760, "🛩️", "Auckland–Christchurch (Luftlinie, ca.)", "Auckland–Christchurch as the crow flies (approx.)", "der Luftlinie Auckland–Christchurch", "Auckland–Christchurch"),
    F(230, "♨️", "Auckland–Rotorua (Straße, ca.)", "Auckland–Rotorua by road (approx.)", "der Strecke Auckland–Rotorua", "Auckland–Rotorua"),
    F(320, "🍷", "Wellington–Napier (Straße, ca.)", "Wellington–Napier by road (approx.)", "der Strecke Wellington–Napier", "Wellington–Napier"),
    F(170, "🚐", "Queenstown–Te Anau (Straße, ca.)", "Queenstown–Te Anau by road (approx.)", "der Strecke Queenstown–Te Anau", "Queenstown–Te Anau"),
    F(180, "🐋", "Christchurch–Kaikōura (Straße, ca.)", "Christchurch–Kaikōura by road (approx.)", "der Strecke Christchurch–Kaikōura", "Christchurch–Kaikōura"),
    F(110, "🍺", "Picton–Nelson (Straße, ca.)", "Picton–Nelson by road (approx.)", "der Strecke Picton–Nelson", "Picton–Nelson"),
    F(285, "🧊", "Franz Josef–Wanaka (Straße, ca.)", "Franz Josef–Wanaka by road (approx.)", "der Strecke Franz Josef–Wanaka", "Franz Josef–Wanaka"),
    F(100000, "🩸", "alle Blutgefäße eines Menschen hintereinander (ca.)", "all blood vessels of one human end to end (approx.)", "aller Blutgefäße eines Menschen", "all of a human's blood vessels"),
    P(4500000000, "🔵", "der Strecke zum Neptun (ca.)", "of the way to Neptune (approx.)"),
    P(5900000000, "🧊", "der Strecke zum Pluto (ca.)", "of the way to Pluto (approx.)"),
    P(628000000, "🟤", "der Strecke zum Jupiter (bei größter Annäherung, ca.)", "of the way to Jupiter (at its closest, approx.)"),
    P(4879 * Math.PI, "☿️", "einer Merkur-Umrundung", "of a lap around Mercury"),
    // ---- Weitere Geschwindigkeiten
    V(0.24, "🦥", "Ein Faultier (ca. 0,24 km/h) bräuchte", "A sloth (approx. 0.24 km/h) would need"),
    V(0.3, "🐢", "Eine Riesenschildkröte (ca. 0,3 km/h) bräuchte", "A giant tortoise (approx. 0.3 km/h) would need"),
    V(37.6, "⚡", "Usain Bolt (Ø 37,6 km/h bei seinem 100-m-Weltrekord) bräuchte", "Usain Bolt (avg 37.6 km/h in his 100 m record) would need"),
    V(50, "🐎", "Ein Pferd im Galopp (ca. 50 km/h) bräuchte", "A galloping horse (approx. 50 km/h) would need"),
    V(70, "🦤", "Ein Strauß (ca. 70 km/h) bräuchte", "An ostrich (approx. 70 km/h) would need"),
    V(320, "🦅", "Ein Wanderfalke im Sturzflug (ca. 320 km/h) bräuchte", "A diving peregrine falcon (approx. 320 km/h) would need"),
    V(25, "🐝", "Eine Biene (ca. 25 km/h) bräuchte", "A bee (approx. 25 km/h) would need"),
    V(10, "🐧", "Ein schwimmender Pinguin (ca. 10 km/h) bräuchte", "A swimming penguin (approx. 10 km/h) would need"),
    V(55, "🦘", "Ein Känguru (ca. 55 km/h) bräuchte", "A kangaroo (approx. 55 km/h) would need"),
    V(65, "🐕", "Ein Windhund (ca. 65 km/h) bräuchte", "A greyhound (approx. 65 km/h) would need"),
    V(25, "🐘", "Ein Elefant (ca. 25 km/h) bräuchte", "An elephant (approx. 25 km/h) would need"),
    V(320, "🚄", "Ein Shinkansen (320 km/h) bräuchte", "A Shinkansen (320 km/h) would need"),
    V(300, "🚅", "Ein ICE (300 km/h) bräuchte", "An ICE train (300 km/h) would need"),
    V(900, "✈️", "Ein Verkehrsflugzeug (ca. 900 km/h) bräuchte", "An airliner (approx. 900 km/h) would need"),
    V(37, "⛴️", "Die Interislander-Fähre (ca. 20 Knoten) bräuchte", "The Interislander ferry (approx. 20 knots) would need"),
    V(20, "🛴", "Ein E-Scooter (20 km/h) bräuchte", "An e-scooter (20 km/h) would need"),
    V(61000, "🛰️", "Die Raumsonde Voyager 1 (ca. 61.000 km/h) bräuchte", "Voyager 1 (approx. 61,000 km/h) would need"),
    V(690000, "☀️", "Die Parker Solar Probe (Rekord, ca. 690.000 km/h) bräuchte", "The Parker Solar Probe (record, approx. 690,000 km/h) would need"),
    V(107000, "🌍", "Die Erde auf ihrer Bahn um die Sonne (ca. 107.000 km/h) bräuchte", "The Earth orbiting the Sun (approx. 107,000 km/h) would need"),
    V(1670, "🔄", "Die Erddrehung am Äquator (ca. 1.670 km/h) bräuchte", "The Earth's spin at the equator (approx. 1,670 km/h) would need"),
    V(5400, "🐳", "Schall unter Wasser (ca. 5.400 km/h) bräuchte", "Sound under water (approx. 5,400 km/h) would need"),
    V(0.000000004, "💅", "Deine Fingernägel (ca. 3,5 cm pro Jahr) bräuchten", "Your fingernails (approx. 3.5 cm a year) would need"),
    V(0.0000000029, "🌊", "Der Atlantik, der sich ca. 2,5 cm pro Jahr verbreitert, bräuchte", "The Atlantic, widening about 2.5 cm a year, would need"),
    V(0.0000417, "🎋", "Bambus (wächst bis zu ca. 1 m am Tag) bräuchte", "Bamboo (grows up to about 1 m a day) would need"),
    // Geschwindigkeiten: "… bräuchte dafür …"
    V(5, "🚶", "Zu Fuß (5 km/h, ohne Pause) bräuchtest du", "On foot (5 km/h, non-stop) you'd need"),
    V(20, "🚲", "Mit dem Fahrrad (20 km/h) bräuchtest du", "By bike (20 km/h) you'd need"),
    V(0.05, "🐌", "Eine Schnecke bräuchte", "A snail would need"),
    V(110, "🐆", "Ein Gepard im Vollsprint (ca. 110 km/h) bräuchte", "A cheetah at full sprint (approx. 110 km/h) would need"),
    V(1235, "🔊", "Der Schall bräuchte", "Sound would need"),
    V(2180, "🛩️", "Die Concorde bräuchte", "Concorde would need"),
    V(27600, "🛰️", "Die ISS bräuchte", "The ISS would need"),
    V(1079252849, "⚡", "Das Licht bräuchte", "Light would need"),
    V(0.0000000057, "🌏", "Die Pazifische Platte (ca. 5 cm pro Jahr) bräuchte", "The Pacific Plate (approx. 5 cm a year) would need"),
    V(0.0000000171, "💇", "Deine Haare (ca. 15 cm pro Jahr) bräuchten", "Your hair (approx. 15 cm a year) would need")
  ];
  function kmDur(hours, en) {
    function n(v, d) { return v.toLocaleString(en ? "en-NZ" : "de-DE", { maximumFractionDigits: d }); }
    var s = hours * 3600;
    if (s < 1) return n(s * 1000, s * 1000 < 10 ? 2 : 0) + (en ? " milliseconds" : " Millisekunden");
    if (s < 60) return n(s, s < 10 ? 1 : 0) + (en ? " seconds" : " Sekunden");
    if (hours < 1) return n(s / 60, 0) + (en ? " minutes" : " Minuten");
    if (hours < 48) return n(hours, hours < 10 ? 1 : 0) + (en ? " hours" : " Stunden");
    var days = hours / 24;
    if (days < 730) return n(days, 0) + (en ? " days" : " Tage");
    var years = days / 365.25;
    if (years < 1e6) return n(years, 0) + (en ? " years" : " Jahre");
    if (years < 1e9) return n(years / 1e6, 1) + (en ? " million years" : " Millionen Jahre");
    return n(years / 1e9, 1) + (en ? " billion years" : " Milliarden Jahre");
  }
  function kmFits(f, total) {
    if (!(total > 0)) return false;
    if (f.kmh) return total >= 1;
    var r = total / f.km;
    if (f.pct) return r >= 0.00001 && r < 1;
    if (f.pl) return r >= 1 && r <= 1000000;
    return r >= 0.3 && r <= 2000;
  }
  function kmFactText(f, total) {
    var en = isEn();
    function n(v, d) { return v.toLocaleString(en ? "en-NZ" : "de-DE", { maximumFractionDigits: d, minimumFractionDigits: 0 }); }
    if (f.kmh) return f.ic + " " + (en ? f.en : f.de) + " " + kmDur(total / f.kmh, en) + (en ? "." : " dafür.");
    var r = total / f.km;
    if (f.pct) { var p = r * 100; return f.ic + " " + n(p, p < 0.01 ? 4 : p < 1 ? 3 : 1) + " % " + (en ? f.en : f.de); }
    if (f.pl) return f.ic + " " + (en ? "Like " : "So viel wie ") + n(r, r < 10 ? 1 : 0) + " " + (en ? f.en : f.de);
    return f.ic + " " + (r < 1 ? (en ? "Already " + n(r * 100, 0) + " % of " + (f.enOf || f.en) : "Schon " + n(r * 100, 0) + " % " + (f.deOf || f.de))
      : n(r, r < 10 ? 1 : 0) + (en ? " times " : "-mal ") + (en ? f.en : f.de));
  }
  // Vier Blickwinkel: seine km seit dem ersten Stand, der ganze Tacho, Ø pro Tag, dieser Monat
  function kmViews(k) {
    var en = isEn(), v = [];
    // Überschrift immer mit der Zahl dahinter, z. B. "Diese Woche (412 km):"
    function L(t, km) { return t + " (" + kmFmt(km) + "):"; }
    if (k.total > 0) v.push({ id: "a", km: k.total, label: L((en ? "You since " : "Du seit ") + dDE(k.first.date), k.total) });
    if (k.last && k.last.km > 0) v.push({ id: "b", km: k.last.km, label: L(en ? "Your car in total, odometer" : "Dein Auto insgesamt, Tacho", k.last.km) });
    if (k.perDay > 0) v.push({ id: "c", km: k.perDay, label: L(en ? "Every day on average" : "Jeden Tag im Schnitt", k.perDay) });
    var mo = R.todayISO().slice(0, 7), mkm = 0;
    k.days.forEach(function (d) { if (d.date.slice(0, 7) === mo) mkm += d.km; });
    if (mkm > 0) v.push({ id: "d", km: mkm, label: L(en ? "This month" : "Diesen Monat", mkm) });
    var ws = weekStartISO(R.todayISO()), wkm = 0;
    k.days.forEach(function (d) { if (d.date >= ws) wkm += d.km; });
    if (wkm > 0) v.push({ id: "e", km: wkm, label: L(en ? "This week" : "Diese Woche", wkm) });
    // letzter Tag mit echtem Stand (nicht geschätzt)
    for (var i = k.days.length - 1; i >= 0; i--) {
      if (k.days[i].km > 0 && !k.days[i].est) { v.push({ id: "f", km: k.days[i].km, label: L((en ? "Your last driving day, " : "Dein letzter Fahrtag, ") + dDE(k.days[i].date), k.days[i].km) }); break; }
    }
    return v;
  }
  function kmFactKey(view, f) { return view.id + ":" + f.ic + (f.km || f.kmh); }
  // Noch nicht gezeigte zuerst — Wiederholungen erst, wenn wirklich alle passenden durch sind
  function kmPick(k) {
    var views = kmViews(k), all = [];
    views.forEach(function (vw) { KM_FACTS.forEach(function (f) { if (kmFits(f, vw.km)) all.push({ v: vw, f: f, key: kmFactKey(vw, f) }); }); });
    if (!all.length) return null;
    if (kmCurrent) { var keep = all.filter(function (x) { return x.key === kmCurrent.key; })[0]; if (keep) return keep; }
    var log = (R.getSettings().kmFactLog || []).slice(), seen = {};
    log.forEach(function (x) { seen[x] = true; });
    var fresh = all.filter(function (x) { return !seen[x.key]; });
    if (!fresh.length) { log = []; fresh = all; }
    var pick = fresh[Math.floor(Math.random() * fresh.length)];
    log.push(pick.key); if (log.length > 2000) log = log.slice(-2000);
    R.setSetting("kmFactLog", log);
    kmCurrent = { key: pick.key };
    return pick;
  }
  function kmFactCount(k) {
    var n = 0;
    kmViews(k).forEach(function (vw) { KM_FACTS.forEach(function (f) { if (kmFits(f, vw.km)) n++; }); });
    return n;
  }
  var kmCurrent = null;
  function kmFactHtml(k) {
    var pk = kmPick(k);
    if (!pk) return "";
    var t = kmFactText(pk.f, pk.v.km);
    return '<div class="km-fact"><span><small>' + esc(pk.v.label) + "</small>" + esc(t) + '</span><button class="km-dice" data-a="km-fact" aria-label="' + (isEn() ? "Another fact" : "Noch ein Fakt") + '">🎲</button></div>';
  }

  function kmFmt(n) { return Math.round(n).toLocaleString(isEn() ? "en-NZ" : "de-DE") + " km"; }
  function kmCard(s) {
    if (!kmOn() || !R.activeTripCode()) return "";
    var k = kmStats(s), en = isEn();
    var line = k.last
      ? (k.total ? (en ? "You drove " : "Du gefahren: ") + kmFmt(k.total) + (en ? " since " : " seit ") + dDE(k.first.date) + " · " : "") + (en ? "Odometer " : "Tacho ") + kmFmt(k.last.km)
      : (en ? "No odometer reading yet." : "Noch kein Kilometerstand.");
    return '<div class="notice km-card" translate="no"><span class="inst-ic">' + icon("gauge", 22) + '</span><div class="grow"><b>' + (en ? "Kilometres" : "Kilometer") + "</b>" +
      '<span class="hint">' + esc(line) + (k.costKm ? " · " + (en ? "fuel " : "Sprit ") + money(k.costKm * 100, s.trip.baseCurrency) + "/100 km" : "") + "</span>" +
      (k.total > 0 ? kmFactHtml(k) : "") +
      '<div class="btn-row" style="margin-top:10px"><button class="btn sm" data-a="km-add">' + icon("plus", 18) + " " + (k.hasToday ? (en ? "Update today" : "Heute ändern") : (en ? "Today's reading" : "Stand von heute")) + '</button><button class="btn ghost sm" data-a="km">' + (en ? "Overview" : "Übersicht") + "</button></div></div></div>";
  }
  // Samsung Notes & Co.: "4.2." und darunter "123456" — oder beides in einer Zeile
  function parseOdoText(text) {
    var out = [], curDate = null, today = R.todayISO(), y0 = +today.slice(0, 4);
    function mkDate(d, m, y) {
      d = +d; m = +m; if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return null;
      var yy = y ? (+y < 100 ? 2000 + +y : +y) : y0;
      var iso = yy + "-" + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d;
      if (!y && iso > today) iso = (yy - 1) + iso.slice(4); // "4.2." ohne Jahr → das letzte 4.2.
      return iso;
    }
    String(text || "").split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;
      var dm = line.match(/(?:^|[^\d])(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?(?!\d)/);
      var rest = line;
      if (dm && !/^\d{1,3}([.\s']\d{3})+/.test(line.trim().slice(0, 9).replace(dm[0].trim(), "x"))) {
        var dt = mkDate(dm[1], dm[2], dm[3]);
        if (dt) { curDate = dt; rest = line.replace(dm[0], " "); }
      }
      var km = rest.match(/(\d{1,3}(?:[.\s'’]\d{3})+|\d{4,7})\s*(?:km)?/i);
      if (km && curDate) {
        var v = parseInt(km[1].replace(/[.\s'’]/g, ""), 10);
        var note = rest.replace(km[0], "").replace(/^[\s:–—-]+|[\s:–—-]+$/g, "");
        if (v > 0) out.push({ date: curDate, km: v, note: note.slice(0, 60) });
      }
    });
    return out;
  }
  function renderKm(s) {
    var k = kmStats(s), en = isEn(), base = s.trip.baseCurrency;
    var edit = ui.kmEdit || null;
    var last = k.last;
    var form = '<div class="km-form">' +
      '<label class="lbl" for="km-val">' + (edit && edit.id ? (en ? "Edit reading" : "Stand bearbeiten") : (en ? "Odometer reading" : "Kilometerstand")) + "</label>" +
      '<div class="km-input"><input id="km-val" type="text" inputmode="numeric" autocomplete="off" placeholder="' + (last ? Math.round(last.km + (k.perDay || 0)) : "123456") + '" value="' + (edit && edit.km ? edit.km : "") + '" /><span>km</span></div>' +
      '<label class="btn ghost sm km-photo">' + icon("camera", 18) + " " + (en ? "Photo of the odometer" : "Foto vom Tacho") + '<input type="file" class="km-photo-input" accept="image/*" capture="environment" hidden /></label>' +
      '<p class="hint" id="km-diff" style="margin:4px 2px 10px">' + (last ? (en ? "Last: " : "Zuletzt: ") + kmFmt(last.km) + " · " + dDE(last.date, true) : (en ? "Type the number on your dashboard." : "Die Zahl vom Tacho eintippen.")) + "</p>" +
      '<div class="field-row"><div class="field"><label for="km-date">' + (en ? "Date" : "Datum") + '</label><input id="km-date" type="date" value="' + esc((edit && edit.date) || R.todayISO()) + '" /></div>' +
      '<div class="field"><label for="km-note">' + (en ? "Note" : "Notiz") + '</label><input id="km-note" type="text" maxlength="60" placeholder="' + (en ? "e.g. Picton" : "z. B. Picton") + '" value="' + esc((edit && edit.note) || "") + '" /></div></div>' +
      '<div class="btn-row"><button class="btn" data-a="km-save">' + icon("check", 18) + " " + (en ? "Save" : "Speichern") + "</button>" +
      (edit && edit.id ? '<button class="btn danger sm" data-a="km-del" data-v="' + esc(edit.id) + '">' + icon("trash", 16) + " " + (en ? "Delete" : "Löschen") + "</button>" : "") + "</div></div>";
    var stats = "";
    if (k.list.length > 1) {
      var wk = 0, mo = 0, ws = weekStartISO(R.todayISO()), ms = R.todayISO().slice(0, 7);
      k.days.forEach(function (d) { if (d.date >= ws) wk += d.km; if (d.date.slice(0, 7) === ms) mo += d.km; });
      var best = k.days.slice().sort(function (a, b) { return b.km - a.km; })[0];
      stats = '<div class="km-kpis">' +
        '<div><span>' + (en ? "You drove" : "Du bist gefahren") + "</span><b>" + kmFmt(k.total) + "</b><small>" + (en ? "since " : "seit ") + dDE(k.first.date, true) + "</small></div>" +
        '<div><span>' + (en ? "Odometer total" : "Tacho insgesamt") + "</span><b>" + kmFmt(k.last.km) + "</b><small>" + (en ? "car's whole life" : "ganzes Autoleben") + "</small></div>" +
        '<div><span>Ø ' + (en ? "per day" : "pro Tag") + "</span><b>" + kmFmt(k.perDay) + "</b><small>" + (en ? "this week " : "diese Woche ") + kmFmt(wk) + "</small></div>" +
        '<div><span>' + (en ? "Fuel per 100 km" : "Sprit pro 100 km") + "</span><b>" + (k.costKm ? money(k.costKm * 100, base) : "—") + "</b><small>" + (k.costKm ? (en ? "per km " : "pro km ") + (k.costKm * 100).toFixed(1).replace(".", en ? "." : ",") + (en ? " cents" : " Cent") : (en ? "log fuel as Transport → Fuel" : "Tanken als Transport → Sprit eintragen")) + "</small></div>" +
        '<div><span>' + (en ? "Longest day" : "Längster Tag") + "</span><b>" + kmFmt(best ? best.km : 0) + "</b><small>" + (best ? dDE(best.date, true) : "") + "</small></div></div>" +
        kmFactHtml(k) +
        '<p class="hint" style="margin:6px 2px 0">' + (en ? kmFactCount(k) + " facts fit your kilometres — new ones first." : kmFactCount(k) + " Fakten passen zu deinen Kilometern — neue zuerst.") + "</p>";
      // Diagramm: km pro Tag (letzte 60 Tage), Lücken schraffiert
      var lastReal = k.days.length; while (lastReal > 0 && !k.days[lastReal - 1].km) lastReal--;
      var dshow = k.days.slice(Math.max(0, lastReal - 60), lastReal), maxKm = Math.max.apply(null, dshow.map(function (d) { return d.km; }).concat([1]));
      stats += '<div class="nt-sec">' + (en ? "Km per day" : "Km pro Tag") + "</div>" +
        '<div class="pd-chart km-chart' + (dshow.length > 10 ? " dense" : "") + '">' + dshow.map(function (d) {
          return '<div class="pd-day" data-tip="' + esc(dDE(d.date, true)) + '" data-tip2="' + esc(kmFmt(d.km) + (d.est ? (en ? " (estimated)" : " (geschätzt)") : "")) + '"><span class="pd-bar' + (d.est ? " est" : "") + '" style="height:' + (d.km ? Math.max(3, d.km / maxKm * 100) : 0) + '%"><i style="flex:1 0 0"></i></span><small>' + Number(d.date.slice(8, 10)) + "</small></div>";
        }).join("") + "</div>" +
        '<p class="hint" style="margin:2px 2px 0">' + (en ? "Striped = no reading that day, km spread evenly." : "Gestreift = an dem Tag kein Stand, km gleichmäßig verteilt.") + "</p>";
    }
    var rows = k.list.slice().reverse();
    var prevKm = {};
    k.list.forEach(function (o, i) { if (i) prevKm[o.id] = k.list[i - 1].km; });
    // Alle Stände, nach Monaten gruppiert (neueste zuerst), mit km pro Monat
    var moKm = {};
    k.days.forEach(function (d) { var m = d.date.slice(0, 7); moKm[m] = (moKm[m] || 0) + d.km; });
    var lastMo = "";
    var listHtml = rows.length ? '<div class="nt-sec">' + (en ? "Readings" : "Einträge") + " · " + k.list.length + "</div>" + '<div class="group">' + rows.map(function (o) {
      var diff = prevKm[o.id] != null ? o.km - prevKm[o.id] : null;
      var mo = o.date.slice(0, 7), head = "";
      if (mo !== lastMo) { lastMo = mo; head = '<div class="km-month"><span>' + esc(monthName(mo)) + "</span><b>" + (moKm[mo] ? kmFmt(moKm[mo]) : "") + "</b></div>"; }
      return head + '<button class="item" data-a="km-edit" data-v="' + esc(o.id) + '"><span class="grow">' + esc(dDE(o.date, true)) + (o.note ? '<small translate="no">' + esc(o.note) + "</small>" : "") + "</span>" +
        '<span class="km-row"><b>' + kmFmt(o.km) + "</b>" + (diff != null ? '<small class="' + (diff < 0 || k.warn[o.id] ? "bad" : "") + '">' + (diff >= 0 ? "+" : "") + kmFmt(diff) + (diff < 0 ? " ⚠" : "") + "</small>" : "") + "</span></button>";
    }).join("") + "</div>" : "";
    var imp = '<div class="nt-sec">' + (en ? "From your notes" : "Aus deinen Notizen") + "</div>" +
      '<p class="hint" style="margin:0 2px 8px">' + (en ? "Copy your list from Samsung Notes and paste it here — date line, reading below (or both in one line)." : "Deine Liste aus Samsung Notes kopieren und hier einfügen — Datumszeile, darunter der Kilometerstand (oder beides in einer Zeile).") + "</p>" +
      '<textarea id="km-paste" class="sv-in" rows="4" placeholder="4.2.&#10;123456&#10;5.2.&#10;123789"></textarea>' +
      '<p class="hint" id="km-paste-info" style="margin:6px 2px 8px"></p><button class="btn ghost sm" data-a="km-import">' + icon("upload", 16) + " " + (en ? "Import list" : "Liste übernehmen") + "</button>";
    return sheet(en ? "Kilometres" : "Kilometer", '<div translate="no">' + form + stats + listHtml + imp + "</div>");
  }
  // Tacho-Foto auswerten: von allen erkannten Zahlen die nehmen, die zum letzten Stand passt
  function readOdoPhoto(file) {
    if (!file) return;
    var en = isEn(), h = document.getElementById("km-diff");
    function say(t) { var x = document.getElementById("km-diff"); if (x) x.innerHTML = t; }
    if (!window.TripCashScan || !window.TripCashScan.readNumbers) { say(en ? "Scanner not available." : "Scanner nicht verfügbar."); return; }
    say("📷 " + (en ? "Reading the odometer … (first time: loads the scanner, ~7 MB)" : "Tacho wird gelesen … (beim ersten Mal wird der Scanner geladen, ca. 7 MB)"));
    window.TripCashScan.readNumbers(file).then(function (nums) {
      var k = kmStats(R.getState()), last = k.last, pick = null;
      if (last) {
        var days = Math.max(1, daysBetween(last.date, R.todayISO()));
        var expect = last.km + (k.perDay || 80) * days;
        var ok = nums.filter(function (n) { return n >= last.km && n <= last.km + Math.max(3000, days * 1500); });
        ok.sort(function (a, b) { return Math.abs(a - expect) - Math.abs(b - expect); });
        pick = ok[0] || null;
      } else {
        var big = nums.filter(function (n) { return n >= 1000; }).sort(function (a, b) { return b - a; });
        pick = big[0] || null;
      }
      if (!pick) { say("🤔 " + (en ? "Couldn't read a fitting number — please type it in. Tip: close up, no reflections." : "Keine passende Zahl erkannt — bitte eintippen. Tipp: nah ran, ohne Spiegelung.") + (nums.length ? " (" + (en ? "seen: " : "gesehen: ") + esc(nums.slice(0, 5).join(", ")) + ")" : "")); return; }
      var inp = document.getElementById("km-val");
      if (inp) { inp.value = String(pick); kmHint(); }
      var x = document.getElementById("km-diff");
      if (x) x.innerHTML = "📷 " + (en ? "Read from photo: <b>" : "Vom Foto gelesen: <b>") + esc(kmFmt(pick)) + "</b> — " + (en ? "please check, then save." : "bitte kurz prüfen, dann speichern.") + "<br>" + x.innerHTML;
    }).catch(function () {
      say(navigator.onLine === false ? (en ? "The scanner has to be loaded once with internet (More → Receipt scanner)." : "Der Scanner muss einmal mit Internet geladen werden (Mehr → Bon-Scanner).") : (en ? "Couldn't read the photo — please type the number." : "Foto konnte nicht gelesen werden — bitte eintippen."));
    });
  }
  function weekStartISO(iso) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return window.tcISO(d); }
  function kmHint() {
    var v = document.getElementById("km-val"), h = document.getElementById("km-diff");
    if (!v || !h) return;
    var k = kmStats(R.getState()), n = parseInt(v.value.replace(/\D/g, ""), 10), en = isEn();
    if (!(n > 0) || !k.last) return;
    var d = n - k.last.km;
    h.innerHTML = d >= 0 ? (en ? "That's " : "Das sind ") + "<b>+" + esc(kmFmt(d)) + "</b> " + (en ? "since " : "seit ") + esc(dDE(k.last.date, true)) + (d > 1500 ? ' <span style="color:var(--bad)">' + (en ? "— quite a lot, typo?" : "— ganz schön viel, Tippfehler?") + "</span>" : "")
      : '<span style="color:var(--bad)">' + (en ? "Lower than last reading (" : "Kleiner als der letzte Stand (") + esc(kmFmt(k.last.km)) + ")" + (en ? " — typo?" : " — Tippfehler?") + "</span>";
  }

  /* ----- Orte ohne Position / eigene Orte ----- */
  function knownOwnPlaces() {
    var own = R.getSettings().placeAliases || {}, cnt = {};
    R.getState().expenses.forEach(function (e) { if (e.place) { var k = window.TripCashMap.normKey(e.place); if (own[k]) cnt[k] = (cnt[k] || 0) + 1; } });
    return Object.keys(own).map(function (k) { return { key: k, label: k.replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }), n: cnt[k] || 0, own: true }; });
  }
  function renderPlaces(s) {
    var en = isEn(), unk = window.TripCashMap.unknownPlaces(s.expenses), own = knownOwnPlaces();
    var work = {}; s.expenses.forEach(function (e) { var near = e.place && window.TripCashMap.approxWork(e.place); if (near && !(R.getSettings().placeAliases || {})[window.TripCashMap.normKey(e.place)]) { var k = window.TripCashMap.normKey(e.place); work[k] = work[k] || { key: k, label: e.place, n: 0, near: near }; work[k].n++; } });
    var wl = Object.keys(work).map(function (k) { return work[k]; });
    var body = '<p class="hint" style="margin:0 2px 12px">' + (en ? "Set a place once on the map — it then applies to every entry with that name. With internet, TripCash looks up unknown places by itself." : "Einen Ort einmal auf der Karte setzen — er gilt dann für alle Einträge mit diesem Namen. Mit Internet sucht TripCash unbekannte Orte auch selbst.") + "</p>";
    function row(u, extra) {
      return '<div class="item"><span class="grow" translate="no">' + esc(u.label) + "<small>" + u.n + (en ? " entries" : " Einträge") + (extra || "") + "</small></span>" +
        '<button class="btn sm" data-a="place-set" data-v="' + esc(u.key) + '">' + icon("pin", 16) + " " + (en ? "Set" : "Setzen") + "</button>" +
        (u.own ? '<button class="btn ghost sm" data-a="place-del" data-v="' + esc(u.key) + '" aria-label="' + (en ? "Remove" : "Entfernen") + '">✕</button>' : u.ign ? "" : '<button class="btn ghost sm" data-a="place-ignore" data-v="' + esc(u.key) + '">' + (en ? "Skip" : "Ignorieren") + "</button>") + "</div>";
    }
    if (wl.length) body += '<div class="nt-sec">' + (en ? "Workplaces (approximate)" : "Arbeitsorte (ungefähr)") + '</div><div class="group">' + wl.map(function (u) { u.ign = true; return row(u, (en ? " · near " : " · bei ") + u.near + (en ? " — Set = exact spot" : " — „Setzen“ = genaue Stelle")); }).join("") + "</div>";
    if (unk.length) body += '<div class="nt-sec">' + (en ? "Without position" : "Ohne Position") + " · " + unk.length + '</div><div class="group">' + unk.slice(0, 80).map(function (u) { return row(u); }).join("") + "</div>";
    if (own.length) body += '<div class="nt-sec">' + (en ? "Your own places" : "Deine eigenen Orte") + '</div><div class="group">' + own.map(function (u) { return row(u); }).join("") + "</div>";
    if (!wl.length && !unk.length && !own.length) body += '<div class="empty"><p>' + (en ? "All places have a position. 👍" : "Alle Orte haben eine Position. 👍") + "</p></div>";
    return sheet(en ? "Places" : "Orte", body);
  }

  /* ----- Als App installieren ----- */
  var installEvt = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installEvt = e; if (ui.tab === "overview" && !ui.sheet) render(); });
  window.addEventListener("appinstalled", function () { installEvt = null; R.setSetting("installed", true); showToast(isEn() ? "TripCash is now on your home screen" : "TripCash liegt jetzt auf deinem Startbildschirm"); render(); });
  function isStandalone() {
    try { return window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches || window.navigator.standalone === true; } catch (e) { return false; }
  }
  function installCard() {
    var st = R.getSettings(), en = isEn();
    if (isStandalone() || st.installed || (st.installLater && Date.now() - st.installLater < 10 * 86400000)) return "";
    return '<div class="notice install-card" translate="no"><span class="inst-ic"><img src="icon-192.png" alt="" width="40" height="40" /></span><div class="grow"><b>' + (en ? "Install TripCash as an app" : "TripCash als App installieren") + "</b>" +
      '<span class="hint">' + (en ? "Own icon on your home screen, full screen without the browser bar, starts faster — and your data is safer." : "Eigenes Icon auf dem Startbildschirm, Vollbild ohne Browserleiste, startet schneller — und deine Daten sind sicherer.") + "</span>" +
      '<div class="btn-row" style="margin-top:10px"><button class="btn sm" data-a="install">' + icon("download", 18) + " " + (en ? "Install" : "Installieren") + '</button><button class="btn ghost sm" data-a="install-later">' + (en ? "Later" : "Später") + "</button></div></div></div>";
  }
  function renderInstallHelp() {
    var ua = navigator.userAgent || "", en = isEn();
    var samsung = /SamsungBrowser/i.test(ua), ios = /iPhone|iPad|iPod/i.test(ua);
    var steps = samsung
      ? (en ? ["In the address bar, tap the icon with the arrow pointing down (⤓) — or the menu ☰ at the bottom right.", "Choose “Add page to” or “Install”.", "Tap “Home screen” and confirm."]
            : ["Oben in der Adressleiste auf das Symbol mit dem Pfeil nach unten (⤓) tippen — oder unten rechts auf das Menü ☰.", "„Seite hinzufügen zu“ bzw. „Installieren“ wählen.", "„Startbildschirm“ antippen und bestätigen."])
      : ios ? (en ? ["Tap the share icon (square with arrow) at the bottom.", "Choose “Add to Home Screen”.", "Tap “Add” at the top right."]
                  : ["Unten auf das Teilen-Symbol (Quadrat mit Pfeil) tippen.", "„Zum Home-Bildschirm“ wählen.", "Oben rechts auf „Hinzufügen“ tippen."])
      : (en ? ["Tap the menu ⋮ at the top right.", "Choose “Install app” or “Add to home screen”.", "Confirm with “Install”."]
            : ["Oben rechts auf das Menü ⋮ tippen.", "„App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.", "Mit „Installieren“ bestätigen."]);
    var body = '<div translate="no"><p class="hint" style="margin:0 2px 12px">' + (en ? "How to put TripCash on your home screen" : "So legst du TripCash auf den Startbildschirm") + (samsung ? " (Samsung Internet)" : ios ? " (iPhone)" : "") + ":</p>" +
      '<ol class="inst-steps">' + steps.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>" +
      '<p class="hint" style="margin:12px 2px 0">' + (en ? "From then on, always open TripCash via the new icon. Your entries stay." : "Danach TripCash immer über das neue Icon öffnen. Deine Einträge bleiben erhalten.") + "</p></div>";
    return sheet(en ? "Install as an app" : "Als App installieren", body, { foot: '<button class="btn" data-a="close">' + (en ? "Got it" : "Alles klar") + "</button>" });
  }
  function askPersist() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(function (p) { if (!p) navigator.storage.persist(); }); } catch (e) {}
  }

  function backupCard() {
    if (!backupDue()) return "";
    var st = R.getSettings(), en = isEn();
    if (st.backupLater && Date.now() - st.backupLater < 3 * 86400000) return "";
    return '<div class="notice warn" translate="no"><span class="inst-ic warn">' + icon("shield", 22) + '</span><div class="grow"><b>' + esc(tr(backupAgeText())) + "</b>" +
      '<span class="hint">' + (en ? "Your entries only live on this phone. Send yourself a backup via WhatsApp, mail or Google Drive — takes 10 seconds." : "Deine Einträge liegen nur auf diesem Handy. Schick dir eine Sicherung per WhatsApp, Mail oder Google Drive — dauert 10 Sekunden.") + "</span>" +
      '<div class="btn-row" style="margin-top:10px"><button class="btn sm" data-a="backup">' + icon("upload", 18) + " " + (en ? "Send backup to me" : "Sicherung an mich schicken") + '</button><button class="btn ghost sm" data-a="backup-snooze">' + (en ? "Later" : "Später") + "</button></div></div></div>";
  }

  /* ----- Mitteilungen: Hinweise aus den eigenen Daten + Nachrichten (news.json) ----- */
  var NOTIF_TYPES = [
    ["limit", "Tageslimit überschritten"], ["budget", "Budget-Stand (50 / 80 / 100 %)"], ["gap", "Tag ohne Eintrag"],
    ["week", "Wochenrückblick"], ["best", "Erfolge (günstigste Woche)"], ["rates", "Alte Wechselkurse"], ["backup", "Sicherung fällig"], ["km", "Kilometerstand fehlt"], ["news", "Nachrichten & Tipps"]
  ];
  var NEWS_KEY = "tripcash:news";
  var newsFeed = (function () { try { return JSON.parse(localStorage.getItem(NEWS_KEY) || "[]") || []; } catch (e) { return []; } })();
  function fetchNews() {
    if (!window.fetch || navigator.onLine === false) return;
    fetch("news.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !Array.isArray(j.items)) return;
      newsFeed = j.items.filter(function (it) { return it && it.id && (it.de || it.en); }).slice(0, 30);
      try { localStorage.setItem(NEWS_KEY, JSON.stringify(newsFeed)); } catch (e) {}
      if (!ui.sheet && R.isOnboarded() && R.activeTripCode()) refreshBell();
    }).catch(function () {});
  }
  function notifOff(type) { return !!((R.getSettings().notifOff || {})[type]); }
  function notifRead(id) { return !!((R.getSettings().notifRead || {})[id]); }
  function markAllRead(list) {
    var rd = Object.assign({}, R.getSettings().notifRead || {}), now = Date.now();
    list.forEach(function (n) { rd[n.id] = now; });
    // Alte Einträge (> 90 Tage) aufräumen
    Object.keys(rd).forEach(function (k) { if (now - rd[k] > 90 * 86400000) delete rd[k]; });
    R.setSetting("notifRead", rd);
  }
  function weekStart(iso) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return window.tcISO(d); }

  function buildNotifs(s) {
    var out = [], today = R.todayISO(), base = s.trip.baseCurrency, code = R.activeTripCode() || "";
    var en = isEn();
    function add(type, id, ic, tone, title, text, action) { if (!notifOff(type)) out.push({ type: type, id: id, ic: ic, tone: tone, title: title, text: text, action: action || null }); }
    var ex = s.expenses.filter(function (e) { return isExpense(e) && !e.reimbursed; });
    var tripOn = ex.length > 0 && (!s.trip.startDate || s.trip.startDate <= today) && (!s.trip.endDate || s.trip.endDate >= addDays(today, -1));
    // Tageslimit
    var lim = dailyLimit(s), ts = todaySum(s);
    if (lim && lim.limit > 0 && ts > lim.limit) add("limit", "limit-" + code + "-" + today, "⚠️", "bad",
      en ? "Daily limit exceeded by " + money(ts - lim.limit, base) : "Tageslimit heute um " + money(ts - lim.limit, base) + " überschritten",
      en ? "Spent today: " + money(ts, base) + " of " + money(lim.limit, base) + "." : "Heute ausgegeben: " + money(ts, base) + " von " + money(lim.limit, base) + ".", "tab-overview");
    // Budget-Schwellen
    if (s.trip.budget > 0) {
      var tot = 0; ex.forEach(function (e) { tot += R.convertExpense(e); });
      var pct = tot / s.trip.budget * 100, td = tripDays(s);
      [100, 80, 50].some(function (th) {
        if (pct < th) return false;
        add("budget", "budget-" + code + "-" + th, th >= 100 ? "🚨" : "📉", th >= 80 ? "bad" : "",
          en ? th + " % of the budget used" : th + " % vom Budget verbraucht",
          (en ? "Spent " + money(tot, base) + " of " + money(s.trip.budget, base) : money(tot, base) + " von " + money(s.trip.budget, base) + " ausgegeben") +
          (td && td.left > 0 ? (en ? " · " + td.left + " days left." : " · noch " + td.left + " Tage.") : "."), "tab-stats");
        return true;
      });
    }
    // Gestern nichts eingetragen
    var yest = addDays(today, -1);
    if (tripOn && (!s.trip.startDate || s.trip.startDate <= yest) && !s.expenses.some(function (e) { return e.date === yest; }))
      add("gap", "gap-" + code + "-" + yest, "✏️", "", en ? "Nothing logged yesterday" : "Gestern nichts eingetragen", en ? "Forgot something? Tap to add it for " + dDE(yest, true) + "." : "Etwas vergessen? Antippen und für den " + dDE(yest, true) + " nachtragen.", "add-yesterday");
    // Wochenrückblick + günstigste Woche (Woche = Mo–So, ohne Vorab-Kosten)
    var weeks = {};
    ex.forEach(function (e) { if (!e.prepaid) { var w = weekStart(e.date); weeks[w] = (weeks[w] || 0) + R.convertExpense(e); } });
    var thisWeek = weekStart(today), lastWeek = addDays(thisWeek, -7), prevWeek = addDays(thisWeek, -14);
    if (weeks[lastWeek] > 0) {
      var diff = weeks[prevWeek] > 0 ? Math.round((weeks[lastWeek] / weeks[prevWeek] - 1) * 100) : null;
      add("week", "week-" + code + "-" + lastWeek, "📊", "",
        en ? "Last week: " + money(weeks[lastWeek], base) : "Letzte Woche: " + money(weeks[lastWeek], base),
        (en ? "Ø " + money(weeks[lastWeek] / 7, base) + " per day" : "Ø " + money(weeks[lastWeek] / 7, base) + " pro Tag") +
        (diff == null ? "." : diff <= 0 ? (en ? " · " + (-diff) + " % less than the week before." : " · " + (-diff) + " % weniger als die Woche davor.") : (en ? " · " + diff + " % more than the week before." : " · " + diff + " % mehr als die Woche davor.")), "tab-stats");
      var full = Object.keys(weeks).filter(function (w) { return w < thisWeek; });
      if (full.length >= 3 && full.every(function (w) { return weeks[w] >= weeks[lastWeek]; }))
        add("best", "best-" + code + "-" + lastWeek, "🏆", "good", en ? "Your cheapest week so far" : "Deine günstigste Woche bisher", en ? money(weeks[lastWeek], base) + " from " + dDE(lastWeek, true) + ". Nice!" : money(weeks[lastWeek], base) + " ab " + dDE(lastWeek, true) + ". Stark!", "tab-stats");
    }
    // Wechselkurse
    var foreign = ex.some(function (e) { return e.currency !== base && e.date >= addDays(today, -14); });
    var age = R.ratesAgeDays();
    if (foreign && age != null && age > 7) add("rates", "rates-" + code + "-" + weekStart(today), "💱", "", en ? "Exchange rates are " + age + " days old" : "Wechselkurse sind " + age + " Tage alt",
      en ? "Open the app with internet, or update them under More → Rates." : "Mit Internet aktualisiert die App sie selbst, sonst unter Mehr → Kurse.", "rates");
    // Kilometerstand von heute fehlt (nur wenn das Extra an ist und schon Stände existieren)
    if (kmOn() && R.odoList().length && !R.odoList().some(function (o) { return o.date === today; }))
      add("km", "km-" + code + "-" + today, "🚗", "", en ? "Today's odometer reading is missing" : "Kilometerstand von heute fehlt", en ? "Tap to add it — takes 5 seconds." : "Antippen und eintragen — dauert 5 Sekunden.", "km-add");
    // Sicherung
    if (backupDue()) add("backup", "backup-" + (R.lastBackupAt() || 0) + "-" + weekStart(today), "🛡️", "bad", en ? "Time for a backup" : "Zeit für eine Sicherung", tr(backupAgeText()) + (en ? ". Your entries only live on this phone." : ". Deine Einträge liegen nur auf diesem Handy."), "backup");
    // Nachrichten
    if (!notifOff("news")) newsFeed.forEach(function (n) {
      if (n.until && n.until < today) return;
      if (n.action === "survey" && R.getSettings().surveySent) return;
      if (n.action === "survey2" && R.getSettings().survey2Sent) return;
      if (n.action === "survey3" && R.getSettings().survey3Sent) return;
      var t = (en ? n.en : n.de) || n.de || n.en;
      out.push({ type: "news", id: "news-" + n.id, ic: n.ic || "📣", tone: "news", title: t.title || "", text: t.text || "", link: /^https:\/\//.test(n.link || "") ? n.link : "", linkText: t.link || (en ? "Open" : "Öffnen"), date: n.date || "", action: /^survey[23]?$/.test(n.action || "") ? n.action : null });
    });
    return out;
  }
  function unreadNotifs(s) { return buildNotifs(s).filter(function (n) { return !notifRead(n.id); }); }
  function bellBtn(s) {
    var n = unreadNotifs(s).length;
    return '<button class="board-btn bell" data-a="notifs" id="bell" aria-label="' + (isEn() ? "Notifications" + (n ? ": " + n + " new" : "") : "Mitteilungen" + (n ? ": " + n + " neu" : "")) + '" translate="no">' + icon("bell", 22) + (n ? '<span class="bell-n">' + (n > 9 ? "9+" : n) + "</span>" : "") + "</button>";
  }
  function refreshBell() {
    var b = document.getElementById("bell");
    if (b) b.outerHTML = bellBtn(R.getState());
  }
  function renderNotifs(s) {
    var list = buildNotifs(s);
    var fresh = list.filter(function (n) { return ui.notifUnread && ui.notifUnread[n.id]; });
    var old = list.filter(function (n) { return !(ui.notifUnread && ui.notifUnread[n.id]); });
    function card(n) {
      var t = '<span class="nt-ic">' + n.ic + '</span><span class="grow"><b>' + esc(n.title) + "</b><small>" + esc(n.text) + "</small>" +
        (n.link ? '<a class="nt-link" href="' + esc(n.link) + '" target="_blank" rel="noopener">' + esc(n.linkText) + " ↗</a>" : "") + "</span>" + (n.action ? icon("chev", 18) : "");
      return n.action ? '<button class="nt ' + (n.tone || "") + '" data-a="notif-go" data-v="' + esc(n.action) + '">' + t + "</button>"
        : '<div class="nt ' + (n.tone || "") + '" translate="no">' + t + "</div>";
    }
    var body = "";
    if (!list.length) body = '<div class="empty" style="padding:24px 8px"><h3>Alles ruhig</h3><p>Hier erscheinen Hinweise zu Budget, Tageslimit und Sicherung — und Nachrichten zu neuen Funktionen.</p></div>';
    if (fresh.length) body += '<div class="nt-sec">' + (isEn() ? "New" : "Neu") + "</div>" + fresh.map(card).join("");
    if (old.length) body += '<div class="nt-sec">' + (isEn() ? "Earlier" : "Gelesen") + "</div>" + old.map(card).join("");
    body += '<button class="btn ghost sm" data-a="notif-settings" style="margin-top:14px">' + icon("pen", 16) + " Welche Hinweise? Einstellen</button>";
    if (ui.notifSettings) body += '<div class="group" style="margin-top:10px">' + NOTIF_TYPES.map(function (t) {
      var on = !notifOff(t[0]);
      return '<button class="item" data-a="notif-toggle" data-v="' + t[0] + '"><span class="grow">' + esc(t[1]) + '</span><span class="switch' + (on ? " on" : "") + '" role="switch" aria-checked="' + on + '"></span></button>';
    }).join("") + "</div>";
    return sheet("Mitteilungen", body);
  }

  /* ----- Umfrage in der App: offline ausfüllen, per WhatsApp / Teilen senden ----- */
  // Optionen je [deutsch, englisch]; gesendet wird immer Deutsch (für den Entwickler)
  var SV_USE = [["Oft", "Often"], ["Manchmal", "Sometimes"], ["Nie", "Never"], ["Unbekannt", "Don't know it"]];
  var SV_GOOD = [["Meistens", "Mostly"], ["Manchmal", "Sometimes"], ["Selten", "Rarely"], ["Nicht genutzt", "Not used"]];
  var SURVEY = [
    { sec: ["Allgemein", "General"], qs: [
      { id: "oft", t: ["Wie oft trägst du Ausgaben ein?", "How often do you log expenses?"], o: [["Täglich", "Daily"], ["Mehrmals pro Woche", "Several times a week"], ["Ab und zu", "Now and then"], ["Gar nicht mehr", "Not anymore"]] },
      { id: "note", t: ["Wie zufrieden bist du insgesamt?", "How happy are you overall?"], scale: 5, ends: [["gar nicht", "not at all"], ["sehr", "very"]] },
      { id: "empfehlen", t: ["Würdest du TripCash anderen Reisenden empfehlen?", "Would you recommend TripCash to other travellers?"], scale: 11, ends: [["auf keinen Fall", "no way"], ["auf jeden Fall", "definitely"]] }
    ] },
    { sec: ["Im Vergleich zu Excel", "Compared to Excel"], qs: [
      { id: "schneller", t: ["Geht das Eintragen schneller als in Excel?", "Is logging faster than in Excel?"], o: [["Viel schneller", "Much faster"], ["Etwas schneller", "A bit faster"], ["Gleich", "Same"], ["Langsamer", "Slower"]] },
      { id: "excel", t: ["Führst du Excel noch nebenher?", "Do you still keep Excel on the side?"], o: [["Nein, nur TripCash", "No, only TripCash"], ["Manchmal", "Sometimes"], ["Ja, beides", "Yes, both"]] },
      { id: "ueberblick", t: ["Hast du jetzt einen besseren Überblick über dein Geld?", "Do you have a better overview of your money now?"], o: [["Ja, deutlich", "Yes, clearly"], ["Etwas", "A bit"], ["Nein", "No"]] }
    ] },
    { sec: ["Wie oft nutzt du …", "How often do you use …"], qs: [
      { id: "f_eintragen", t: ["Ausgabe eintragen", "Adding an expense"], o: SV_USE, small: true },
      { id: "f_scanner", t: ["Bon-Scanner", "Receipt scanner"], o: SV_USE, small: true },
      { id: "f_aufteilen", t: ["Bon nach Artikeln aufteilen", "Splitting a receipt by item"], o: SV_USE, small: true },
      { id: "f_statistik", t: ["Statistik", "Stats"], o: SV_USE, small: true },
      { id: "f_karte", t: ["Karte", "Map"], o: SV_USE, small: true },
      { id: "f_budget", t: ["Budget / Tageslimit", "Budget / daily limit"], o: SV_USE, small: true },
      { id: "f_glocke", t: ["Mitteilungen (Glocke)", "Notifications (bell)"], o: SV_USE, small: true },
      { id: "f_excel", t: ["Excel-Import / -Export", "Excel import / export"], o: SV_USE, small: true },
      { id: "f_favoriten", t: ["Favoriten", "Favourites"], o: SV_USE, small: true },
      { id: "f_sicherung", t: ["Sicherung", "Backup"], o: SV_USE, small: true }
    ] },
    { sec: ["Bon-Scanner", "Receipt scanner"], qs: [
      { id: "scan_summe", t: ["Erkennt er die Summe richtig?", "Does it get the total right?"], o: SV_GOOD },
      { id: "scan_datum", t: ["… das Datum?", "… the date?"], o: SV_GOOD },
      { id: "scan_shop", t: ["… das Geschäft?", "… the shop?"], o: SV_GOOD }
    ] },
    { sec: ["Aussehen & Bedienung", "Look & handling"], qs: [
      { id: "design", t: ["Wie gefällt dir das Aussehen?", "How do you like the look?"], scale: 5, ends: [["gar nicht", "not at all"], ["sehr", "a lot"]] },
      { id: "einfach", t: ["Wie leicht findest du dich zurecht?", "How easy is it to find your way?"], scale: 5, ends: [["schwer", "hard"], ["ganz leicht", "very easy"]] },
      { id: "installiert", t: ["Liegt TripCash auf deinem Startbildschirm?", "Is TripCash on your home screen?"], o: [["Ja, als App", "Yes, as an app"], ["Nein, im Browser", "No, in the browser"], ["Weiß nicht", "Not sure"]] }
    ] },
    { sec: ["Deine Worte", "In your words"], qs: [
      { id: "gut", t: ["Was gefällt dir am besten?", "What do you like most?"], text: true },
      { id: "nervt", t: ["Was nervt dich oder funktioniert nicht?", "What annoys you or doesn't work?"], text: true },
      { id: "fehlt", t: ["Was fehlt dir noch?", "What's still missing?"], text: true },
      { id: "name", t: ["Dein Name (optional)", "Your name (optional)"], short: true }
    ] }
  ];
  // Ideen-Umfrage: zu jeder Idee "Will ich! / Ganz nett / Brauch ich nicht"
  var V3 = [["Will ich!", "Want it!"], ["Ganz nett", "Nice"], ["Brauch ich nicht", "Don't need"]];
  function I(id, de, en, dde, den) { return { id: id, t: [de, en], d: [dde, den], o: V3, small: true, three: true }; }
  var IDEAS = [
    { sec: ["Eintragen & Scanner", "Logging & scanner"], qs: [
      I("i_voice", "Per Sprache eintragen", "Log by voice", "„12 Dollar Kaffee“ sagen statt tippen.", "Say “12 dollars coffee” instead of typing."),
      I("i_repeat", "Wiederkehrende Ausgaben", "Recurring expenses", "Handyvertrag, Versicherung, Miete — trägt sich jeden Monat von selbst ein.", "Phone plan, insurance, rent — added automatically every month."),
      I("i_bank", "ASB-Kontoauszug einlesen", "Import ASB statement", "CSV aus dem Banking laden, die App ordnet alles zu und erkennt Doppelte.", "Load the CSV from banking; the app sorts everything and spots duplicates."),
      I("i_bongallery", "Bon-Galerie mit Suche", "Receipt gallery with search", "Alle Kassenbons als Fotos, durchsuchbar nach Laden, Datum, Betrag.", "All receipts as photos, searchable by shop, date, amount."),
      I("i_quickicon", "Schnell-Eintrag vom App-Icon", "Quick entry from the app icon", "Lange aufs TripCash-Icon drücken → direkt „Neue Ausgabe“ oder „Bon scannen“.", "Long-press the icon → straight to “New expense” or “Scan receipt”."),
      I("i_tip", "Mehrere Fotos pro Bon", "Several photos per receipt", "Lange Bons in zwei Fotos scannen, die App setzt sie zusammen.", "Scan long receipts in two photos, the app stitches them.")
    ] },
    { sec: ["Auto & Kilometer", "Car & kilometres"], qs: [
      I("i_range", "Reichweiten-Rechner", "Range calculator", "„Wie weit komme ich noch mit dem Tank?“ — aus deinem Verbrauch und dem letzten Tanken.", "“How far can I get on this tank?” — from your consumption and last refuel."),
      I("i_litres", "Liter beim Tanken", "Litres when refuelling", "Liter und Preis pro Liter erfassen → echter Verbrauch in l/100 km.", "Log litres and price per litre → real consumption in l/100 km."),
      I("i_fuelprice", "Spritpreis-Verlauf", "Fuel price history", "Was hast du wo pro Liter bezahlt — günstigste Tankstellen.", "What you paid per litre where — cheapest stations."),
      I("i_carcost", "Auto-Gesamtkosten", "Total car cost", "Kaufpreis, WOF, Rego, Reparaturen, Sprit → was kostet dich das Auto pro km wirklich.", "Purchase, WOF, rego, repairs, fuel → what the car really costs per km."),
      I("i_carremind", "WOF / Rego / Ölwechsel-Erinnerung", "WOF / rego / oil change reminders", "Nach Datum oder Kilometerstand — die Glocke sagt Bescheid.", "By date or odometer — the bell lets you know."),
      I("i_route", "Tagesroute auf der Karte", "Daily route on the map", "Von wo nach wo bist du gefahren — als Linie auf der Karte.", "Where you drove from and to — drawn on the map."),
      I("i_carsell", "Auto-Verkaufsmappe", "Car sale sheet", "Alle Reparaturen, Kilometer und Belege als schöne Übersicht für den Käufer.", "All repairs, km and receipts as a neat overview for the buyer.")
    ] },
    { sec: ["Geld & Budget", "Money & budget"], qs: [
      I("i_income", "Einnahmen (Lohn) erfassen", "Track income (wages)", "Work & Travel Lohn eintragen → Bilanz: verdient minus ausgegeben.", "Log work & travel wages → balance: earned minus spent."),
      I("i_hours", "Stundenzettel für Jobs", "Timesheet for jobs", "Stunden × Stundenlohn, z. B. beim Fruit Picking — mit Wochenlohn-Vorschau.", "Hours × hourly rate, e.g. fruit picking — with a weekly pay preview."),
      I("i_monthbudget", "Monatsbudget", "Monthly budget", "Budget pro Monat statt für die ganze Reise.", "A budget per month instead of for the whole trip."),
      I("i_catlimit", "Limits pro Kategorie", "Limits per category", "Z. B. Essen max. 150 $ pro Woche — Ampel zeigt den Stand.", "E.g. food max $150 a week — traffic light shows where you are."),
      I("i_goal", "Spartopf / Sparziel", "Savings goal", "„Bali-Trip 2.000 $“ — Fortschritt sehen, was du noch sparen musst.", "“Bali trip $2,000” — see progress and what's left to save."),
      I("i_forecast", "Geld-Prognose", "Money forecast", "„Mit diesem Tempo reicht dein Geld bis zum …“", "“At this pace your money lasts until …”"),
      I("i_balance", "Kontostand-Abgleich", "Bank balance check", "Kontostand eintippen → App zeigt, ob etwas fehlt.", "Type your bank balance → app shows if something's missing."),
      I("i_ratealert", "Wechselkurs-Alarm", "Exchange rate alert", "Bescheid geben, wenn der Euro gerade günstig steht.", "Tell you when the euro is a good deal."),
      I("i_moneyfacts", "Spaß-Fakten fürs Geld", "Fun facts for money", "„Du hast so viel ausgegeben wie 312 Flat Whites“ — wie bei den Kilometern.", "“You spent as much as 312 flat whites” — like the km facts.")
    ] },
    { sec: ["Statistik & Spaß", "Stats & fun"], qs: [
      I("i_wrapped", "Jahresrückblick wie Spotify Wrapped", "Year in review like Spotify Wrapped", "Bunte Folien zum Durchwischen: teuerster Tag, Lieblingsladen, km, Rekorde.", "Colourful slides to swipe: priciest day, favourite shop, km, records."),
      I("i_badges", "Erfolge & Abzeichen", "Achievements & badges", "Z. B. 30 Tage am Stück eingetragen, 10.000 km, günstigste Woche.", "E.g. 30 days in a row logged, 10,000 km, cheapest week."),
      I("i_heatcal", "Kalender-Heatmap", "Calendar heatmap", "Jeder Tag ein Kästchen, je teurer desto kräftiger die Farbe.", "Every day a square, the pricier the stronger the colour."),
      I("i_islands", "Nordinsel vs. Südinsel", "North vs South Island", "Statistik nach Region: wo war es teurer, wo bist du mehr gefahren.", "Stats by region: where it was pricier, where you drove more."),
      I("i_mapheat", "Teure Orte auf der Karte", "Pricey places on the map", "Heatmap: wo du am meisten Geld gelassen hast.", "Heatmap: where you spent the most."),
      I("i_diary", "Reisetagebuch", "Travel diary", "Pro Tag ein Satz und ein Foto — zusammen mit den Ausgaben.", "One sentence and one photo per day — together with the expenses."),
      I("i_photomap", "Reisefotos auf der Karte", "Trip photos on the map", "Deine Fotos an den Orten, wo du warst.", "Your photos at the places you've been."),
      I("i_poster", "Reise-Poster zum Teilen", "Trip poster to share", "Schönes Bild mit Karte, km, Ausgaben, Highlights — für Insta oder die Familie.", "A nice picture with map, km, spending, highlights — for Insta or family."),
      I("i_pdf", "PDF-Reisebericht", "PDF trip report", "Alles als Bericht zum Ausdrucken oder Mailen.", "Everything as a report to print or email.")
    ] },
    { sec: ["Neuseeland-Extras", "New Zealand extras"], qs: [
      I("i_doc", "Kostenlose Campingplätze (DOC) auf der Karte", "Free campsites (DOC) on the map", "Offline auf der Karte, mit Kosten und Ausstattung.", "Offline on the map, with cost and facilities."),
      I("i_fuelmap", "Tankstellen auf der Karte", "Petrol stations on the map", "Auch offline — wichtig auf langen Strecken ohne Netz.", "Offline too — handy on long stretches without signal."),
      I("i_visa", "Visum- & Fristen-Erinnerungen", "Visa & deadline reminders", "Visum läuft ab, Flug, Versicherung — rechtzeitig Bescheid.", "Visa expiry, flights, insurance — reminders in time."),
      I("i_offlinemap", "Ganz Neuseeland offline", "All of NZ offline", "Die komplette Karte einmal mit WLAN laden, dann überall ohne Netz.", "Load the whole map once on Wi-Fi, then use it anywhere without signal."),
      I("i_packlist", "Packliste / To-do-Liste", "Packing / to-do list", "Für Abreise, Autokauf, Jobsuche — zum Abhaken.", "For leaving, buying a car, job hunting — to tick off.")
    ] },
    { sec: ["Bedienung & Design", "Handling & design"], qs: [
      I("i_owncats", "Eigene Kategorien", "Own categories", "Kategorien und Unterkategorien selbst anlegen, umbenennen, Farbe wählen.", "Create and rename categories and subcategories, pick colours."),
      I("i_themes", "Mehr Designs", "More themes", "Weitere Farbthemen, z. B. Neuseeland-Grün oder ganz schwarz (Akku sparen).", "More colour themes, e.g. NZ green or pure black (saves battery)."),
      I("i_bigtext", "Größere Schrift / Einhand-Modus", "Bigger text / one-hand mode", "Alles Wichtige unten, gut mit dem Daumen erreichbar.", "Everything important at the bottom, easy to reach with the thumb."),
      I("i_twocur", "Zwei Währungen gleichzeitig", "Two currencies at once", "Immer NZ$ und € nebeneinander sehen.", "Always see NZ$ and € side by side."),
      I("i_autobackup", "Automatische Sicherung", "Automatic backup", "Einmal pro Woche von selbst in Google Drive.", "Once a week to Google Drive automatically."),
      I("i_sync", "Zweites Gerät", "Second device", "Gleiche Daten auf Handy und Tablet/Laptop.", "Same data on phone and tablet/laptop."),
      I("i_share", "Gemeinsame Kasse mit Freunden", "Shared kitty with friends", "Optional wieder zusammen eintragen und abrechnen, wer wem was schuldet.", "Optionally log together again and settle who owes whom."),
      I("i_widget", "Startbildschirm-Widget", "Home screen widget", "Heute ausgegeben und Kilometer direkt auf dem Startbildschirm.", "Today's spending and km right on the home screen.")
    ] },
    { sec: ["Dein Wort", "Your word"], qs: [
      { id: "i_top", t: ["Deine Top 3 — was soll als Nächstes kommen?", "Your top 3 — what should come next?"], text: true },
      { id: "i_more", t: ["Was fehlt noch? Egal wie verrückt.", "What's still missing? However crazy."], text: true },
      { id: "name", t: ["Dein Name (optional)", "Your name (optional)"], short: true }
    ] }
  ];
  // NZ-Apps-Umfrage: welche Apps nutzt er — und was davon soll in TripCash?
  var V3A = [["In TripCash!", "Into TripCash!"], ["Nutze ich, bleibt extra", "Use it, keep separate"], ["Nutze ich nicht", "Don't use it"]];
  function A(id, de, en, dde, den) { return { id: id, t: [de, en], d: [dde, den], o: V3A, small: true, three: true }; }
  var NZAPPS = [
    { sec: ["Unterwegs & Camping", "On the road & camping"], qs: [
      A("a_campermate", "CamperMate", "CamperMate", "Campingplätze, Toiletten, Dump Stations, Wasser, Wi-Fi.", "Campsites, toilets, dump stations, water, Wi-Fi."),
      A("a_rankers", "Rankers", "Rankers", "Campingplätze mit Bewertungen.", "Campsites with reviews."),
      A("a_wikicamps", "WikiCamps", "WikiCamps", "Camping-Datenbank, auch offline.", "Camping database, offline too."),
      A("a_doc", "DOC / Great Walks", "DOC / Great Walks", "Hütten, Great Walks, DOC-Campingplätze buchen.", "Huts, Great Walks, DOC campsites."),
      A("a_planmywalk", "Plan My Walk (NZ Mountain Safety)", "Plan My Walk (NZ Mountain Safety)", "Wanderungen planen, Wetter- und Sicherheitsinfos.", "Plan hikes, weather and safety info."),
      A("a_aa", "AA Traveller / AA", "AA Traveller / AA", "Reiseinfos, Pannenhilfe, Routen.", "Travel info, roadside help, routes."),
      A("a_nzta", "NZTA Journey Planner / Verkehrsinfo", "NZTA Journey Planner / traffic", "Straßensperrungen, Baustellen, Verkehr.", "Road closures, roadworks, traffic.")
    ] },
    { sec: ["Karten & Wetter", "Maps & weather"], qs: [
      A("a_gmaps", "Google Maps", "Google Maps", "Navigation, Orte, Öffnungszeiten.", "Navigation, places, opening hours."),
      A("a_mapsme", "Maps.me / Organic Maps", "Maps.me / Organic Maps", "Offline-Karten.", "Offline maps."),
      A("a_metservice", "MetService", "MetService", "Wetter in Neuseeland.", "NZ weather."),
      A("a_windy", "Windy", "Windy", "Wind, Regen, Wetterkarten.", "Wind, rain, weather maps."),
      A("a_tides", "Gezeiten-App", "Tide app", "Ebbe und Flut, z. B. für Strände und Ninety Mile Beach.", "Tides, e.g. for beaches and Ninety Mile Beach.")
    ] },
    { sec: ["Auto & Sprit", "Car & fuel"], qs: [
      A("a_gaspy", "Gaspy", "Gaspy", "Spritpreise in der Nähe vergleichen.", "Compare fuel prices nearby."),
      A("a_zapp", "Z App", "Z App", "Bei Z tanken, Rabatte.", "Fuel at Z, discounts."),
      A("a_bp", "BPme / AA Smartfuel", "BPme / AA Smartfuel", "Bei BP tanken, Rabatte sammeln.", "Fuel at BP, collect discounts."),
      A("a_trademe", "Trade Me", "Trade Me", "Autos, Jobs, Sachen kaufen und verkaufen.", "Cars, jobs, buying and selling stuff.")
    ] },
    { sec: ["Geld & Einkaufen", "Money & shopping"], qs: [
      A("a_asb", "ASB Mobile Banking", "ASB Mobile Banking", "Konto, Karten, Überweisungen.", "Account, cards, transfers."),
      A("a_wise", "Wise", "Wise", "Geld wechseln und schicken.", "Exchange and send money."),
      A("a_splitwise", "Splitwise", "Splitwise", "Ausgaben mit Freunden teilen.", "Share costs with friends."),
      A("a_woolworths", "Woolworths (Countdown)", "Woolworths (Countdown)", "Einkaufen, Angebote, Onecard.", "Groceries, specials, Onecard."),
      A("a_paknsave", "Pak'nSave / New World", "Pak'nSave / New World", "Einkaufen, Clubcard-Angebote.", "Groceries, Clubcard specials."),
      A("a_grabone", "GrabOne / Bookme", "GrabOne / Bookme", "Günstige Aktivitäten und Deals.", "Cheap activities and deals.")
    ] },
    { sec: ["Reisen & Übernachten", "Travel & stays"], qs: [
      A("a_booking", "Booking.com / Hostelworld", "Booking.com / Hostelworld", "Hostels und Unterkünfte buchen.", "Book hostels and stays."),
      A("a_airbnb", "Airbnb", "Airbnb", "Unterkünfte.", "Stays."),
      A("a_ferry", "Interislander / Bluebridge", "Interislander / Bluebridge", "Fähre zwischen Nord- und Südinsel.", "Ferry between North and South Island."),
      A("a_intercity", "InterCity", "InterCity", "Fernbusse.", "Long-distance buses."),
      A("a_airnz", "Air New Zealand / Jetstar", "Air New Zealand / Jetstar", "Inlandsflüge.", "Domestic flights."),
      A("a_at", "AT Mobile / Metlink", "AT Mobile / Metlink", "Öffis in Auckland / Wellington.", "Public transport in Auckland / Wellington."),
      A("a_uber", "Uber", "Uber", "Fahrten in der Stadt.", "Rides in town.")
    ] },
    { sec: ["Arbeit & Alltag", "Work & daily life"], qs: [
      A("a_jobs", "Backpacker Board / PickNZ / Seek", "Backpacker Board / PickNZ / Seek", "Jobs für Work & Travel, Fruit Picking.", "Work & travel jobs, fruit picking."),
      A("a_ird", "myIR (IRD)", "myIR (IRD)", "Steuer, IRD-Nummer, Steuer zurück.", "Tax, IRD number, tax refunds."),
      A("a_phone", "One NZ / Spark / 2degrees", "One NZ / Spark / 2degrees", "Handy-Guthaben und Datenpakete.", "Phone credit and data packs."),
      A("a_whatsapp", "WhatsApp / Facebook-Gruppen", "WhatsApp / Facebook groups", "Backpacker-Gruppen, Autos, Jobs, Tipps.", "Backpacker groups, cars, jobs, tips.")
    ] },
    { sec: ["Dein Wort", "Your word"], qs: [
      { id: "a_other", t: ["Welche Apps fehlen hier? (Name + wofür)", "Which apps are missing? (name + what for)"], text: true },
      { id: "a_top", t: ["Was wäre am geilsten direkt in TripCash?", "What would be coolest right inside TripCash?"], text: true },
      { id: "name", t: ["Dein Name (optional)", "Your name (optional)"], short: true }
    ] }
  ];
  var SVDEF = {
    s1: { data: function () { return SURVEY; }, key: "survey", sent: "surveySent", title: ["TripCash-Umfrage", "TripCash survey"], badge: ["Umfrage", "Survey"],
          intro: ["3 Minuten, alles freiwillig. Geht offline — am Ende schickst du die Antworten per WhatsApp.", "3 minutes, everything optional. Works offline — at the end you send your answers via WhatsApp."] },
    s2: { data: function () { return IDEAS; }, key: "survey2", sent: "survey2Sent", title: ["Ideen-Umfrage", "Ideas survey"], badge: ["Was kommt als Nächstes?", "What's next?"],
          intro: ["44 Ideen für TripCash. Tipp bei jeder an, ob du sie willst — die mit den meisten „Will ich!“ baue ich zuerst.", "44 ideas for TripCash. Tap whether you want each one — the most “Want it!” ones get built first."] },
    s3: { data: function () { return NZAPPS; }, key: "survey3", sent: "survey3Sent", title: ["NZ-Apps-Umfrage", "NZ apps survey"], badge: ["Deine Neuseeland-Apps", "Your New Zealand apps"],
          intro: ["Welche Apps nutzt du in Neuseeland — und was davon hättest du gern direkt in TripCash? Manches lässt sich nachbauen (z. B. Campingplätze, Wetter, Gezeiten), manches als Schnellstart-Knopf einbauen.", "Which apps do you use in NZ — and what would you like right inside TripCash? Some things can be rebuilt (e.g. campsites, weather, tides), others added as a quick-launch button."] }
  };
  var svKind = "s1";
  function svDef() { return SVDEF[svKind] || SVDEF.s1; }

  function svAll() { var a = []; svDef().data().forEach(function (sc) { sc.qs.forEach(function (q) { a.push(q); }); }); return a; }
  function svAnswers() { return Object.assign({}, R.getSettings()[svDef().key] || {}); }
  function svSet(id, v) { var a = svAnswers(); if (v === "" || v == null) delete a[id]; else a[id] = v; R.setSetting(svDef().key, a); }
  function svLabel(q, v) {
    if (q.text || q.short || q.scale) return String(v);
    var o = q.o[+v]; return o ? o[0] : String(v);
  }
  function svText() {
    var a = svAnswers();
    if (svKind === "s2" || svKind === "s3") {
      // nach Stimme sortiert: erste Antwort zuerst
      var s3 = svKind === "s3";
      var out = [(s3 ? "📱 NZ-Apps" : "💡 TripCash-Ideen") + (a.name ? " von " + a.name : "") + " (Version " + APP_VERSION + ")"];
      var heads = s3 ? ["🚀 In TripCash!", "📲 Nutze ich, bleibt extra", "🙅 Nutze ich nicht"] : ["🔥 Will ich!", "👍 Ganz nett", "🙅 Brauch ich nicht"];
      [0, 1, 2].forEach(function (vote) {
        var ids = [];
        svDef().data().forEach(function (sc) { sc.qs.forEach(function (q) { if (q.o && a[q.id] === String(vote)) ids.push(q.t[0]); }); });
        if (ids.length) out.push("", heads[vote] + " (" + ids.length + ")", ids.map(function (x) { return "• " + x; }).join("\n"));
      });
      if (a.i_top) out.push("", "🏆 Top 3: " + a.i_top);
      if (a.i_more) out.push("", "💭 Was fehlt: " + a.i_more);
      if (a.a_other) out.push("", "➕ Weitere Apps: " + a.a_other);
      if (a.a_top) out.push("", "🏆 Am geilsten in TripCash: " + a.a_top);
      return out.join("\n");
    }
    var lines = ["📝 TripCash-Umfrage" + (a.name ? " von " + a.name : "") + " (Version " + APP_VERSION + ")"];
    svDef().data().forEach(function (sc) {
      var part = sc.qs.filter(function (q) { return q.id !== "name" && a[q.id] != null && String(a[q.id]).trim() !== ""; });
      if (!part.length) return;
      lines.push("", "— " + sc.sec[0] + " —");
      part.forEach(function (q) { lines.push("• " + q.t[0] + ": " + svLabel(q, a[q.id]).trim() + (q.scale ? " von " + (q.scale === 5 ? 5 : 10) : "")); });
    });
    return lines.join("\n");
  }
  function svCount() {
    var a = svAnswers(), all = svAll().filter(function (q) { return !q.short; });
    return { n: all.filter(function (q) { return a[q.id] != null && String(a[q.id]).trim() !== ""; }).length, total: all.length };
  }
  function renderSurvey() {
    var a = svAnswers(), L = isEn() ? 1 : 0, c = svCount(), D = svDef();
    var body = '<div class="sv" translate="no">' +
      '<div class="sv-head"><span class="news-badge">' + esc(D.badge[L]) + "</span><p>" + esc(D.intro[L]) + "</p>" +
      '<div class="sv-prog"><i style="width:' + Math.round(c.n / c.total * 100) + '%"></i></div><small id="sv-count">' + c.n + " / " + c.total + "</small></div>";
    D.data().forEach(function (sc) {
      body += '<div class="nt-sec">' + esc(sc.sec[L]) + "</div>";
      var inCard = sc.qs[0].small;
      if (inCard) body += '<div class="sv-q">';
      sc.qs.forEach(function (q) {
        var v = a[q.id];
        var head = '<div class="sv-t">' + esc(q.t[L]) + (q.d ? '<small class="sv-d">' + esc(q.d[L]) + "</small>" : "") + "</div>";
        var ctl;
        if (q.text) ctl = '<textarea class="sv-in" data-sv="' + q.id + '" rows="3">' + esc(v || "") + "</textarea>";
        else if (q.short) ctl = '<input class="sv-in" type="text" maxlength="40" data-sv="' + q.id + '" value="' + esc(v || "") + '" />';
        else if (q.scale) {
          var st = q.scale === 5 ? 1 : 0;
          ctl = '<div class="sv-scale s' + q.scale + '">' + Array.apply(null, Array(q.scale)).map(function (_, i) {
            var val = String(i + st);
            return '<button class="' + (v === val ? "on" : "") + '" data-a="sv-pick" data-q="' + q.id + '" data-v="' + val + '">' + val + "</button>";
          }).join("") + '</div><div class="sv-ends"><span>' + esc(q.ends[0][L]) + "</span><span>" + esc(q.ends[1][L]) + "</span></div>";
        } else ctl = '<div class="sv-opts' + (q.three ? " three" : q.small ? " four" : "") + '">' + q.o.map(function (o, i) {
          return '<button class="chip' + (v === String(i) ? " on" : "") + '" data-a="sv-pick" data-q="' + q.id + '" data-v="' + i + '">' + esc(o[L]) + "</button>";
        }).join("") + "</div>";
        body += inCard ? '<div class="sv-row">' + head + ctl + "</div>" : '<div class="sv-q">' + head + ctl + "</div>";
      });
      if (inCard) body += "</div>";
    });
    body += "</div>";
    var foot = '<button class="btn" data-a="sv-send">' + (L ? "Send via WhatsApp" : "Per WhatsApp senden") + "</button>" +
      '<div class="btn-row" style="margin-top:8px"><button class="btn ghost sm" data-a="sv-share">' + (L ? "Other app …" : "Andere App …") + '</button><button class="btn ghost sm" data-a="sv-copy">' + (L ? "Copy" : "Kopieren") + "</button></div>";
    return sheet(D.title[L], body, { foot: foot });
  }
  function svDone(how) {
    R.setSetting(svDef().sent, Date.now());
    ui.sheet = null;
    showToast(how === "copy" ? (isEn() ? "Copied — paste it into WhatsApp. Thanks!" : "Kopiert — in WhatsApp einfügen. Danke!") : (isEn() ? "Thanks for your feedback!" : "Danke für dein Feedback!"));
    render();
  }

  /* ----- Was ist neu? (einmal nach jedem Update) ----- */
  // Neueste Version oben. Texte direkt zweisprachig, "todo" = was der Nutzer selbst tun sollte.
  var NEWS = [
    { v: "77", date: "2026-12-10", items: [
      { ic: "🔓", de: ["Wrapped mit deiner Polarsteps-Route", "Dein TripCash Wrapped wird freigeschaltet, sobald du deinen Polarsteps-Export importiert hast (Mehr → „Polarsteps importieren“) — dann fährt der Estima deine echte Route ab."],
                 en: ["Wrapped with your Polarsteps route", "Your TripCash Wrapped unlocks once you've imported your Polarsteps export (More → “Import Polarsteps”) — then the Estima drives your real route."], todo: true },
      { ic: "🧭", de: ["Deine Polarsteps-Route im Wrapped", "Hast du Polarsteps importiert, fährt der Estima im Wrapped deine echte GPS-Route ab, Poster und PDF zeigen sie auch — plus eine neue Folie mit deinem teuersten und günstigsten Ort."],
                 en: ["Your Polarsteps route in Wrapped", "If you imported Polarsteps, the Estima drives your real GPS route in Wrapped, and the poster and PDF show it too — plus a new slide with your priciest and cheapest place."] },
      { ic: "📸", de: ["Wrapped im Fotolook", "Dein Reise-Rückblick zeigt jetzt fotorealistische, KI-generierte Neuseeland-Szenen statt Zeichnungen: Morgennebel über den Hügeln, Lake Pukaki mit Aoraki, Gewitter an der Westküste, Pappeln im Herbst, Lagerfeuer unter der Milchstraße — mit sanftem Zoom und Tiefenwirkung, und in der ersten Folie fährt dein Estima ins Bild. Die Bilder laden beim ersten Öffnen (knapp 2 MB, im Datensparmodus deutlich weniger) und sind danach offline da."],
                 en: ["Wrapped goes photo-real", "Your trip recap now shows photo-real, AI-generated New Zealand scenes instead of drawings: morning mist over the hills, Lake Pukaki with Aoraki, a West Coast thunderstorm, autumn poplars, a campfire under the Milky Way — with a gentle zoom and depth, and your Estima drives into the first slide. The pictures load the first time you open it (just under 2 MB, much less in data saver mode) and work offline after that."] },
      { ic: "🎬", de: ["Wrapped mit Kino-Bewegung", "Große Schrift direkt im Bild statt Comic-Kästen: Die Zahlen rollen wie Walzen ein, die Folien wechseln mit Zoom und Unschärfe, Säulen stehen als 3D-Blöcke, und die Karte fliegt in 3D deiner Route nach. Der Kiwi ist jetzt eine 3D-Figur. Ist im System „Bewegung reduzieren“ an, bleibt alles ruhig."],
                 en: ["Wrapped in cinema mode", "Big type right on the picture instead of comic boxes: numbers roll in like reels, slides change with zoom and blur, bars stand as 3D blocks, and the map flies along your route in 3D. The kiwi is now a 3D figure. With “reduce motion” switched on in your system, everything stays still."] },
      { ic: "🖼️", de: ["Reise-Poster zum Teilen", "Deine Reise als Bild im Story-Format (1080 × 1920): Neuseeland-Karte mit deiner Route, Ausgaben, Ø pro Tag, Top-Kategorien, gefahrene km, Verdient gegen Ausgegeben, teuerster Tag, günstigste Woche, Lieblingsladen. Dunkel oder hell — direkt per WhatsApp oder Instagram teilen."],
                 en: ["Trip poster to share", "Your trip as a story-format picture (1080 × 1920): NZ map with your route, spending, Ø a day, top categories, km driven, earned vs. spent, priciest day, cheapest week, favourite shop. Dark or light — share straight to WhatsApp or Instagram."] },
      { ic: "📄", de: ["PDF-Reisebericht", "Mehrere A4-Seiten: Übersicht mit Karte, Kategorien, Monate, Arbeit & Lohn, Kilometer und die Liste aller Ausgaben. Wird komplett auf dem Handy erstellt, auch offline — dann teilen oder speichern. Zu finden in der Statistik, unter Mehr → Teilen und im NZ-Tab."],
                 en: ["PDF trip report", "Several A4 pages: overview with map, categories, months, work & pay, kilometres and a list of every expense. Made entirely on your phone, offline too — then share or save. Find it in Stats, under More → Share and in the NZ tab."] },
    ] },
    { v: "76", date: "2026-12-10", items: [
      { ic: "🛠️", de: ["Polarsteps-Route bleibt gespeichert", "Fehler behoben: Die importierte Polarsteps-Route war nach dem Schließen der App wieder weg. Jetzt bleibt sie. Bitte einmal neu importieren (Mehr → „Polarsteps importieren“)."],
                 en: ["Polarsteps route stays saved", "Bug fixed: your imported Polarsteps route was gone after closing the app. Now it stays. Please import it once more (More → “Import Polarsteps”)."], todo: true }
    ] },
    { v: "75", date: "2026-12-09", items: [
      { ic: "🧭", de: ["Polarsteps: auch riesige Exporte", "Der Polarsteps-Export darf jetzt mehrere GB groß sein (alle Fotos von 300+ Tagen). TripCash holt sich nur die Route und die Orte aus der ZIP und lässt die Fotos liegen — kein Entpacken mehr nötig, dauert nur Sekunden."],
                 en: ["Polarsteps: even huge exports", "Your Polarsteps export can now be several GB (all photos from 300+ days). TripCash only takes the route and places from the ZIP and leaves the photos alone — no more unzipping, takes just seconds."] },
      { ic: "🗺️", de: ["GPS-Spur in voller Detailtiefe", "Die Route bleibt jetzt kurvengenau (auf ~12 m) — jede Serpentine, jeder Abstecher. Sie wird platzsparend gespeichert. Wer schon importiert hat: einfach nochmal importieren."],
                 en: ["GPS track in full detail", "The route now keeps every curve (to ~12 m) — every switchback, every detour. It's stored compactly. Already imported? Just import again."], todo: true }
    ] },
    { v: "74", date: "2026-12-09", items: [
      { ic: "📖", de: ["Anleitungen mit Bildern", "Schritt für Schritt mit gezeichneten Handy-Bildern: „Heute“ als Widget (Schalter, Extra-Icons, Umzug zu Chrome) und wo es den Polarsteps-Export gibt. TripCash erkennt, ob du Samsung Internet oder Chrome nutzt, und zeigt den passenden Weg zuerst. Unter Mehr → „Anleitungen mit Bildern“, in „Heute ⚡“ und beim Polarsteps-Import."],
                 en: ["Guides with pictures", "Step by step with drawn phone pictures: “Today” as a widget (switch, extra icons, moving to Chrome) and where to get your Polarsteps export. TripCash detects whether you use Samsung Internet or Chrome and shows the right way first. Under More → “Guides with pictures”, in “Today ⚡” and in the Polarsteps import."] }
    ] },
    { v: "73", date: "2026-12-09", items: [
      { ic: "↩️", de: ["Zurück-Taste vom Handy", "Die Zurück-Taste (bzw. Zurück-Wischen) schließt jetzt erst das offene Fenster, die Karte oder „Heute“ und springt zur Übersicht — statt TripCash gleich zu beenden. Erst auf der Übersicht geht die App zu."],
                 en: ["Phone back button", "The back button (or back swipe) now first closes the open window, the map or “Today” and jumps to the overview — instead of closing TripCash right away. Only on the overview does the app close."] }
    ] },
    { v: "72", date: "2026-12-09", items: [
      { ic: "⚡", de: ["TripCash-Icon = dein Widget", "Neuer Schalter: „Beim Öffnen direkt ‚Heute‘ zeigen“ (in „Heute ⚡“ oder unter Mehr). Dann landest du beim Antippen des TripCash-Icons sofort bei Ausgaben und km von heute — mit großen Knöpfen für Ausgabe, Tanken und km-Stand. Klappt in jedem Browser, auch in Samsung Internet. Nach 20 Minuten Pause startet TripCash wieder mit „Heute“."],
                 en: ["TripCash icon = your widget", "New switch: “Open straight to ‘Today’” (in “Today ⚡” or under More). Tapping the TripCash icon then takes you right to today's spending and km — with big buttons for expense, fuel and odometer. Works in every browser, Samsung Internet too. After a 20-minute break TripCash starts with “Today” again."], todo: true }
    ] },
    { v: "71", date: "2026-12-08", items: [
      { ic: "📲", de: ["Verknüpfungen: so geht's", "In „Heute ⚡“ steht jetzt Schritt für Schritt, wie die Verknüpfungen aufs Handy kommen: TripCash über Chrome installieren, lange aufs Icon drücken, Verknüpfung auf den Startbildschirm ziehen. Fehlt das Menü noch: in Chrome about://webapks öffnen und bei TripCash auf „Update“ tippen."],
                 en: ["Shortcuts: how it works", "“Today ⚡” now explains step by step how to get the shortcuts: install TripCash via Chrome, long-press the icon, drag a shortcut onto your home screen. Menu still missing? Open about://webapks in Chrome and tap “Update” next to TripCash."] },
      { ic: "🧭", de: ["Polarsteps-Export genauer erklärt", "Wo es den Export gibt: polarsteps.com → Einstellungen → Privacy → „Download my data“ → „Start my archive“. Polarsteps schickt dir einen Link per Mail — die ZIP dann unter Mehr → „Polarsteps importieren“ wählen."],
                 en: ["Polarsteps export explained", "Where to get the export: polarsteps.com → Settings → Privacy → “Download my data” → “Start my archive”. Polarsteps emails you a link — then pick the ZIP under More → “Import Polarsteps”."] }
    ] },
    { v: "70", date: "2026-12-08", items: [
      { ic: "🧭", de: ["Polarsteps importieren", "Unter Mehr → „Polarsteps importieren“ deinen Polarsteps-Export (ZIP oder trip.json + locations.json) wählen. Deine echte Route erscheint auf der Karte, dazu Kosten pro Ort (z. B. Queenstown: 4 Tage, Ø 95 $/Tag) und die GPS-Kilometer."],
                 en: ["Import Polarsteps", "Under More → “Import Polarsteps” pick your Polarsteps export (ZIP or trip.json + locations.json). Your real route shows up on the map, plus cost per place (e.g. Queenstown: 4 days, Ø $95/day) and your GPS kilometres."] },
      { ic: "📍", de: ["Orte automatisch ergänzen", "Ausgaben ohne Ort bekommen mit einem Tipp den Polarsteps-Ort vom selben Tag — dann landen sie auch auf der Karte und in der Statistik „Nach Ort“."],
                 en: ["Fill in places automatically", "Expenses without a place get the Polarsteps place from that day with one tap — so they show up on the map and in the “By place” stats too."] }
    ] },
    { v: "69", date: "2026-12-07", items: [
      { ic: "⚡", de: ["„Heute“ — dein Schnell-Widget", "Ausgaben und Kilometer auf einen Blick: heute ausgegeben (mit Ampel gegen deinen Schnitt bzw. dein Tagesbudget), letzte 7 Tage als Balken, Tacho mit „+123 km heute“ — und große Knöpfe für Ausgabe, Tanken und km-Stand. Ein Tipp auf „Heute ⚡“ oben in der Übersicht."],
                 en: ["“Today” — your quick widget", "Spending and kilometres at a glance: spent today (with a traffic light against your average or daily budget), the last 7 days as bars, odometer with “+123 km today” — plus big buttons for expense, fuel and odometer. Tap “Today ⚡” at the top of the overview."] },
      { ic: "📲", de: ["Verknüpfungen fürs Handy", "Lange aufs TripCash-Icon drücken → Heute, + Ausgabe, Tanken, Kilometer. Eine davon auf den Startbildschirm ziehen, dann hast du ein eigenes Icon, das direkt dorthin springt — fast wie ein Widget."],
                 en: ["Phone shortcuts", "Long-press the TripCash icon → Today, + Expense, Fuel, Odometer. Drag one onto your home screen for its own icon that jumps straight there — almost like a widget."] }
    ] },
    { v: "68", date: "2026-12-05", items: [
      { ic: "🏦", de: ["ASB-Kontoauszug einlesen", "In der ASB-App bzw. im Internet-Banking die Umsätze als CSV exportieren und unter Mehr → „Aus Excel importieren“ wählen. TripCash sortiert: Neu (Tage ohne Einträge, angehakt), Lohn & Steuer zurück → Arbeit & Lohn, schon Eingetragenes und Überweisungen bleiben draußen."],
                 en: ["Import your ASB statement", "Export your transactions as CSV in ASB internet banking and pick it under More → “Import from Excel”. TripCash sorts it: new (days without entries, ticked), pay & tax back → Work & pay, already logged ones and transfers stay out."] },
      { ic: "🔍", de: ["Bank gegen App vergleichen", "An Tagen, die du schon erfasst hast, zeigt der Import „Bank 63,47 $ · App 30 $“ — so siehst du sofort, was du vergessen hast, und hakst nur das an. Läden werden erkannt (Pak'nSave → Essen/Supermarkt, Z → Sprit) samt Ort."],
                 en: ["Compare bank vs. app", "On days you already logged, the import shows “bank $63.47 · app $30” — so you see right away what you forgot and only tick that. Shops are recognised (Pak'nSave → food/supermarket, Z → fuel) including the place."] }
    ] },
    { v: "67", date: "2026-12-04", items: [
      { ic: "💼", de: ["Arbeit & Lohn", "Deine Lohnzahlungen pro Job — DCF, Prokiwi, Pieters, Terrakiwi: verdient gegen ausgegeben (deine Bilanz), Lohn pro Woche als Balken, beste Woche, Ø pro Woche. Unter Mehr → Arbeit & Lohn, im NZ-Tab und auf der Übersicht."],
                 en: ["Work & pay", "Your pay per job — DCF, Prokiwi, Pieters, Terrakiwi: earned vs. spent (your balance), pay per week as bars, best week, Ø per week. Under More → Work & pay, in the NZ tab and on the overview."] },
      { ic: "📥", todo: true, de: ["Lohn aus deiner Excel holen", "Deine Spalte „Einnahmen / Wo / Zeitraum“ wird jetzt mit importiert (34 Zahlungen), Rückzahlungen von Freunden auch. Excel einfach nochmal in die Reise importieren — Ausgaben werden nicht doppelt angelegt."],
                 en: ["Get your pay from Excel", "Your “Einnahmen / Wo / Zeitraum” column is now imported too (34 payments), money paid back by friends as well. Just import the Excel into your trip again — expenses won't be duplicated."] },
      { ic: "🗺️", de: ["Campingplätze auf der Karte, 100 km", "Alle Plätze bis 100 km jetzt auch auf einer Karte (🟢 gratis, 🔵 DOC). Neu dabei: Freedom-Stellplätze und Plätze ohne Namen — da fehlten z. B. bei Greymouth einige. Einmal „Aktualisieren“ tippen."],
                 en: ["Campsites on a map, 100 km", "All spots up to 100 km now on a map too (🟢 free, 🔵 DOC). New: freedom camping spots and unnamed sites — some were missing e.g. around Greymouth. Tap “Update” once."] },
      { ic: "🔧", de: ["Wetter & Plätze laden zuverlässiger", "Klappt ein Dienst nicht, probiert TripCash automatisch Ersatz-Server. Und statt „kein Internet“ steht jetzt der echte Grund da — falls es nochmal hakt, bitte Screenshot schicken."],
                 en: ["Weather & campsites load more reliably", "If a service fails, TripCash tries backup servers automatically. And instead of “no internet” you now see the real reason — if it still fails, please send a screenshot."] },
      { ic: "🧾", de: ["Steuer-Rückerstattung schätzen", "Trag bei einer Zahlung Brutto und Steuer (PAYE) vom Payslip ein — TripCash rechnet mit den NZ-Steuersätzen aus, was du pro Steuerjahr (1.4.–31.3.) ungefähr zurückbekommst. Mit Stunden auch dein Stundenlohn."],
                 en: ["Estimate your tax refund", "Add gross and tax (PAYE) from a payslip — TripCash uses the NZ tax rates to estimate what you get back per tax year (1 Apr – 31 Mar). Add hours for your hourly rate too."] }
    ] },
    { v: "66", date: "2026-12-03", items: [
      { ic: "🥝", de: ["YourTripNZ erklärt", "Was der Neuseeland-Modus alles kann — Wetter, Campingplätze, deine Arbeitsorte, Orte auf der Karte — und wie du ihn ein- und ausschaltest."],
                 en: ["YourTripNZ explained", "Everything the New Zealand mode can do — weather, campsites, your workplaces, places on the map — and how to switch it on and off."],
        act: ["nz-guide", "So funktioniert YourTripNZ →", "How YourTripNZ works →"] }
    ] },
    { v: "65", date: "2026-12-03", items: [
      { ic: "🌦️", de: ["Wetter im NZ-Tab", "7-Tage-Vorhersage für deinen Standort mit Regen, Wind und UV — und Tipps wie „Starker Wind, Vorsicht mit dem Van“. Einmal mit Internet laden, dann offline lesbar."],
                 en: ["Weather in the NZ tab", "7-day forecast for where you are with rain, wind and UV — plus tips like “strong wind, careful with the van”. Load once with internet, then readable offline."] },
      { ic: "🏕️", de: ["Campingplätze & Hütten in der Nähe", "DOC-Plätze, Stellplätze und Hütten im Umkreis von 40 km, sortiert nach Entfernung. Filter: DOC, Gratis, Hütten — ein Tipp öffnet Google Maps."],
                 en: ["Campsites & huts nearby", "DOC campsites, campervan spots and huts within 40 km, sorted by distance. Filters: DOC, free, huts — one tap opens Google Maps."] },
      { ic: "🍒", de: ["Deep Creek Fruits & Pieters gefunden", "Deep Creek Fruits liegt bei Tarras (Kirschen am Lindis River), Pieters Horticulture vorerst bei Te Puke. Und Reisetage wie „Prokiwi (→ Waihi Beach → Thames)“ landen jetzt beim Ziel."],
                 en: ["Deep Creek Fruits & Pieters found", "Deep Creek Fruits is near Tarras (cherries on the Lindis River), Pieters Horticulture at Te Puke for now. And travel days like “Prokiwi (→ Waihi Beach → Thames)” now land at the destination."] }
    ] },
    { v: "64", date: "2026-12-02", items: [
      { ic: "🥝", de: ["Terrakiwi & Prokiwi auf der Karte", "Deine Arbeitsorte erscheinen jetzt bei Te Puke. Unter Mehr → Orte kannst du die genaue Plantage einmal setzen — gilt dann für alle Tage dort."],
                 en: ["Terrakiwi & Prokiwi on the map", "Your workplaces now show up at Te Puke. Under More → Places you can set the exact orchard once — it then applies to all days there."] },
      { ic: "📍", de: ["Viel mehr Orte erkannt", "Mit Internet sucht TripCash unbekannte Orte aus deiner Tabelle (Omarama, Lake Pukaki, Jackson Bay …) selbst. Was dann noch fehlt, setzt du unter Mehr → Orte mit einem Tipp auf die Karte."],
                 en: ["Many more places recognised", "With internet, TripCash looks up unknown places from your sheet (Omarama, Lake Pukaki, Jackson Bay …) by itself. Anything still missing you set under More → Places with one tap on the map."] }
    ] },
    { v: "63", date: "2026-12-02", items: [
      { ic: "🥝", de: ["YourTripNZ — der Neuseeland-Modus", "Unter Mehr → Extras einschalten: TripCash heißt dann YourTripNZ und bekommt einen NZ-Tab: deine letzten Orte direkt in Google Maps, beim Eintragen „In Google Maps öffnen“ und optional ein Schnellstart für deine NZ-Apps. Als Nächstes kommen DOC-Campingplätze, Wetter, Lohn und ASB-Import. Ausschalten = alles wie vorher. Kein WeChat, versprochen."],
                 en: ["YourTripNZ — the New Zealand mode", "Switch it on under More → Extras: TripCash becomes YourTripNZ with an NZ tab: your recent places straight in Google Maps, “Open in Google Maps” when logging, and an optional quick launch for your NZ apps. Next up: DOC campsites, weather, wages and ASB import. Switch off = everything as before. Not WeChat, promised."] }
    ] },
    { v: "62", date: "2026-12-02", items: [
      { ic: "🔥", de: ["Heatmap — dein Wunsch Nr. 1", "In der Statistik: ein Kalender, in dem jeder Tag nach Ausgaben gefärbt ist (antippen für Details) — mit Kilometer-Extra auch für gefahrene km. Auf der Karte: „🔥 Heatmap“ zeigt, wo das meiste Geld geblieben ist."],
                 en: ["Heatmap — your wish no. 1", "In stats: a calendar where each day is coloured by spending (tap for details) — with the km extra also for km driven. On the map: “🔥 Heatmap” shows where most of the money went."] }
    ] },
    { v: "61", date: "2026-12-02", items: [
      { ic: "🧾", de: ["Scanner liest echte Bons viel besser", "Getestet an deinen Bons von The Warehouse, Supercheap Auto, Noel Leeming und Kmart: TripCash schneidet den Bon aus dem Foto aus, dreht seitliche Fotos von selbst, schärft blassen Druck und prüft die Summe mit der GST (15 %). Ergebnis: alle Summen, Daten und Läden richtig."],
                 en: ["Scanner reads real receipts much better", "Tested with your receipts from The Warehouse, Supercheap Auto, Noel Leeming and Kmart: TripCash crops the receipt from the photo, rotates sideways photos by itself, sharpens faint print and checks the total against the GST (15 %). Result: all totals, dates and shops right."] },
      { ic: "📱", de: ["NZ-Apps-Umfrage", "Welche Neuseeland-Apps nutzt du — und was davon willst du direkt in TripCash? Unter Mehr → NZ-Apps-Umfrage oder in der Glocke."],
                 en: ["NZ apps survey", "Which NZ apps do you use — and what would you like inside TripCash? Under More → NZ apps survey or in the bell."] }
    ] },
    { v: "60", date: "2026-12-02", items: [
      { ic: "💡", de: ["Ideen-Umfrage", "44 Ideen für die nächsten Versionen — von Lohn & Stundenzettel über Liter-Verbrauch bis Spotify-Wrapped-Rückblick. Tipp an, was du willst, und schick es per WhatsApp. Unter Mehr → Ideen-Umfrage oder in der Glocke."],
                 en: ["Ideas survey", "44 ideas for the next versions — from wages & timesheets to fuel consumption and a Spotify-Wrapped-style review. Tap what you want and send it via WhatsApp. Under More → Ideas survey or in the bell."] },
      { ic: "📷", de: ["Tacho per Foto", "Im Kilometer-Fenster: „Foto vom Tacho“ — TripCash liest den Kilometerstand und nimmt die Zahl, die zu deinem letzten Stand passt (Tageskilometer und Uhrzeit werden ignoriert). Bitte kurz prüfen, dann speichern."],
                 en: ["Odometer by photo", "In the kilometres sheet: “Photo of the odometer” — TripCash reads the number and picks the one that fits your last reading (trip meter and clock are ignored). Check quickly, then save."] }
    ] },
    { v: "59", date: "2026-12-02", items: [
      { ic: "🤯", de: ["Über 1000 Kilometer-Fakten", "Rund 250 Vergleiche — Berge, Türme, Brücken, Tunnel, Rennstrecken, Flüsse, Traumstraßen, Tiere, Züge, Raumsonden — jeweils aus sechs Blickwinkeln: deine km seit dem ersten Stand, der ganze Tacho, Ø pro Tag, dieser Monat, diese Woche und dein letzter Fahrtag. Keiner wiederholt sich, bis du alle gesehen hast."],
                 en: ["Over 1000 kilometre facts", "About 250 comparisons — mountains, towers, bridges, tunnels, race tracks, rivers, dream roads, animals, trains, space probes — each from six angles: your km since the first reading, the whole odometer, Ø per day, this month, this week and your last driving day. None repeats until you've seen them all."] },
      { ic: "🚐", de: ["Tacho und deine km getrennt", "Gerechnet wird ab deinem ersten Stand — das bist du gefahren. Der Tacho-Gesamtstand deines Autos steht zusätzlich daneben."],
                 en: ["Odometer and your km separately", "Your km count from your first reading — that's what you drove. Your car's total odometer is shown next to it."] }
    ] },
    { v: "58", date: "2026-12-02", items: [
      { ic: "📋", de: ["Alle Kilometerstände", "Die Liste im Kilometer-Fenster zeigt jetzt alle Stände (nicht nur die letzten 60), nach Monaten gruppiert — mit den gefahrenen km pro Monat."],
                 en: ["All odometer readings", "The list in the kilometres sheet now shows every reading (not just the last 60), grouped by month — with km driven per month."] }
    ] },
    { v: "57", date: "2026-12-02", items: [
      { ic: "🎲", de: ["Über 100 Kilometer-Fakten", "Vom Mars über die Transsib und den Milford Track bis zu allen Schafen Neuseelands hintereinander. TripCash zeigt zuerst die, die du noch nicht kennst — so gibt es jeden Tag neue."],
                 en: ["Over 100 kilometre facts", "From Mars to the Trans-Siberian, the Milford Track and all of NZ's sheep in a row. TripCash shows the ones you haven't seen first — so there's something new every day."] }
    ] },
    { v: "56", date: "2026-12-02", items: [
      { ic: "🌙", de: ["Verrückte Kilometer-Fakten", "Deine gefahrenen km im Vergleich: so viel Prozent der Strecke zum Mond, x-mal Leipzig–Berlin, die ganze Berliner Mauer, ganz Neuseeland auf dem SH1 … Jedes Mal etwas anderes — oder auf 🎲 tippen."],
                 en: ["Crazy kilometre facts", "Your km compared: percent of the way to the Moon, times Leipzig–Berlin, the whole Berlin Wall, all of NZ on SH1 … Something new each time — or tap 🎲."] }
    ] },
    { v: "55", date: "2026-12-02", items: [
      { ic: "🚗", de: ["Neu: Kilometerstand", "Unter Mehr → Extras einschalten. Dann trägst du täglich den Tacho ein, TripCash rechnet gefahrene km, Ø pro Tag und was dich der Sprit pro km kostet. Deine Liste aus Samsung Notes kannst du einfach einfügen."],
                 en: ["New: odometer", "Switch it on under More → Extras. Log your odometer daily and TripCash works out km driven, Ø per day and what fuel costs you per km. You can paste your list from Samsung Notes."] }
    ] },
    { v: "54", date: "2026-12-02", items: [
      { ic: "📶", de: ["Laden-Pin auch nach Funkloch", "Scannst du ohne Internet, merkt sich TripCash den Laden und sucht ihn automatisch, sobald du wieder Netz hast. Danach sitzt der Pin auf der Karte genau beim Geschäft."],
                 en: ["Shop pin even after a dead zone", "If you scan without internet, TripCash remembers the shop and looks it up automatically once you're back online. The map pin then sits right at the shop."] },
      { ic: "💲", de: ["Scanner: Dollar bleibt Dollar", "Ein verschwommenes „$“ wurde manchmal als „£“ gelesen und dann umgerechnet (314 $ → 754 $). In Neuseeland wechselt der Scanner jetzt nur noch bei eindeutigem Code (GBP, EUR …) die Währung. Auch „noel lee…“ wird als Noel Leeming erkannt."],
                 en: ["Scanner: dollars stay dollars", "A blurry “$” was sometimes read as “£” and then converted (314 $ → 754 $). In New Zealand the scanner now only switches currency on a clear code (GBP, EUR …). “noel lee…” is now recognised as Noel Leeming too."] },
      { ic: "📅", de: ["Monate und Wochen antippen", "In der Statistik sind die Monats- und Wochenbalken nach Kategorie gefärbt, darunter steht, wofür am meisten draufging. Antippen zeigt den Monat: Tagesschnitt im Vergleich zur Reise, jeder Tag als Balken (antippbar), Aufteilung und die größten Ausgaben."],
                 en: ["Tap months and weeks", "In the stats, month and week bars are coloured by category, with the biggest category below. Tap to open the month: daily average vs. the trip, every day as a bar (tappable), the split and the biggest expenses."] },
      { ic: "↩️", de: ["Du bleibst, wo du warst", "Nach Bearbeiten, Speichern oder Schließen (✕) bist du wieder genau an der Stelle — in der Liste, Übersicht, Statistik und auch im geöffneten Tag. Jeder Tab merkt sich seine Position; nochmal auf den Tab tippen springt nach oben."],
                 en: ["You stay where you were", "After editing, saving or closing (✕) you're back at exactly the same spot — in the list, overview, stats and the opened day. Each tab remembers its position; tap the tab again to jump to the top."] }
    ] },
    { v: "53", date: "2026-12-02", items: [
      { ic: "📍", de: ["Laden auf der Karte — auch ohne Adresse", "Steht keine Straße auf dem Bon, sucht TripCash (mit Internet) das Geschäft im erkannten Ort, z. B. „Countdown Queenstown“, und setzt den Pin genau dorthin. Gibt es mehrere Filialen und keinen Stadtteil, bleibt der Pin auf dem Ort — lieber ungenau als falsch."],
                 en: ["Shop on the map — even without an address", "If there's no street on the receipt, TripCash (with internet) looks for the shop in the recognised town, e.g. “Countdown Queenstown”, and pins it exactly. With several branches and no suburb, the pin stays on the town — better vague than wrong."] }
    ] },
    { v: "52", date: "2026-12-02", items: [
      { ic: "📲", de: ["Als App installieren", "Ein Tipp auf „Installieren“ auf der Übersicht legt TripCash auf deinen Startbildschirm: eigenes Icon, Vollbild, ohne Browserleiste."],
                 en: ["Install as an app", "Tap “Install” on the overview to put TripCash on your home screen: own icon, full screen, no browser bar."] },
      { ic: "📊", de: ["Excel wie deine Tabelle", "Der Export hat jetzt als erstes Blatt eine Tagestabelle wie deine: eine Zeile pro Tag mit Ort, Sonstige, Tank, Transport, Unterkunft, Aktivitäten, Essen, Einkauf, Gesamt und Anmerkungen. Vorab-Käufe stehen extra."],
                 en: ["Excel like your sheet", "The export now starts with a daily sheet like yours: one row per day with place, other, fuel, transport, stay, activities, food, shopping, total and notes. Prepaid purchases are listed separately."] },
      { ic: "🛡️", de: ["Sicherung mit einem Tipp", "„Sicherung an mich schicken“ öffnet WhatsApp, Mail oder Google Drive mit der Sicherungsdatei. Wenn eine fällig ist, steht der Knopf direkt auf der Übersicht."],
                 en: ["Backup in one tap", "“Send backup to myself” opens WhatsApp, mail or Google Drive with the backup file. When one is due, the button sits right on the overview."] },
      { ic: "🔍", de: ["Tag antippen: wofür ging das Geld drauf?", "In der Statistik sind die Balken jetzt nach Kategorien gefärbt. Ein Tipp auf einen Tag zeigt die Aufteilung wie in deiner Excel-Zeile (Tank, Essen, Einkauf …) und alle Einträge des Tages, mit Pfeilen zum Vortag und nächsten Tag."],
                 en: ["Tap a day: where did the money go?", "In the stats the bars are now coloured by category. Tapping a day shows the split like your Excel row (fuel, food, shopping …) and all entries of that day, with arrows to the previous and next day."] },
      { ic: "🧹", de: ["Doppelte und Kontext beim Import", "Steht am selben Tag derselbe Betrag in zwei Spalten, fragt der Import nach. „Camping pot“ ist jetzt Einkauf statt Unterkunft. Und die Liste bleibt an ihrer Stelle, wenn du etwas bearbeitest und schließt."],
                 en: ["Duplicates and context when importing", "If the same amount sits in two columns on the same day, the import asks. “Camping pot” is now shopping, not stay. And the list keeps its position when you edit something and close it."] },
      { ic: "🏪", de: ["Scanner erkennt mehr Geschäfte", "Auch wenn der Name verschwommen gedruckt ist (z. B. „C0untd0wn“ oder „Pak n Sav“)."],
                 en: ["Scanner recognises more shops", "Even when the name is printed blurry (e.g. “C0untd0wn” or “Pak n Sav”)."] }
    ] },
    { v: "51", date: "2026-12-02", items: [
      { ic: "🍕", todo: true, de: ["Excel-Anmerkungen am richtigen Betrag", "„pizza hut“ hing bisher an der größten Ausgabe des Tages (z. B. Tanken 70 $). Jetzt kommt jede Anmerkung zur passenden Spalte: Pizza → Essen, Parken → Sonstige, Rugby → Aktivitäten. Bitte die Excel-Reise löschen und neu importieren — dann stimmen auch Datum und NZ$."],
                              en: ["Excel notes on the right amount", "“pizza hut” used to sit on the day's biggest expense (e.g. fuel $70). Now each note goes to the matching column: pizza → food, parking → other, rugby → activities. Please delete the Excel trip and import it again — that also fixes dates and NZ$."] },
      { ic: "🗺️", de: ["Karte: alle Ausgaben eines Orts", "Im Fenster auf der Karte zeigt „Alle … zeigen“ jetzt die komplette Liste."],
                 en: ["Map: every expense at a place", "In the map popup, “Show all …” now opens the full list."] }
    ] },
    { v: "50", date: "2026-12-01", items: [
      { ic: "📝", de: ["Umfrage direkt in der App", "Ohne Anmeldung: ausfüllen, auf „Per WhatsApp senden“ tippen, fertig. Zu finden in der Glocke oder unter Mehr → Umfrage."],
                 en: ["Survey right in the app", "No login: fill it in, tap “Send via WhatsApp”, done. Find it in the bell or under More → Survey."] },
      { ic: "📍", de: ["Scanner erkennt mehr Orte", "Auch Stadtteile wie „Mt Roskill, Auckland“ oder „Te Rapa, Hamilton“ und Lesefehler wie „Aucklend“. Mit Internet sucht TripCash die Adresse vom Bon und setzt den Pin genau auf den Laden."],
                 en: ["Scanner finds more places", "Suburbs like “Mt Roskill, Auckland” or “Te Rapa, Hamilton” and misreads like “Aucklend”. With internet, TripCash looks up the address on the receipt and pins the exact shop."] }
    ] },
    { v: "49", date: "2026-12-01", items: [
      { ic: "🔔", de: ["Mitteilungen", "Oben rechts gibt es jetzt eine Glocke: Hinweise zu Tageslimit, Budget, vergessenen Tagen, Wochenrückblick und Sicherung, dazu Nachrichten zu neuen Funktionen. Was du nicht willst, schaltest du dort ab."],
                 en: ["Notifications", "There is a bell at the top right: hints about your daily limit, budget, forgotten days, weekly review and backup, plus news about new features. Turn off what you don't want right there."] }
    ] },
    { v: "48", date: "2026-11-30", items: [
      { ic: "✦", de: ["Was ist neu?", "Nach jedem Update zeigt TripCash einmal kurz, was sich geändert hat. Nachlesen unter Mehr → Was ist neu?"],
                 en: ["What's new?", "After every update TripCash shows once what changed. Read it again under More → What's new?"] }
    ] },
    { v: "47", date: "2026-11-30", items: [
      { ic: "📅", todo: true, de: ["Datum stimmt jetzt in Neuseeland", "Vorher bekamen Einträge vor 13 Uhr den Vortag und Excel-Daten rutschten einen Tag zurück. Bitte die Excel-Reise löschen und neu importieren."],
                              en: ["Dates are now right in New Zealand", "Entries before 1 pm used to get the previous day and Excel dates slipped back one day. Please delete the Excel trip and import it again."] },
      { ic: "🧾", de: ["Bon nach Artikeln aufteilen", "Der Scanner erkennt die einzelnen Artikel. Jeder bekommt seine eigene Kategorie, z. B. Gaskartusche → Ausrüstung, Sonnenbrille → Kleidung."],
                 en: ["Split a receipt by item", "The scanner finds the single items. Each gets its own category, e.g. gas canister → gear, sunglasses → clothing."] },
      { ic: "💱", de: ["Excel-Import in NZ$", "Ist die Tabelle aus einem Land, schlägt der Import dessen Währung vor, auch wenn die Zellen als € formatiert sind."],
                 en: ["Excel import in NZ$", "If the sheet is from one country, the import suggests its currency, even if the cells are formatted as €."] },
      { ic: "📊", de: ["Statistik für lange Reisen", "Die Tageskurve lässt sich wischen, Ausreißer werden gekappt, dazu kommt „Pro Monat“."],
                 en: ["Stats for long trips", "The daily chart scrolls, outliers are capped, plus a new “Per month” view."] }
    ] }
    ,
    { v: "46", date: "2026-11-30", items: [
      { ic: "🧾", de: ["Excel: nur die aktuelle Reise", "Bei mehreren Blättern ist nur das mit den neuesten Daten vorausgewählt. Die Reise beginnt am ersten Tag mit Tagesausgaben, Käufe davor zählen als Vorab-Kosten."],
                 en: ["Excel: only the current trip", "With several sheets, only the newest one is preselected. The trip starts on the first day with daily expenses; purchases before count as prepaid."] }
    ] },
    { v: "45", date: "2026-11-30", items: [
      { ic: "📊", de: ["Excel-Import für Tages-Tabellen", "Eine Zeile pro Tag mit Spalten je Kategorie wird verstanden, dazu Flüge, besondere Anschaffungen, Länder und Rückerstattungen. Der Scanner erkennt Datum und Geschäft besser."],
                 en: ["Excel import for daily sheets", "One row per day with a column per category is understood, plus flights, special purchases, countries and refunds. The scanner reads date and shop better."] }
    ] },
    { v: "44", date: "2026-11-30", items: [
      { ic: "⚡", de: ["Updates sofort", "Neue Versionen sind beim nächsten Öffnen da, nicht erst nach mehrmaligem Neustarten."],
                 en: ["Instant updates", "New versions show up the next time you open the app, not after several restarts."] }
    ] },
    { v: "43", date: "2026-11-30", items: [
      { ic: "🗺️", de: ["Karte mit Zahlungen", "Ortsnamen sind lesbar, die Ansicht bleibt beim Zoomen stehen, und jede Ausgabe sitzt mit Betrag auf der Karte."],
                 en: ["Map with payments", "Place names are readable, the view stays put when zooming, and every expense sits on the map with its amount."] }
    ] },
    { v: "42", date: "2026-11-30", items: [
      { ic: "🇬🇧", de: ["Englisch", "Die ganze App gibt es auf Deutsch und Englisch, umschaltbar unter Mehr."],
                 en: ["English", "The whole app is available in German and English, switch under More."] }
    ] },
    { v: "41", date: "2026-11-30", items: [
      { ic: "📍", de: ["Karte immer erreichbar", "Die Karte lässt sich auch ohne Einträge öffnen, z. B. zum Vorladen für offline."],
                 en: ["Map always available", "The map opens even without entries, e.g. to preload it for offline use."] }
    ] },
    { v: "40", date: "2026-11-30", items: [
      { ic: "✨", de: ["Aus Reisekasse wird TripCash", "Neuer Name überall in der App."], en: ["Reisekasse becomes TripCash", "New name everywhere in the app."] }
    ] },
    { v: "39", date: "2026-11-30", items: [
      { ic: "🧭", de: ["Zoombare Karte und Wegweiser-Design", "Interaktive Neuseeland-Karte bis auf Straßenebene, offline-fähig. Einheitliches Design in Nachtblau und Signalgelb."],
                 en: ["Zoomable map and signpost design", "Interactive New Zealand map down to street level, works offline. One consistent look in night blue and signal yellow."] }
    ] },
    { v: "38", date: "2026-11-30", items: [
      { ic: "⭐", de: ["Viele Extras", "Favoriten, Unterkategorien, Ausgaben verteilen und teilen, Vorab-Fixkosten, Kartengebühr, Bankbetrag, Tageslimit-Ampel, Wochenrückblick, Reisevergleich, Teilen-Bild, optionale PIN-Sperre und Sicherung."],
                 en: ["Lots of extras", "Favourites, subcategories, spreading and sharing costs, prepaid costs, card fee, bank amount, daily-limit traffic light, weekly review, trip comparison, share image, optional PIN lock and backup."] }
    ] },
    { v: "37", date: "2026-11-30", items: [
      { ic: "🇳🇿", de: ["Scanner für Neuseeland", "Der Bon-Scanner ist auf englische Kassenbons aus Neuseeland spezialisiert (GST, NZ-Ketten, $)."],
                 en: ["Scanner for New Zealand", "The receipt scanner specialises in English receipts from New Zealand (GST, NZ chains, $)."] }
    ] },
    { v: "36", date: "2026-11-29", items: [
      { ic: "🎨", de: ["Neues Design, Schnell-Eintrag, Scanner, Statistik", "Ausgaben mit Ziffernblock in Sekunden, Kassenbon-Scanner ohne Internet und viele Statistiken."],
                 en: ["New design, quick entry, scanner, stats", "Expenses in seconds with a number pad, an offline receipt scanner and lots of stats."] }
    ] },
    { v: "35", date: "2026-11-29", items: [
      { ic: "✈️", de: ["TripCash für dich allein — offline", "Die Reisekasse wird zur Solo-App ohne Server: alles bleibt auf dem Handy. Dazu Excel-Import und -Export und Datensicherung."],
                 en: ["TripCash just for you — offline", "The travel kitty becomes a solo app without a server: everything stays on your phone. Plus Excel import/export and backup."] }
    ] },
    { v: "1–34", date: "2026-07", items: [
      { ic: "🌱", de: ["Die Anfänge: Reisekasse", "Gemeinsame Reisekasse für Gruppen mit Online-Abgleich: Ausgaben teilen, wer schuldet wem, Wechselkurse."],
                 en: ["The beginnings: Reisekasse", "Shared travel kitty for groups with online sync: split costs, who owes whom, exchange rates."] }
    ] }
  ];
  function newsItemsHtml(rel) {
    return rel.items.map(function (it) {
      var t = isEn() ? it.en : it.de;
      return '<div class="news-item' + (it.todo ? " todo" : "") + '" translate="no"><span class="news-ic">' + it.ic + "</span><div><b>" + esc(t[0]) + "</b><p>" + esc(t[1]) + "</p>" +
        (it.todo ? '<span class="news-todo">' + (isEn() ? "Please do" : "Bitte erledigen") + "</span>" : "") +
        (it.act ? '<button class="btn sm news-act" data-a="' + it.act[0] + '">' + esc(isEn() ? it.act[2] : it.act[1]) + "</button>" : "") + "</div></div>";
    }).join("");
  }


  /* ---------------- Arbeit & Lohn (Einnahmen, Stundenzettel, Steuer-Schätzung NZ) ---------------- */
  var PAY_COLORS = ["#0b8f6a", "#d9822b", "#3d7fd6", "#a855c7", "#c0392b", "#2a9d8f", "#8d6e63", "#e0a800"];
  function payEmployers(list) {
    var seen = [], tot = {};
    list.forEach(function (p) { if (p.kind !== "wage") return; var k = p.employer || "–"; if (seen.indexOf(k) === -1) seen.push(k); tot[k] = (tot[k] || 0) + R.payToBase(p); });
    return seen.map(function (k, i) { return { name: k, color: PAY_COLORS[i % PAY_COLORS.length], total: tot[k] }; });
  }
  // NZ-Einkommensteuer (ab 31.07.2024 bzw. Steuerjahr 2025/26) + ACC-Abgabe; PAYE auf dem Payslip enthält beides
  function nzIncomeTax(g) {
    var br = [[15600, 0.105], [53500, 0.175], [78100, 0.30], [180000, 0.33], [Infinity, 0.39]], prev = 0, t = 0;
    for (var i = 0; i < br.length && g > prev; i++) { t += (Math.min(g, br[i][0]) - prev) * br[i][1]; prev = br[i][0]; }
    return t;
  }
  function nzAccRate(startYear) { return startYear <= 2025 ? 0.0167 : 0.0175; }
  function nzTaxYear(isoD) { var y = +isoD.slice(0, 4), m = +isoD.slice(5, 7); return m >= 4 ? y : y - 1; }
  function payWeeks(p) {
    if (!p.from || !p.to) return 1;
    var d = (new Date(p.to + "T12:00:00") - new Date(p.from + "T12:00:00")) / 864e5 + 1;
    return Math.max(1 / 7, d / 7);
  }
  function spentBetween(s, from, to) {
    var t = 0;
    s.expenses.forEach(function (e) { if (e.kind === "settlement" || e.kind === "withdrawal" || e.prepaid) return; if (e.date >= from && e.date <= to) t += R.convertExpense(e); });
    return t;
  }
  function payPeriodTxt(p) {
    if (!p.from || !p.to) return dDE(p.date, true);
    if (p.from === p.to) return dDE(p.from, true);
    return dDE(p.from, true).replace(/\.\d{4}$/, ".") + " – " + dDE(p.to, true);
  }
  function payCard(s) {
    var list = R.payList ? R.payList() : [];
    if (!list.length || !R.activeTripCode()) return "";
    var en = isEn(), earned = 0;
    list.forEach(function (p) { earned += R.payToBase(p); });
    var spent = R.computeDerived("all", false).totalBase, bal = earned - spent;
    return '<button class="notice pay-card" data-a="pay-open" translate="no"><span class="inst-ic">💼</span><div class="grow"><b>' + (en ? "Work & pay" : "Arbeit & Lohn") + "</b>" +
      '<span class="hint">' + (en ? "Earned " : "Verdient ") + money(earned) + " · " + (en ? "spent " : "ausgegeben ") + money(spent) + "</span>" +
      '<span class="pay-bal ' + (bal >= 0 ? "pos" : "neg") + '">' + (en ? "Balance " : "Bilanz ") + (bal >= 0 ? "+" : "−") + money(Math.abs(bal)) + "</span></div></button>";
  }
  function renderPay(s) {
    var en = isEn(), list = R.payList(), wages = list.filter(function (p) { return p.kind === "wage"; });
    var emps = payEmployers(list), col = {};
    emps.forEach(function (e) { col[e.name] = e.color; });
    var earned = 0, wageSum = 0, taxBack = 0, otherBack = 0;
    list.forEach(function (p) { var v = R.payToBase(p); earned += v; if (p.kind === "wage") wageSum += v; else if (p.kind === "refund") taxBack += v; else otherBack += v; });
    var spent = R.computeDerived("all", false).totalBase, bal = earned - spent;
    var body = "";
    if (!list.length) {
      body += '<div class="nz-empty"><p>' + (en ? "Log your pay — each week or each payslip. TripCash shows what you earned per job, per week, your balance (earned minus spent) and estimates your NZ tax refund."
        : "Trag deinen Lohn ein — pro Woche oder pro Payslip. TripCash zeigt dir, was du pro Job und Woche verdient hast, deine Bilanz (verdient minus ausgegeben) und schätzt deine Steuer-Rückerstattung.") + "</p>" +
        '<p class="hint">' + (en ? "Already in your Excel sheet (column “Einnahmen”)? Import it again — the pay comes along." : "Steht schon in deiner Excel-Tabelle (Spalte „Einnahmen“)? Einfach neu importieren — der Lohn kommt mit.") + "</p></div>";
    } else {
      body += '<div class="pay-hero"><div><span>' + (en ? "Earned" : "Verdient") + "</span><b>" + money(earned) + "</b></div><div><span>" + (en ? "Spent" : "Ausgegeben") + "</span><b>" + money(spent) + "</b></div>" +
        '<div class="' + (bal >= 0 ? "pos" : "neg") + '"><span>' + (en ? "Balance" : "Bilanz") + "</span><b>" + (bal >= 0 ? "+" : "−") + money(Math.abs(bal)) + "</b></div></div>";
      if (taxBack || otherBack) body += '<p class="hint" style="margin:-4px 2px 12px">' + (en ? "Of that: wages " : "Davon Lohn ") + money(wageSum) + (taxBack ? (en ? " · tax back " : " · Steuer zurück ") + money(taxBack) : "") + (otherBack ? (en ? " · paid back by others " : " · von anderen zurück ") + money(otherBack) : "") + "</p>";
      // Wochen-Balken
      if (wages.length > 1) {
        var mx = Math.max.apply(null, wages.map(function (p) { return R.payToBase(p); }));
        body += '<div class="sec"><div class="sec-head"><h2 class="sec-title">' + (en ? "Pay by week" : "Lohn pro Woche") + '</h2></div><div class="pay-chart">' + wages.map(function (p) {
          var v = R.payToBase(p);
          return '<button class="pay-bar" data-a="pay-edit" data-v="' + esc(p.id) + '" title="' + esc((p.employer || "") + " · " + payPeriodTxt(p) + " · " + money(v)) + '"><i style="height:' + Math.max(3, v / mx * 100) + "%;background:" + (col[p.employer || "–"] || "#888") + '"></i></button>';
        }).join("") + '</div><div class="pay-axis"><span>' + dDE(wages[0].from || wages[0].date, true) + "</span><span>" + dDE(wages[wages.length - 1].to || wages[wages.length - 1].date, true) + "</span></div>" +
          '<div class="legend pay-legend">' + emps.map(function (e) { return '<span><i style="background:' + e.color + '"></i>' + esc(e.name) + "</span>"; }).join("") + "</div></div>";
        var best = wages.slice().sort(function (a, b) { return R.payToBase(b) - R.payToBase(a); })[0];
        var wk = 0; wages.forEach(function (p) { wk += payWeeks(p); });
        var hrs = 0, hrsPay = 0; wages.forEach(function (p) { if (p.hours > 0) { hrs += p.hours; hrsPay += p.gross > 0 ? R.payToBase({ amount: p.gross, currency: p.currency }) : R.payToBase(p); } });
        body += '<div class="pay-facts"><div><span>' + (en ? "Ø per week" : "Ø pro Woche") + "</span><b>" + money(wageSum / Math.max(1, wk)) + "</b></div>" +
          "<div><span>" + (en ? "Best week" : "Beste Woche") + "</span><b>" + money(R.payToBase(best)) + '</b><small translate="no">' + esc(best.employer || "") + " · " + payPeriodTxt(best) + "</small></div>" +
          "<div><span>" + (en ? "Weeks worked" : "Wochen gearbeitet") + "</span><b>" + (Math.round(wk * 10) / 10).toString().replace(".", en ? "." : ",") + "</b></div>" +
          (hrs > 0 ? "<div><span>" + (en ? "Per hour" : "Pro Stunde") + "</span><b>" + money(hrsPay / hrs) + "</b><small>" + Math.round(hrs) + (en ? " h logged" : " Std. erfasst") + "</small></div>" : "") + "</div>";
      }
      // Pro Arbeitgeber
      if (emps.length) {
        body += '<div class="sec"><div class="sec-head"><h2 class="sec-title">' + (en ? "Per job" : "Pro Job") + '</h2></div><div class="group">' + emps.map(function (e) {
          var ps = wages.filter(function (p) { return (p.employer || "–") === e.name; });
          var from = ps.map(function (p) { return p.from || p.date; }).sort()[0], to = ps.map(function (p) { return p.to || p.date; }).sort().pop();
          var wk2 = 0; ps.forEach(function (p) { wk2 += payWeeks(p); });
          var sp = spentBetween(s, from, to), near = window.TripCashMap && window.TripCashMap.approxWork ? window.TripCashMap.approxWork(e.name) : "";
          return '<div class="item pay-emp"><span class="ic" style="background:' + e.color + ';color:#fff">💼</span><span class="grow" translate="no">' + esc(e.name) + (near ? ' <em class="pay-near">' + esc(near) + "</em>" : "") +
            "<small>" + dDE(from, true) + " – " + dDE(to, true) + " · " + ps.length + (en ? (ps.length === 1 ? " payout · Ø " : " payouts · Ø ") : (ps.length === 1 ? " Zahlung · Ø " : " Zahlungen · Ø ")) + money(e.total / Math.max(1, wk2)) + (en ? "/week" : "/Woche") +
            " · " + (en ? "spent meanwhile " : "in der Zeit ausgegeben ") + money(sp) + '</small></span><span class="val">' + money(e.total) + "</span></div>";
        }).join("") + "</div></div>";
      }
    }
    // Steuer-Rückerstattung (Schätzung) je NZ-Steuerjahr
    var years = {};
    wages.forEach(function (p) { var y = nzTaxYear(p.to || p.date); (years[y] = years[y] || []).push(p); });
    var ys = Object.keys(years).sort();
    if (wages.length) {
      body += '<div class="sec"><div class="sec-head"><h2 class="sec-title">' + (en ? "Tax refund (estimate)" : "Steuer-Rückerstattung (Schätzung)") + "</h2></div>";
      ys.forEach(function (y) {
        var ps = years[y], withSlip = ps.filter(function (p) { return p.gross > 0 && p.tax > 0; });
        var lbl = y + "/" + String(+y + 1).slice(2), g = 0, t = 0;
        withSlip.forEach(function (p) { g += p.gross; t += p.tax; });
        var html = '<div class="card pay-tax"><div class="pay-tax-h"><b>' + (en ? "Tax year " : "Steuerjahr ") + lbl + "</b><small>" + (en ? "1 Apr " : "1.4.") + y + " – " + (en ? "31 Mar " : "31.3.") + (+y + 1) + "</small></div>";
        if (!withSlip.length) {
          html += '<p class="hint">' + (en ? "Add gross pay and tax (PAYE) from your payslips to a payout — then TripCash estimates what you get back. Tap a payout below to add them."
            : "Trag bei den Lohnzahlungen Brutto und Steuer (PAYE) vom Payslip ein — dann schätzt TripCash, was du zurückbekommst. Unten eine Zahlung antippen.") + "</p>";
        } else {
          var cur = withSlip[0].currency || s.trip.baseCurrency, due = nzIncomeTax(g) + g * nzAccRate(+y), back = t - due;
          html += '<div class="pay-tax-rows"><span>' + (en ? "Gross" : "Brutto") + "</span><b>" + money(g, cur) + "</b><span>" + (en ? "Tax paid (PAYE)" : "Bezahlte Steuer (PAYE)") + "</span><b>" + money(t, cur) + "</b>" +
            "<span>" + (en ? "Tax actually due" : "Tatsächlich fällig") + "</span><b>" + money(due, cur) + "</b></div>" +
            '<div class="pay-back ' + (back >= 0 ? "pos" : "neg") + '">' + (back >= 0 ? (en ? "≈ you get back " : "≈ du bekommst zurück ") + money(back, cur) : (en ? "≈ you may owe " : "≈ evtl. Nachzahlung ") + money(-back, cur)) + "</div>" +
            (withSlip.length < ps.length ? '<p class="hint">' + withSlip.length + (en ? " of " : " von ") + ps.length + (en ? " payouts have payslip data — the estimate is only reliable once all are in." : " Zahlungen haben Payslip-Daten — die Schätzung stimmt erst, wenn alle drin sind.") + "</p>" : "");
        }
        body += html + "</div>";
      });
      body += '<p class="hint">' + (en ? "Rough estimate with NZ tax rates (10.5 % up to $15,600, 17.5 % up to $53,500, 30 % …) plus ACC levy. Your real refund comes from IRD after 31 March — check in myIR. No tax advice."
        : "Grobe Schätzung mit den NZ-Steuersätzen (10,5 % bis 15.600 $, 17,5 % bis 53.500 $, 30 % …) plus ACC-Abgabe. Die echte Rückerstattung kommt von IRD nach dem 31. März — in myIR nachsehen. Keine Steuerberatung.") +
        ' <a href="https://myir.ird.govt.nz" target="_blank" rel="noopener">myIR ↗</a></p></div>';
    }
    // Liste
    if (list.length) {
      var KIND = { wage: ["💼", en ? "Pay" : "Lohn"], refund: ["🧾", en ? "Tax back" : "Steuer zurück"], other: ["↩️", en ? "Paid back" : "Zurückbekommen"] };
      body += '<div class="sec"><div class="sec-head"><h2 class="sec-title">' + (en ? "All payments" : "Alle Zahlungen") + " (" + list.length + ')</h2></div><div class="group">' +
        list.slice().reverse().map(function (p) {
          var k = KIND[p.kind] || KIND.wage, extra = [];
          if (p.hours > 0) extra.push(p.hours + (en ? " h" : " Std."));
          if (p.gross > 0) extra.push((en ? "gross " : "brutto ") + money(p.gross, p.currency));
          if (p.tax > 0) extra.push((en ? "tax " : "Steuer ") + money(p.tax, p.currency));
          if (p.note) extra.push(esc(p.note));
          return '<button class="item" data-a="pay-edit" data-v="' + esc(p.id) + '"><span class="ic"' + (p.kind === "wage" ? ' style="background:' + (col[p.employer || "–"] || "#888") + ';color:#fff"' : "") + ">" + k[0] + '</span><span class="grow" translate="no">' + esc(p.employer || k[1]) +
            "<small>" + payPeriodTxt(p) + (extra.length ? " · " + extra.join(" · ") : "") + '</small></span><span class="val">' + money(p.amount, p.currency) + "</span></button>";
        }).join("") + "</div></div>";
    }
    return sheet(en ? "Work & pay" : "Arbeit & Lohn", body, { full: true, foot: '<button class="btn" data-a="pay-add">' + icon("plus", 20) + " " + (en ? "Add pay" : "Lohn eintragen") + "</button>" });
  }
  function payDraftRead() {
    var d = ui.payEdit || {};
    function v(id) { var el = document.getElementById(id); return el ? el.value : undefined; }
    ["amount", "employer", "from", "to", "date", "gross", "tax", "hours", "note", "currency"].forEach(function (k) { var x = v("pay-" + k); if (x !== undefined) d[k] = x; });
    ui.payEdit = d;
    return d;
  }
  function renderPayEdit(s) {
    var en = isEn(), d = ui.payEdit || {}, kind = d.kind || "wage", base = s.trip.baseCurrency;
    var emps = payEmployers(R.payList()).map(function (e) { return e.name; }).filter(function (n) { return n !== "–"; });
    var curs = Object.keys(s.rates).sort(); if (curs.indexOf(d.currency || base) === -1) curs.unshift(d.currency || base);
    var more = ui.payMore || d.gross || d.tax || d.hours;
    function f(id, lbl, val, type, extra) { return '<div class="field"><label for="pay-' + id + '">' + lbl + '</label><input id="pay-' + id + '" type="' + (type || "text") + '"' + (extra || "") + ' value="' + esc(val == null ? "" : String(val)) + '" /></div>'; }
    var body = '<div class="seg" style="margin-bottom:14px">' + [["wage", en ? "💼 Pay" : "💼 Lohn"], ["refund", en ? "🧾 Tax back" : "🧾 Steuer zurück"], ["other", en ? "↩️ Paid back" : "↩️ Zurück"]].map(function (k) {
      return '<button class="' + (kind === k[0] ? "on" : "") + '" data-a="pay-kind" data-v="' + k[0] + '">' + k[1] + "</button>"; }).join("") + "</div>" +
      '<div class="field-row">' + f("amount", (en ? "Amount received (net)" : "Bekommen (netto)"), d.amount, "text", ' inputmode="decimal" autocomplete="off" placeholder="0,00"') +
      '<div class="field" style="max-width:120px"><label for="pay-currency">' + (en ? "Currency" : "Währung") + '</label><select id="pay-currency">' + curs.map(function (c) { return '<option value="' + c + '"' + (c === (d.currency || base) ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select></div></div>" +
      (kind === "wage" ? f("employer", en ? "Employer" : "Arbeitgeber", d.employer, "text", ' maxlength="40" placeholder="Terrakiwi" autocomplete="off"') +
        (emps.length ? '<div class="chips" style="margin-top:-6px">' + emps.map(function (n) { return '<button class="chip" data-a="pay-emp" data-v="' + esc(n) + '" translate="no">' + esc(n) + "</button>"; }).join("") + "</div>" : "") +
        '<div class="field-row">' + f("from", en ? "Week from" : "Woche von", d.from, "date") + f("to", en ? "to" : "bis", d.to, "date") + "</div>"
        : f("date", en ? "Date" : "Datum", d.date || R.todayISO(), "date") + f("note", en ? "Note" : "Notiz", d.note, "text", ' maxlength="60" placeholder="' + (kind === "refund" ? "IRD" : (en ? "e.g. Anton for the cinema" : "z. B. Anton fürs Kino")) + '"')) +
      (kind === "wage" ? (more ? '<div class="pay-more"><p class="hint" style="margin:0 2px 8px">' + (en ? "Optional, from your payslip — for hourly pay and the tax refund estimate." : "Optional, vom Payslip — für Stundenlohn und die Steuer-Schätzung.") + "</p>" +
          '<div class="field-row">' + f("hours", en ? "Hours" : "Stunden", d.hours, "text", ' inputmode="decimal"') + f("gross", en ? "Gross" : "Brutto", d.gross, "text", ' inputmode="decimal"') + f("tax", en ? "Tax (PAYE)" : "Steuer (PAYE)", d.tax, "text", ' inputmode="decimal"') + "</div>" +
          f("note", en ? "Note" : "Notiz", d.note, "text", ' maxlength="60" placeholder="' + (en ? "e.g. incl. holiday pay" : "z. B. inkl. Holiday Pay") + '"') + "</div>"
        : '<button class="linkbtn" data-a="pay-more" style="margin:0 2px 14px">＋ ' + (en ? "Hours, gross & tax from the payslip" : "Stunden, Brutto & Steuer vom Payslip") + "</button>") : "") +
      '<p class="hint nz-err" id="pay-err"></p>';
    var foot = '<div class="btn-row">' + (d.id ? '<button class="btn danger sm" data-a="pay-del" data-v="' + esc(d.id) + '">' + icon("trash", 16) + "</button>" : "") +
      '<button class="btn" data-a="pay-save">' + icon("check", 20) + " " + (en ? "Save" : "Speichern") + "</button></div>";
    return sheet(d.id ? (en ? "Edit payment" : "Zahlung bearbeiten") : (en ? "Add pay" : "Lohn eintragen"), body, { foot: foot });
  }
  function paySave() {
    var en = isEn(), d = payDraftRead();
    function n(v) { return v == null || v === "" ? null : Number(String(v).replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")); }
    var amt = n(d.amount), err = document.getElementById("pay-err");
    if (!(amt > 0)) { if (err) err.textContent = en ? "Please enter the amount." : "Bitte den Betrag eintragen."; return; }
    var kind = d.kind || "wage", from = d.from || "", to = d.to || "";
    if (kind === "wage" && !from && !to) { from = to = R.todayISO(); }
    if (kind === "wage" && from && !to) to = from; if (kind === "wage" && to && !from) from = to;
    if (from && to && to < from) { var x = from; from = to; to = x; }
    R.setPay({ id: d.id, kind: kind, amount: amt, currency: d.currency, employer: kind === "wage" ? d.employer : (kind === "refund" ? "IRD" : ""), from: kind === "wage" ? from : "", to: kind === "wage" ? to : "",
      date: kind === "wage" ? to : (d.date || R.todayISO()), gross: n(d.gross), tax: n(d.tax), hours: n(d.hours), note: d.note || "" });
    ui.payEdit = null; ui.payMore = false; ui.sheet = "pay"; render();
    showToast(en ? "💼 Saved" : "💼 Gespeichert");
  }

  /* ---------- YourTripNZ-Anleitung ---------- */
  function renderNZGuide() {
    var en = isEn(), on = nzOn();
    function sec(ic, title, lines) {
      return '<div class="nzg-sec"><div class="nzg-h"><span>' + ic + "</span><b>" + esc(title) + "</b></div>" + lines.map(function (l) { return "<p>" + l + "</p>"; }).join("") + "</div>";
    }
    var D = en ? [
      ["🥝", "What is it?", ["A New Zealand edition of TripCash — not a new app. Your expenses, stats, kilometres and receipts stay exactly as they are; you just get an extra <b>NZ tab</b> with things that help on the road."]],
      ["🔛", "On & off", ["<b>More → Extras → YourTripNZ.</b> The app is then called YourTripNZ and the <b>🥝 NZ</b> tab appears in the bar at the bottom.", "Switch it off any time — nothing is lost, it's simply plain TripCash again."]],
      ["🌦️", "Weather", ["7-day forecast for your GPS location or the place of your last entry: temperature, rain (mm or chance), very wet days outlined in blue.", "Tips like “UV 9 — sunscreen”, “strong wind — careful with the Estima”, “3 rainy days — good time for work or a hut”, plus today's sunset.", "Load once with internet, then readable offline. “Update” fetches a fresh one."]],
      ["🏕️", "Campsites & huts nearby", ["DOC campsites, campervan spots and huts within 100 km, sorted by distance.", "Filters: <b>All · DOC · Free · Huts</b>. Where known: price, 🚻 toilets, 💧 drinking water, 🚿 showers.", "Tap a spot → Google Maps navigation. The list is saved, so you have it in a dead zone too.", "Data from OpenStreetMap — quickly double-check with DOC or CamperMate, rules and prices change."]],
      ["📍", "Your recent places", ["The last places from your entries, one tap opens them in Google Maps — handy to find yesterday's shop or campsite again."]],
      ["🚀", "Quick launch (optional)", ["Open your NZ apps (CamperMate, DOC, MetService, Gaspy …) from here. “Choose apps” shows only the ones you want. If they're on your home screen anyway, just leave it collapsed."]],
      ["🍒", "Your workplaces", ["Terrakiwi, Prokiwi and Pieters Horticulture show up near Te Puke, Deep Creek Fruits near Tarras (cherries on the Lindis River).", "Under <b>More → Places</b> you can set the exact orchard once on the map — it then applies to every day there."]],
      ["🗺️", "Places from your sheet", ["Unknown places (Omarama, Lake Pukaki …) TripCash looks up online by itself. Anything still missing: More → Places, one tap on the map.", "Travel days like “Prokiwi (→ Waihi Beach → Thames)” count at the destination."]],
      ["🔥", "Map & heatmap", ["The map starts on New Zealand and shows where you spent how much — and everywhere you've been."]],
      ["💼", "Work & pay", ["Every pay slip per job: earned vs. spent (your balance), pay per week, best week, Ø per week and per hour.", "Add gross and tax (PAYE) from your payslips and TripCash estimates your tax refund per NZ tax year. Your Excel column “Einnahmen” is imported too."]],
      ["🏦", "ASB statement", ["Export your transactions as CSV in ASB internet banking, then More → “Import from Excel”. New days get ticked, pay goes to Work & pay, things you already logged and transfers stay out — with a bank-vs-app comparison per day."]],
      ["⚡", "Today widget", ["Tap “Today ⚡” in the overview: spending and km at a glance with big buttons.", "Easiest: switch on <b>“Open straight to ‘Today’”</b> — then the TripCash icon itself is your widget, in any browser."]],
      ["🧭", "Polarsteps", ["More → “Import Polarsteps”: pick your Polarsteps export (ZIP, or trip.json + locations.json). Your route shows on the map, plus cost per place and GPS km. Expenses without a place can get the Polarsteps place from that day."]],
      ["🖼️", "Trip poster & PDF", ["Under <b>Stats</b>, <b>More → Share</b> or the card in the NZ tab: a poster in story format (1080 × 1920) with your NZ map and route, spending, top categories, km, earned vs. spent and highlights — dark or light.", "Plus a <b>PDF trip report</b> with several A4 pages: overview, categories, months, work & pay, kilometres and every expense. Made on your phone, then share via WhatsApp or save."]],
      ["✨", "Wrapped", ["Your trip recap as tap-through stories — in Stats or More → Share. At the end you go straight to the poster."]],
      ["🔜", "Coming next", ["💡 Wish #3 from your survey"]],
      ["🔒", "Good to know", ["Everything stays on your phone — no account, no login.", "Only weather, campsites and place lookup need internet. Everything else works offline."]]
    ] : [
      ["🥝", "Was ist das?", ["Eine Neuseeland-Version von TripCash — keine neue App. Deine Ausgaben, Statistiken, Kilometer und Bons bleiben genau so; du bekommst nur einen eigenen <b>NZ-Tab</b> mit Sachen, die dir unterwegs helfen."]],
      ["🔛", "Ein & aus", ["<b>Mehr → Extras → YourTripNZ.</b> Dann heißt die App oben „YourTripNZ“ und unten erscheint der Tab <b>🥝 NZ</b>.", "Jederzeit wieder ausschalten — es geht nichts verloren, es ist dann einfach wieder normales TripCash."]],
      ["🌦️", "Wetter", ["7-Tage-Vorhersage für deinen Standort (GPS) oder den Ort deines letzten Eintrags: Temperatur, Regen (mm bzw. Wahrscheinlichkeit), richtig nasse Tage blau umrandet.", "Tipps wie „UV 9 – Sonnencreme“, „Starker Wind – Vorsicht mit dem Estima“, „3 Regentage – gute Zeit für Arbeit oder eine Hütte“ und der Sonnenuntergang.", "Einmal mit Internet laden, danach auch ohne Netz lesbar. „Aktualisieren“ holt einen neuen Stand."]],
      ["🏕️", "Campingplätze & Hütten in der Nähe", ["DOC-Campingplätze, Stellplätze und Hütten im Umkreis von 100 km, nach Entfernung sortiert.", "Filter: <b>Alle · DOC · Gratis · Hütten</b>. Soweit bekannt: Preis, 🚻 WC, 💧 Trinkwasser, 🚿 Dusche.", "Tipp auf einen Platz → Google Maps zur Navigation. Die Liste wird gespeichert, du hast sie also auch im Funkloch.", "Daten aus OpenStreetMap — kurz bei DOC oder CamperMate gegenchecken, Preise und Regeln ändern sich."]],
      ["📍", "Deine letzten Orte", ["Die letzten Orte aus deinen Einträgen, mit einem Tipp in Google Maps — praktisch, um zum Laden oder Platz von gestern zurückzufinden."]],
      ["🚀", "Schnellstart (optional)", ["Deine NZ-Apps (CamperMate, DOC, MetService, Gaspy …) direkt von hier öffnen. Mit „Apps auswählen“ nur die, die du willst. Liegen die eh auf dem Startbildschirm, lass es einfach zu."]],
      ["🍒", "Deine Arbeitsorte", ["Terrakiwi, Prokiwi und Pieters Horticulture landen bei Te Puke, Deep Creek Fruits bei Tarras (Kirschen am Lindis River).", "Unter <b>Mehr → Orte</b> kannst du die genaue Plantage einmal auf der Karte setzen — gilt dann für alle Tage dort."]],
      ["🗺️", "Orte aus deiner Tabelle", ["Unbekannte Orte (Omarama, Lake Pukaki …) sucht die App mit Internet selbst. Was dann noch fehlt: Mehr → Orte, ein Tipp auf die Karte.", "Bei Reisetagen wie „Prokiwi (→ Waihi Beach → Thames)“ zählt das Ziel."]],
      ["🔥", "Karte & Heatmap", ["Die Karte startet auf Neuseeland und zeigt dir, wo du wie viel ausgegeben hast — und wo du überall warst."]],
      ["💼", "Arbeit & Lohn", ["Jede Lohnzahlung pro Job: verdient gegen ausgegeben (deine Bilanz), Lohn pro Woche, beste Woche, Ø pro Woche und pro Stunde.", "Trag Brutto und Steuer (PAYE) vom Payslip ein, dann schätzt TripCash deine Steuer-Rückerstattung pro NZ-Steuerjahr. Deine Excel-Spalte „Einnahmen“ wird mit importiert."]],
      ["🏦", "ASB-Kontoauszug", ["Im ASB-Internet-Banking die Umsätze als CSV exportieren, dann Mehr → „Aus Excel importieren“. Neue Tage werden angehakt, Lohn landet bei Arbeit & Lohn, schon Eingetragenes und Überweisungen bleiben draußen — mit Bank-gegen-App-Vergleich pro Tag."]],
      ["⚡", "Heute-Widget", ["Tipp auf „Heute ⚡“ in der Übersicht: Ausgaben und km auf einen Blick mit großen Knöpfen.", "Am einfachsten: den Schalter <b>„Beim Öffnen direkt ‚Heute‘ zeigen“</b> einschalten — dann ist das TripCash-Icon selbst dein Widget, in jedem Browser."]],
      ["🧭", "Polarsteps", ["Mehr → „Polarsteps importieren“: deinen Polarsteps-Export wählen (ZIP oder trip.json + locations.json). Deine Route erscheint auf der Karte, dazu Kosten pro Ort und GPS-Kilometer. Ausgaben ohne Ort können den Polarsteps-Ort vom selben Tag bekommen."]],
      ["🖼️", "Reise-Poster & PDF", ["Unter <b>Statistik</b>, <b>Mehr → Teilen</b> oder über das Kärtchen im NZ-Tab: ein Poster im Story-Format (1080 × 1920) mit deiner NZ-Karte samt Route, Ausgaben, Top-Kategorien, km, Verdient gegen Ausgegeben und Highlights — dunkel oder hell.", "Dazu ein <b>PDF-Reisebericht</b> mit mehreren A4-Seiten: Übersicht, Kategorien, Monate, Arbeit & Lohn, Kilometer und alle Ausgaben. Wird auf dem Handy erstellt, dann per WhatsApp teilen oder speichern."]],
      ["✨", "Wrapped", ["Dein Reise-Rückblick als Storys zum Durchtippen — in der Statistik oder unter Mehr → Teilen. Am Ende geht's direkt zum Poster."]],
      ["🔜", "Kommt als Nächstes", ["💡 Wunsch #3 aus deiner Umfrage"]],
      ["🔒", "Gut zu wissen", ["Alles bleibt auf deinem Handy — kein Konto, keine Anmeldung.", "Internet brauchen nur Wetter, Campingplätze und die Ortssuche. Alles andere geht offline."]]
    ];
    var body = '<div class="nz-hero"><div><b translate="no">YourTripNZ</b><span>' + (en ? "Your New Zealand mode, explained" : "Dein Neuseeland-Modus, kurz erklärt") + '</span></div><span class="nz-fern">🌿</span></div>' +
      '<div translate="no">' + D.map(function (x) { return sec(x[0], x[1], x[2]); }).join("") + "</div>";
    var foot = on ? '<button class="btn" data-a="nz-guide-go">🥝 ' + (en ? "Open the NZ tab" : "Zum NZ-Tab") + "</button>"
      : '<button class="btn" data-a="nz-guide-on">🥝 ' + (en ? "Switch on YourTripNZ" : "YourTripNZ einschalten") + "</button>";
    return sheet("YourTripNZ", body, { foot: foot, full: true });
  }
  function renderNews() {
    var cur = NEWS[0], prev = NEWS.slice(1);
    var seen = ui.newsFrom || "";
    // Alles zeigen, was seit der zuletzt gesehenen Version dazukam
    var fresh = NEWS.filter(function (r) { return !seen || +r.v > +seen; });
    if (!fresh.length) fresh = [cur];
    var body = '<div class="news-hero"><span class="news-badge">TripCash ' + esc(APP_VERSION) + "</span><h3>" + (isEn() ? "Fresh update" : "Frisch aktualisiert") + "</h3></div>" +
      fresh.map(function (r, i) { return (i ? '<div class="news-ver">' + (isEn() ? "Version " : "Version ") + esc(r.v) + "</div>" : "") + newsItemsHtml(r); }).join("") +
      (ui.newsAll ? prev.filter(function (r) { return fresh.indexOf(r) === -1; }).map(function (r) { return '<div class="news-ver">Version ' + esc(r.v) + "</div>" + newsItemsHtml(r); }).join("") : "");
    return sheet("Was ist neu?", body, { foot: '<button class="btn" data-a="news-ok">' + icon("check", 20) + " Alles klar</button>" });
  }
  function maybeShowNews() {
    var st = R.getSettings();
    if (!R.isOnboarded()) { R.setSetting("seenVersion", APP_VERSION); return; }
    if (st.seenVersion === APP_VERSION || ui.sheet || locked) return;
    ui.newsFrom = st.seenVersion || "46";
    ui.newsAll = false;
    R.setSetting("seenVersion", APP_VERSION);
    ui.sheet = "news";
  }

  /* ----- Sicherung fällig ----- */

  function renderBackupDue() {
    return sheet("Zeit für eine Sicherung", '<div class="notice" style="box-shadow:none;background:var(--card)">' + icon("shield", 26, "var(--bad)") +
      '<div class="grow"><b>' + esc(backupAgeText()) + '</b><span class="hint">Deine Einträge liegen nur auf diesem Handy. Eine Sicherungsdatei dauert 10 Sekunden — schick sie dir per Mail oder leg sie in iCloud/Google Drive.</span></div></div>' +
      '<div class="btn-row" style="margin-top:6px"><button class="btn ghost" data-a="backup-later">Später</button><button class="btn" data-a="backup">' + icon("download", 20) + " Jetzt sichern</button></div>");
  }
  function maybePromptBackup() {
    var st = R.getSettings();
    if (ui.sheet || locked || !backupDue()) return;
    if (Date.now() - (st.lastBackupPrompt || 0) < 86400000) return;
    R.setSetting("lastBackupPrompt", Date.now());
    ui.sheet = "backup-due";
  }

  /* ----- PIN-Sperre ----- */

  var locked = false, pinEntry = "", pinDraft = null, pinError = "";
  // SHA-256 in reinem JS — für Umgebungen ohne crypto.subtle (z. B. http ohne SSL), gleiches Ergebnis
  function sha256(str) {
    var K = [], H = [], i, j;
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
    for (var n = 2, c = 0; c < 64; n++) {
      var prime = true;
      for (j = 2; j * j <= n; j++) if (n % j === 0) { prime = false; break; }
      if (prime) { if (c < 8) H[c] = frac(Math.pow(n, 1 / 2)); K[c++] = frac(Math.pow(n, 1 / 3)); }
    }
    var bytes = unescape(encodeURIComponent(str)), l = bytes.length, words = [];
    for (i = 0; i < l; i++) words[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8);
    words[l >> 2] |= 0x80 << (24 - (l % 4) * 8);
    words[((l + 8) >> 6) * 16 + 15] = l * 8;
    for (i = 0; i < words.length; i++) words[i] |= 0; // Lücken = 0
    function rr(x, k) { return (x >>> k) | (x << (32 - k)); }
    for (i = 0; i < words.length; i += 16) {
      var w = words.slice(i, i + 16), a = H.slice(0);
      for (j = 0; j < 64; j++) {
        if (j >= 16) {
          var w15 = w[j - 15], w2 = w[j - 2];
          w[j] = ((rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[j - 16] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10)) + w[j - 7]) | 0;
        }
        var t1 = (a[7] + (rr(a[4], 6) ^ rr(a[4], 11) ^ rr(a[4], 25)) + ((a[4] & a[5]) ^ (~a[4] & a[6])) + K[j] + (w[j] | 0)) | 0;
        var t2 = ((rr(a[0], 2) ^ rr(a[0], 13) ^ rr(a[0], 22)) + ((a[0] & a[1]) ^ (a[0] & a[2]) ^ (a[1] & a[2]))) | 0;
        a = [(t1 + t2) | 0].concat(a.slice(0, 7));
        a[4] = (a[4] + t1) | 0;
      }
      for (j = 0; j < 8; j++) H[j] = (H[j] + a[j]) | 0;
    }
    return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
  }

  function hashPin(pin) {
    var salted = "tripcash:" + pin;
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(salted)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
      });
    }
    return Promise.resolve(sha256(salted));
  }
  function pinPad(action) {
    return '<div class="pad pin-pad">' + ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map(function (k) {
      if (!k) return "<span></span>";
      return '<button class="key' + (k === "del" ? " soft" : "") + '" data-a="' + action + '" data-k="' + k + '" aria-label="' + (k === "del" ? "Löschen" : k) + '">' + (k === "del" ? icon("back", 24) : k) + "</button>";
    }).join("") + "</div>";
  }
  function pinDots() {
    return '<div class="pin-dots" aria-label="' + pinEntry.length + ' von 4 Ziffern">' + [0, 1, 2, 3].map(function (i) { return '<i class="' + (i < pinEntry.length ? "on" : "") + '"></i>'; }).join("") + "</div>";
  }
  function renderLock() {
    return '<div class="ob lock"><div class="ob-stage" style="align-items:center;text-align:center">' +
      '<div class="boot-mark">' + icon("wallet", 36, "#1C1500") + '</div><h1 style="font-size:30px">TripCash</h1>' +
      "<p>PIN eingeben</p>" + pinDots() + '<p class="pin-err" role="alert">' + esc(pinError) + "</p></div>" + pinPad("lock-key") + "</div>";
  }
  function renderPinSheet() {
    var has = !!R.getSettings().pinHash;
    var title = pinDraft === null ? (has ? "PIN ändern oder ausschalten" : "PIN festlegen") : "PIN wiederholen";
    var body = '<p class="hint" style="text-align:center">' + (pinDraft === null ? "Wähle eine 4-stellige PIN." : "Zur Sicherheit nochmal eingeben.") + "</p>" +
      pinDots() + '<p class="pin-err" role="alert">' + esc(pinError) + "</p>" + pinPad("pin-key") +
      (has && pinDraft === null ? '<button class="btn danger sm" data-a="pin-off">PIN-Sperre ausschalten</button>' : "") +
      '<p class="hint" style="margin-top:12px">Schützt vor neugierigen Blicken. Die Daten selbst sind damit nicht verschlüsselt. PIN vergessen? Dann hilft nur App-Daten löschen und eine Sicherung wiederherstellen.</p>';
    return sheet(title, body);
  }
  function pressPin(k, mode) {
    if (k === "del") pinEntry = pinEntry.slice(0, -1);
    else if (pinEntry.length < 4) pinEntry += k;
    pinError = "";
    if (pinEntry.length < 4) { render(); return; }
    var entered = pinEntry;
    pinEntry = "";
    if (mode === "lock") {
      hashPin(entered).then(function (h) {
        if (h === R.getSettings().pinHash) { locked = false; pinError = ""; maybeShowNews(); maybePromptBackup(); }
        else pinError = "Falsche PIN";
        render();
      });
      return;
    }
    if (pinDraft === null) { pinDraft = entered; render(); return; }
    if (pinDraft !== entered) { pinDraft = null; pinError = "Die PINs waren unterschiedlich — nochmal."; render(); return; }
    hashPin(entered).then(function (h) {
      R.setSetting("pinHash", h);
      pinDraft = null; ui.sheet = null; showToast("PIN-Sperre ist an"); render();
    });
  }
  var hiddenAt = 0;
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else if (R.getSettings().pinHash && hiddenAt && Date.now() - hiddenAt > 60000) { locked = true; pinEntry = ""; render(); }
    // Nach längerer Pause (20 Min.) wieder mit „Heute“ starten, wenn der Schalter an ist
    if (document.visibilityState === "visible" && hiddenAt && Date.now() - hiddenAt > 20 * 60000 && startToday() && !ui.sheet && !ui.mapView && R.isOnboarded() && R.activeTripCode() && !ui.widget) { ui.view = "trip"; ui.widget = true; render(); }
  });

  /* ----- Favoriten verwalten ----- */

  function renderFavorites() {
    var favs = R.getSettings().favorites || [];
    var body = favs.length ? '<div class="rows">' + favs.map(function (f) {
      return '<div class="row">' + pict(f.cat) + '<span class="row-main"><span class="row-title">' + esc(f.note || f.sub || R.catFor(f.cat).label) + "</span>" +
        '<span class="row-meta">' + esc(R.catFor(f.cat).label) + (f.sub ? " · " + esc(f.sub) : "") + (f.cash ? " · bar" : "") + "</span></span>" +
        '<span class="row-amt"><b>' + money(f.amount, f.cur) + '</b><button class="link-btn" data-a="fav-del" data-id="' + esc(f.id) + '">Entfernen</button></span></div>';
    }).join("") + "</div>" : '<div class="empty"><h3>Noch keine Favoriten</h3><p>Beim Eintragen unter „Details“ → „Als Favorit merken“. Danach reicht ein Tipp — z. B. für den täglichen Flat White.</p></div>';
    return sheet("Favoriten", body);
  }

  /* ----- Karte ----- */

  var mapPickTmp = null;
  function mapEntries(s, cat) {
    return s.expenses.filter(function (e) { return isExpense(e) && (!cat || e.category === cat); });
  }
  function renderMapView(s) {
    var pick = ui.mapView === "pick" || ui.mapView === "pickplace";
    var unknown = !pick && window.TripCashMap.unknownPlaces ? window.TripCashMap.unknownPlaces(s.expenses) : [];
    var cats = R.CATEGORIES.filter(function (c) { return s.expenses.some(function (e) { return e.category === c.id && window.TripCashMap.hasPosition(e); }); });
    var chips = pick ? "" : '<div class="chips map-chips"><button class="chip heat-chip' + (ui.mapHeat ? " on" : "") + '" data-a="map-heat-toggle">🔥 Heatmap</button><button class="chip' + (!ui.mapCat ? " on" : "") + '" data-a="map-cat" data-cat="">Alle</button>' +
      cats.map(function (c) { return '<button class="chip' + (ui.mapCat === c.id ? " on" : "") + '" data-a="map-cat" data-cat="' + c.id + '"><i style="background:' + R.catColor(c.id) + '"></i>' + esc(c.label) + "</button>"; }).join("") + "</div>";
    return '<div class="mapview" role="dialog" aria-label="Karte">' +
      '<header class="board map-head"><div class="board-top"><button class="board-btn" data-a="map-close" aria-label="Zurück">' + icon("back", 22) + "</button>" +
      '<div class="grow"><div class="board-title" translate="no">' + (ui.mapView === "pickplace" ? esc(ui.pickPlace.label) : pick ? tr("Ort wählen") : tr("Karte")) + '</div><div class="board-sub">' +
      (ui.mapView === "pickplace" ? (isEn() ? "Tap the exact spot — applies to all " + ui.pickPlace.n + " entries" : "Tipp auf die genaue Stelle — gilt für alle " + ui.pickPlace.n + " Einträge") : pick ? "Tipp auf die Karte, wo die Ausgabe war" : esc(s.trip.name) + " · zum Vergrößern zoomen") + "</div></div></div>" + chips +
      (unknown.length ? '<button class="map-unknown" data-a="places-unknown">📍 ' + (isEn() ? unknown.length + " places without a position — set them" : unknown.length + " Orte ohne Position — festlegen") + " ›</button>" : "") + "</header>" +
      '<div id="map-full" class="map-el"></div>' +
      (ui.mapHeat && !pick ? '<div class="map-heat-legend"><span>' + (isEn() ? "little" : "wenig") + '</span><i style="background:#ffc629"></i><i style="background:#f9a03f"></i><i style="background:#f46036"></i><i style="background:#d7263d"></i><span>' + (isEn() ? "a lot" : "viel") + "</span></div>" : "") +
      '<div class="map-ctrl"><button data-a="map-zoom" data-d="1" aria-label="Hineinzoomen">' + icon("plus", 22) + '</button><button data-a="map-zoom" data-d="-1" aria-label="Herauszoomen"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 12h14"/></svg></button>' +
      (pick ? "" : '<button data-a="map-fit" aria-label="Alle Orte zeigen">' + icon("grid", 20) + "</button>") +
      '<button data-a="map-locate" aria-label="Mein Standort">' + icon("pin", 20) + "</button></div>" +
      (ui.mapView === "pickplace" ? '<div class="map-foot"><button class="btn ghost" data-a="map-close">' + (isEn() ? "Cancel" : "Abbrechen") + '</button><button class="btn" data-a="place-pick-ok">' + icon("check", 20) + " " + (isEn() ? "Save place" : "Ort speichern") + "</button></div>"
        : pick ? '<div class="map-foot"><button class="btn ghost" data-a="map-pick-clear">Ort entfernen</button><button class="btn" data-a="map-pick-ok">' + icon("check", 20) + " Übernehmen</button></div>" : "") +
      "</div>";
  }
  function mountMaps() {
    if (!window.TripCashMap) return;
    var fresh = ui.mapFresh; ui.mapFresh = false;
    if (fresh) window.TripCashMap.forget("full");
    var s = R.getState();
    var nz = s.trip.baseCurrency === "NZD" || /neuseeland|new\s*zealand|\bnz\b|aotearoa/i.test(s.trip.name || "") ||
      s.expenses.some(function (e) { return e.currency === "NZD"; });
    var prev = document.getElementById("map-preview");
    if (prev && !ui.mapView) window.TripCashMap.mount("preview", prev, { entries: mapEntries(s), interactive: false, fitTo: nz ? "nz" : null, track: window.TripCashPolar ? window.TripCashPolar.track() : R.getTrack() }).catch(function () {});
    var full = document.getElementById("map-full");
    if (!full) return;
    if (ui.mapView === "pick" || ui.mapView === "pickplace") {
      var g = mapPickTmp || (ui.mapView === "pick" && qa && qa.geo);
      window.TripCashMap.mount("full", full, { entries: [], interactive: true, fitTo: nz ? "nz" : null,
        picker: { lat: g ? g[0] : null, lng: g ? g[1] : null, onPick: function (lat, lng) { mapPickTmp = [Math.round(lat * 1e4) / 1e4, Math.round(lng * 1e4) / 1e4]; } } }).catch(function () {});
    } else {
      window.TripCashMap.mount("full", full, { entries: mapEntries(s, ui.mapCat), interactive: true, fitTo: nz ? "nz" : null, keepView: !ui.mapFresh, heat: !!ui.mapHeat, track: window.TripCashPolar ? window.TripCashPolar.track() : R.getTrack() }).catch(function () {});
    }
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
    if (r.kind === "workbook") return renderImportWorkbook(s, d);
    if (r.kind === "bank") return renderImportBank(s, d);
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
    }).then(function (res) {
      // Kontoauszug: Orte (Laden → Ort) brauchen die Ortsliste
      var ready = res && res.kind === "bank" && window.TripCashMap && window.TripCashMap.loadPlaces ? window.TripCashMap.loadPlaces().catch(function () {}) : Promise.resolve();
      return ready.then(function () { importDraft = { result: res, fileName: file.name, target: target }; render(); });
    })
      .catch(function () { importDraft = { error: "Die Datei konnte nicht gelesen werden. Ist es eine Excel- oder CSV-Datei?", fileName: file.name, target: target }; render(); });
  }


  /* ----- Import: Kontoauszug (ASB & andere Banken) ----- */
  var BANK_WORK = /(terra\s*kiwi|pro\s*kiwi|pieters|deep\s*creek|\bdcf\b|wages?|salary|payroll|\bpay\b|lohn|holiday\s*pay)/i;
  function bankPlace(text) {
    var M = window.TripCashMap;
    if (!M || !M.findPlace) return "";
    var f = null; try { f = M.findPlace(text); } catch (x) {}
    if (!f || f.work) return "";
    var t = " " + String(text).toLowerCase().replace(/[^a-zāēīōū ]+/g, " ") + " ";
    if (t.indexOf(" " + f.key + " ") === -1) return "";
    try { return M.placeName(text) || ""; } catch (x) { return ""; }
  }
  function bankItems(s, d) {
    if (d.items) return d.items;
    var r = d.result, cur = d.cur, emps = {};
    (d.target === "new" ? [] : R.payList()).forEach(function (p) { if (p.employer && p.employer.length > 2) emps[p.employer.toLowerCase()] = p.employer; });
    // vorhandene Ausgaben je Tag (für Abgleich)
    var byDay = {}, used = {};
    (d.target === "new" ? [] : s.expenses).forEach(function (e) { if (!isExpense(e)) return; (byDay[e.date] = byDay[e.date] || []).push(e); });
    function addD(iso, n) { var dt = new Date(iso + "T12:00:00"); dt.setDate(dt.getDate() + n); return window.tcISO(dt); }
    function inCur(e) { return e.currency === cur ? e.amount : (s.rates[cur] ? R.convertExpense(e) / s.rates[cur] : e.amount); }
    d.items = r.rows.map(function (x, i) {
      var text = [x.payee, x.memo, x.type].filter(Boolean).join(" "), it = { i: i, x: x, text: text };
      if (x.dir === "in") {
        var emp = null;
        Object.keys(emps).forEach(function (k) { if (text.toLowerCase().indexOf(k) !== -1) emp = emps[k]; });
        if (/inland\s*revenue|\bird\b|tax\s*refund/i.test(text)) { it.grp = "pay"; it.kind = "refund"; it.employer = "IRD"; }
        else if (emp || BANK_WORK.test(text)) { it.grp = "pay"; it.kind = "wage"; it.employer = emp || x.payee; }
        else { it.grp = "in"; it.kind = "other"; }
      } else if (/^atm$|cash\s*withdrawal|\batm\b/i.test(x.type + " " + x.payee)) { it.grp = "atm"; }
      else if (/^(tfr|transfer|d\/c|direct credit)$/i.test(x.type) || /transfer|\btfr\b|own account|to savings|credit card payment/i.test(text)) { it.grp = "tfr"; }
      else {
        // Tankstellen auf dem Kontoauszug: „Z TE PUKE“, „BP CONNECT …“, „GULL …“
        var g = /^(z|bp|bp connect|gull|mobil|caltex|npd|waitomo|challenge|allied|rd petroleum)\b/i.test(x.payee || "") ? { category: "transport", sub: "Sprit" } : null;
        if (!g && window.TripCashScan && window.TripCashScan.nzCategory) g = window.TripCashScan.nzCategory(text);
        if (!g && /\bfee\b|charge|interest/i.test(text)) g = { category: "sonstiges", sub: "Gebühren" };
        it.category = g ? g.category : ((window.TripCashExcel && window.TripCashExcel.guessCategory(text)) || "sonstiges");
        it.sub = g ? g.sub || "" : "";
        it.place = bankPlace(x.payee || text);
        // gleicher Betrag 0–4 Tage vorher (Bank bucht oft später) = schon eingetragen
        var match = null;
        for (var k = 0; k <= 4 && !match; k++) (byDay[addD(x.date, -k)] || []).forEach(function (e) { if (!match && !used[e.id] && Math.abs(inCur(e) - x.amount) < 0.015) match = e; });
        if (match) { used[match.id] = true; it.grp = "dup"; it.match = match; }
        else if (byDay[x.date] || byDay[addD(x.date, -1)]) { it.grp = "day"; }
        else it.grp = "new";
      }
      return it;
    });
    // Abgleich je Tag: Bank-Summe vs. App-Summe
    var bankDay = {};
    d.items.forEach(function (it) { if (it.grp === "day" || it.grp === "dup") bankDay[it.x.date] = (bankDay[it.x.date] || 0) + it.x.amount; });
    d.dayDiff = {};
    Object.keys(bankDay).forEach(function (dt) { var app = 0; (byDay[dt] || []).forEach(function (e) { app += inCur(e); }); d.dayDiff[dt] = { bank: bankDay[dt], app: app }; });
    d.bsel = {};
    d.items.forEach(function (it) { d.bsel[it.i] = it.grp === "new" || it.grp === "pay"; });
    return d.items;
  }
  function renderImportBank(s, d) {
    var en = isEn(), r = d.result;
    if (!d.cur) d.cur = r.currency || s.trip.baseCurrency;
    var items = bankItems(s, d);
    var GR = [
      ["new", en ? "New — days you haven't logged" : "Neu — Tage ohne Einträge", en ? "Probably forgotten. Ticked." : "Wahrscheinlich vergessen. Angehakt."],
      ["pay", en ? "Pay & tax back → Work & pay" : "Lohn & Steuer zurück → Arbeit & Lohn", ""],
      ["day", en ? "On days you already logged" : "An Tagen, die du schon erfasst hast", en ? "Not ticked — your daily totals may already include them. Compare bank vs. app and tick what's missing." : "Nicht angehakt — deine Tagessummen enthalten sie vielleicht schon. Bank und App vergleichen und Fehlendes antippen."],
      ["dup", en ? "Already in the app (same amount)" : "Schon in der App (gleicher Betrag)", ""],
      ["atm", en ? "Cash withdrawals" : "Bargeld abgehoben", en ? "Tick to track them as cash in your wallet." : "Antippen, um sie als Bargeld im Geldbeutel zu führen."],
      ["tfr", en ? "Transfers" : "Überweisungen", en ? "Usually between your own accounts — not an expense." : "Meist zwischen deinen eigenen Konten — keine Ausgabe."],
      ["in", en ? "Other money in" : "Sonstige Eingänge", ""]
    ];
    var nSel = items.filter(function (it) { return d.bsel[it.i]; }).length;
    var body = '<div class="imp-sum"><b>' + (r.bank ? r.bank + (en ? " statement" : "-Kontoauszug") : (en ? "Bank statement" : "Kontoauszug")) + " · " + items.length + (en ? " transactions" : " Buchungen") + "</b>" +
      '<div class="hint">' + dDE(r.from, true) + " – " + dDE(r.to, true) + "</div></div>";
    GR.forEach(function (g) {
      var list = items.filter(function (it) { return it.grp === g[0]; });
      if (!list.length) return;
      var allOn = list.every(function (it) { return d.bsel[it.i]; });
      var lastDay = "";
      body += '<div class="field" translate="no"><div class="sec-head"><span class="lbl">' + esc(g[1]) + " (" + list.length + ')</span><button class="sec-link" data-a="bank-grp" data-v="' + g[0] + '">' + (allOn ? (en ? "None" : "Keine") : (en ? "All" : "Alle")) + "</button></div>" +
        (g[2] ? '<p class="hint" style="margin:0 2px 8px">' + esc(g[2]) + "</p>" : "") + '<div class="group">' + list.map(function (it) {
          var x = it.x, on = !!d.bsel[it.i], sub = [dDE(x.date, true)];
          var head = "";
          if (g[0] === "day" && x.date !== lastDay && d.dayDiff[x.date]) { var dd = d.dayDiff[x.date]; head = '<div class="bank-day">' + dDE(x.date, true) + " · " + (en ? "bank " : "Bank ") + money(dd.bank, d.cur) + " · " + (en ? "app " : "App ") + money(dd.app, d.cur) + "</div>"; }
          lastDay = x.date;
          if (it.category) sub.push(esc(tr(R.catFor(it.category).label) + (it.sub ? " · " + tr(it.sub) : "")));
          if (it.place) sub.push(esc(it.place));
          if (x.memo && x.memo !== x.payee) sub.push(esc(x.memo));
          if (it.match) sub.push("= " + esc(it.match.note || tr(R.catFor(it.match.category).label)) + " " + dDE(it.match.date, true));
          var ic = it.category ? R.catFor(it.category).emoji : g[0] === "pay" ? "💼" : g[0] === "atm" ? "💵" : g[0] === "tfr" ? "🔁" : "↩️";
          return head + '<button class="item imp-block" data-a="bank-row" data-v="' + it.i + '" role="checkbox" aria-checked="' + on + '"><span class="ic' + (on ? " sig" : "") + '">' + (on ? icon("check", 18) : ic) + '</span><span class="grow">' + esc(x.payee || x.memo || x.type || "?") +
            "<small>" + sub.join(" · ") + '</small></span><span class="val' + (x.dir === "in" ? " bank-in" : "") + '">' + (x.dir === "in" ? "+" : "") + money(x.amount, d.cur) + "</span></button>";
        }).join("") + "</div></div>";
    });
    body += '<p class="hint" style="margin-bottom:14px">' + (en ? "Card payments are added as card (not cash), with category and place where TripCash recognises the shop. You can change anything afterwards in the list."
      : "Kartenzahlungen kommen als Karte (nicht bar) rein, mit Kategorie und Ort, wenn TripCash den Laden erkennt. Alles lässt sich danach in der Liste ändern.") + "</p>" +
      (nSel ? '<button class="btn" data-a="import-go">' + icon("check", 20) + " " + nSel + (en ? " import" : " übernehmen") + "</button>" : '<button class="btn ghost" data-a="close">' + (en ? "Nothing selected — close" : "Nichts ausgewählt — schließen") + "</button>");
    return sheet(en ? "Bank import" : "Kontoauszug-Import", body, { full: true });
  }
  function runImportBank() {
    var d = importDraft, s = R.getState(), en = isEn();
    if (d.target === "new") { R.createTrip((d.result.bank || (en ? "Bank" : "Konto")) + " " + (d.result.from || "").slice(0, 7)); s = R.getState(); }
    var items = bankItems(s, d).filter(function (it) { return d.bsel[it.i]; });
    var exps = [], pays = [], cash = 0;
    items.forEach(function (it) {
      var x = it.x;
      if (it.grp === "pay" || it.grp === "in") pays.push({ date: x.date, from: "", to: "", employer: it.employer || (it.grp === "in" ? "" : x.payee), amount: x.amount, currency: d.cur, kind: it.kind || "other", note: x.payee && it.grp === "in" ? x.payee : (x.memo || "") });
      else if (it.grp === "atm") { R.addWithdrawal({ amount: x.amount, currency: d.cur, date: x.date, note: x.payee || "ATM" }); cash++; }
      else exps.push({ date: x.date, amount: x.amount, currency: d.cur, category: it.category || "sonstiges", sub: it.sub || "", note: (x.payee || x.memo || "").slice(0, 80), place: it.place || "" });
    });
    var added = exps.length ? R.importExpenses(exps).added : 0, pAdded = pays.length ? R.importPay(pays) : 0;
    importDraft = null; ui.sheet = null; ui.view = "trip"; ui.tab = "overview";
    showToast(en ? added + " expenses · " + pAdded + " payments" + (cash ? " · " + cash + " cash" : "") + " imported" : added + " Ausgaben · " + pAdded + " Zahlungen" + (cash ? " · " + cash + "× Bargeld" : "") + " übernommen");
    render();
  }

  /* ----- Import: Reise-Excel mit Tageszeilen, Zusatztabellen, mehreren Ländern ----- */

  // Erster Tag mit Tagesausgaben je Blatt — alles davor ist "vorab" (z. B. Auto, Versicherung vor Reisebeginn)
  function wbDailyStart(d, sheet) {
    var b = d.result.blocks.filter(function (x) { return x.kind === "daily" && x.sheet === sheet; })[0];
    return b ? b.from : null;
  }
  function dupKey(e) { return e.date + "|" + e.category + "|" + (e.sub || "") + "|" + e.amount; }
  function wbDupes(d) {
    var list = [];
    d.result.blocks.forEach(function (b) { if (d.sel[b.id] !== false) b.rows.forEach(function (e) { if (e.dupOf) list.push(e); }); });
    return list;
  }
  function catSubLabel(cs) {
    var p = cs.split("/");
    return p[1] === "Sprit" ? (isEn() ? "Fuel" : "Tank") : R.catFor(p[0]).label;
  }
  function wbRows(d) {
    var r = d.result, out = [];
    r.blocks.forEach(function (b) {
      if (d.sel[b.id] === false) return;
      var start = wbDailyStart(d, b.sheet);
      b.rows.forEach(function (e) {
        if (e.dupOf && d.dupSkip && d.dupSkip[dupKey(e)]) return;
        var x = Object.assign({}, e, { currency: d.cur, prepaid: b.kind === "list" && start && e.date < start });
        delete x.dupOf;
        out.push(x);
      });
    });
    return out;
  }
  var COUNTRY_CUR = { neuseeland: "NZD", australien: "AUD", thailand: "THB", malaysia: "MYR", singapur: "SGD", deutschland: "EUR", österreich: "EUR",
    usa: "USD", kanada: "CAD", japan: "JPY", indonesien: "IDR", bali: "IDR", vietnam: "VND", fidschi: "FJD", england: "GBP", großbritannien: "GBP",
    schweiz: "CHF", kambodscha: "USD", philippinen: "PHP", indien: "INR", "sri lanka": "LKR", südafrika: "ZAR", "new zealand": "NZD", australia: "AUD" };
  function wbCountries(rows) {
    var seen = [];
    rows.forEach(function (e) { if (e.country && seen.indexOf(e.country) === -1) seen.push(e.country); });
    return seen;
  }
  // Reisezeitraum: ab dem ersten Tag mit Tagesausgaben (Vorab-Käufe davor zählen nicht als Reisetage)
  function wbRange(list) {
    var daily = list.filter(function (e) { return !e.prepaid; }).map(function (e) { return e.date; }).sort();
    var all = list.map(function (e) { return e.date; }).sort();
    return { start: daily[0] || all[0], end: all[all.length - 1] };
  }

  function payKey(r) { return (r.employer || "").toLowerCase() + "|" + r.date + "|" + Math.round(r.amount * 100); }
  // nur Zahlungen, die es in der Reise noch nicht gibt (beim zweiten Import nichts doppelt zählen)
  function wbPayRows(d) {
    var out = [], have = {};
    if (d.target !== "new") R.payList().forEach(function (p) { have[payKey(p)] = true; });
    (d.result.pay || []).forEach(function (b) { if (d.sel[b.id] === false) return; b.rows.forEach(function (x) { if (!have[payKey(x)]) out.push(Object.assign({}, x, { currency: d.cur })); }); });
    return out;
  }
  function wbPayBlocks(d) {
    return (d.result.pay || []).map(function (b) {
      if (d.sel[b.id] == null) d.sel[b.id] = true;
      var on = d.sel[b.id] !== false, w = b.rows.filter(function (x) { return x.kind === "wage"; }).length, o = b.rows.length - w;
      var have = {}; if (d.target !== "new") R.payList().forEach(function (p) { have[payKey(p)] = true; });
      var old = b.rows.filter(function (x) { return have[payKey(x)]; }).length;
      var ds = b.rows.map(function (x) { return x.date; }).sort();
      return '<button class="item imp-block" data-a="imp-block" data-id="' + esc(b.id) + '" role="checkbox" aria-checked="' + on + '">' +
        '<span class="ic' + (on ? " sig" : "") + '">' + (on ? icon("check", 18) : "💼") + '</span><span class="grow">' + esc(b.title) +
        "<small>" + w + (isEn() ? " pay slips" : " Lohnzahlungen") + (o ? " + " + o + (isEn() ? " paid back" : " Rückzahlungen") : "") + " · " + dDE(ds[0], true) + " – " + dDE(ds[ds.length - 1], true) + " · " + (old ? (old === b.rows.length ? (isEn() ? "all already there" : "alle schon vorhanden") : old + (isEn() ? " already there" : " schon vorhanden")) : (isEn() ? "→ Work & pay" : "→ Arbeit & Lohn")) + "</small></span>" +
        '<span class="val">' + money(b.total, d.cur) + "</span></button>";
    }).join("");
  }
  function renderImportWorkbook(s, d) {
    var r = d.result;
    if (!d.sel) {
      // Verschiedene Blätter = verschiedene Reisen: nur das Blatt mit den neuesten Tagesdaten vorauswählen
      d.sel = {};
      var dailies = r.blocks.filter(function (b) { return b.kind === "daily"; });
      var latest = dailies.slice().sort(function (a, b) { return a.to < b.to ? 1 : -1; })[0];
      r.blocks.forEach(function (b) { d.sel[b.id] = dailies.length <= 1 || !latest || b.sheet === latest.sheet; });
      d.otherSheets = dailies.length > 1;
    }
    if (!d.cur) d.cur = r.currency || "EUR";
    // Nur ein Land ausgewählt, Zellen aber in anderer Währung formatiert (z. B. € in einer NZ-Tabelle)?
    // Dann ist meist die Landeswährung gemeint → vorschlagen, Nutzer kann umstellen.
    var oneC = wbCountries(wbRows(d));
    var localCur = oneC.length === 1 ? COUNTRY_CUR[oneC[0].toLowerCase()] : null;
    if (!d.curTouched) d.cur = localCur && localCur !== (r.currency || "EUR") && s.rates[localCur] ? localCur : (r.currency || "EUR");
    if (d.perCountry == null) d.perCountry = d.target === "new" && wbCountries(wbRows(d)).length > 1;
    var all = splitDuplicates(wbRows(d));
    var rows = all.fresh;
    var sum = rows.reduce(function (t, e) { return t + e.amount; }, 0);
    var dates = rows.map(function (e) { return e.date; }).sort();
    var blocks = r.blocks.map(function (b) {
      var on = d.sel[b.id] !== false;
      return '<button class="item imp-block" data-a="imp-block" data-id="' + esc(b.id) + '" role="checkbox" aria-checked="' + on + '">' +
        '<span class="ic' + (on ? " sig" : "") + '">' + (on ? icon("check", 18) : "") + '</span><span class="grow">' + esc(b.title) +
        "<small>" + b.rows.length + (b.rows.length === 1 ? " Ausgabe" : " Ausgaben") + " · " + dDE(b.from, true) + (b.to !== b.from ? " – " + dDE(b.to, true) : "") + "</small></span>" +
        '<span class="val">' + money(b.total, d.cur) + "</span></button>";
    }).join("");
    var curs = Object.keys(s.rates).sort();
    if (curs.indexOf(d.cur) === -1) curs.unshift(d.cur);
    var countryCounts = {};
    rows.forEach(function (e) { var c = e.country || "–"; countryCounts[c] = (countryCounts[c] || 0) + 1; });
    var selCountries = wbCountries(rows);
    var multi = d.target === "new" && selCountries.length > 1;
    var prepaidN = rows.filter(function (e) { return e.prepaid; }).length;
    var def = (d.fileName || "Meine Reise").replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim().slice(0, 40);
    def = def.charAt(0).toUpperCase() + def.slice(1);
    if (selCountries.length === 1) def = selCountries[0] + " " + (wbRange(rows).start || "").slice(0, 4);
    var body = '<div class="imp-sum"><b>' + rows.length + " Ausgaben erkannt</b>" +
      '<div class="hint">' + (dates.length ? dDE(dates[0], true) + " – " + dDE(dates[dates.length - 1], true) + " · " : "") + "Summe " + money(sum, d.cur) + "</div>" +
      (all.dupes ? '<div class="hint">' + all.dupes + " schon vorhanden — werden nicht doppelt angelegt</div>" : "") +
      (prepaidN ? '<div class="hint">' + prepaidN + " Anschaffungen vor Reisebeginn → als Vorab-Kosten (nicht im Tagesschnitt)</div>" : "") +
      '<div class="hint">Nicht übernommen: Summen, Tagesbilanzen und leere Tage.</div></div>' +
      '<div class="field"><span class="lbl">Was übernehmen?</span><div class="group">' + blocks + wbPayBlocks(d) + "</div>" +
      (d.otherSheets ? '<p class="hint" style="margin:6px 2px 0">Mehrere Blätter gefunden — vorausgewählt ist das mit den neuesten Daten. Andere Blätter (z. B. eine frühere Reise) bei Bedarf antippen.</p>' : "") + "</div>" +
      (function () {
        var dl = wbDupes(d);
        if (!dl.length) return "";
        d.dupSkip = d.dupSkip || {};
        var en = isEn();
        return '<div class="field" translate="no"><span class="lbl">' + (en ? "Maybe entered twice? (" : "Vielleicht doppelt eingetragen? (") + dl.length + ")</span>" +
          '<p class="hint" style="margin:0 2px 8px">' + (en ? "Same day, same amount in two columns. Tap to leave the second one out." : "Gleicher Tag, gleicher Betrag in zwei Spalten. Antippen, um den zweiten wegzulassen.") + "</p>" +
          '<div class="group">' + dl.map(function (e) {
            var k = dupKey(e), skip = !!d.dupSkip[k];
            return '<button class="item imp-block" data-a="imp-dup" data-v="' + esc(k) + '" role="checkbox" aria-checked="' + skip + '"><span class="ic' + (skip ? " warn" : "") + '">' + (skip ? icon("x", 16) : "") + "</span>" +
              '<span class="grow">' + dDE(e.date, true) + " · " + esc(catSubLabel(e.dupOf)) + " = " + esc(catSubLabel(e.category + (e.sub ? "/" + e.sub : ""))) +
              "<small>" + (skip ? (en ? "left out: " : "wird weggelassen: ") + esc(catSubLabel(e.category + (e.sub ? "/" + e.sub : ""))) : (en ? "both are imported" : "beide werden übernommen")) + (e.note ? " · " + esc(e.note) : "") + "</small></span>" +
              '<span class="val">' + money(e.amount, d.cur) + "</span></button>";
          }).join("") + "</div></div>";
      })() +
      '<div class="field"><span class="lbl">Beträge in der Tabelle sind in</span><div class="seg">' +
      [r.currency || "EUR", localCur].filter(function (c, i, a) { return c && a.indexOf(c) === i; }).map(function (c) {
        return '<button class="' + (c === d.cur ? "on" : "") + '" data-a="imp-cur" data-v="' + c + '">' + flagFor(c) + " " + c + "</button>";
      }).join("") + "</div>" +
      (localCur && localCur !== (r.currency || "EUR") ? '<p class="hint" style="margin:6px 2px 0"><span>Die Zellen sind als</span> ' + esc(r.currency || "EUR") + " <span>formatiert, die Reise war aber in</span> <span translate=\"no\">" + esc(oneC[0]) + "</span><span>. Bitte prüfen, welche Währung du eingetippt hast.</span></p>" : "") +
      '<select id="imp-cur" style="margin-top:8px"><option value="">Andere Währung …</option>' +
      curs.map(function (c) { return '<option value="' + c + '">' + flagFor(c) + " " + c + "</option>"; }).join("") + "</select></div>" +
      (multi ? '<div class="field"><span class="lbl">Reisen anlegen</span><div class="seg">' +
        '<button class="' + (!d.perCountry ? "on" : "") + '" data-a="imp-split" data-v="0">Eine Reise</button>' +
        '<button class="' + (d.perCountry ? "on" : "") + '" data-a="imp-split" data-v="1">Je Land eine (' + selCountries.length + ")</button></div>" +
        (d.perCountry ? '<div class="map-chips" style="margin-top:8px">' + selCountries.map(function (c) {
          return '<span class="map-chip" translate="no">' + esc(c) + " · " + (countryCounts[c] || 0) + "</span>";
        }).join("") + "</div>" : "") + "</div>" : "") +
      (d.target === "new" && !(multi && d.perCountry) ? '<div class="field"><label for="imp-name">Name der Reise</label><input id="imp-name" type="text" maxlength="40" value="' + esc(def) + '" /></div>' : "") +
      (d.target !== "new" ? '<p class="hint" style="margin-bottom:14px">Wird in <b>' + esc(s.trip.name) + "</b> übernommen.</p>" : "") +
      '<p class="hint" style="margin-bottom:14px">Jede Tageszeile wird je Kategorie zu einer Ausgabe (Tank → Transport/Sprit). Die Anmerkung des Tages hängt an der größten Ausgabe, der Ort kommt aus der Spalte „Ort“.</p>' +
      (rows.length || wbPayRows(d).length ? '<button class="btn" data-a="import-go">' + icon("check", 20) + " " + (rows.length + wbPayRows(d).length) + " übernehmen</button>" : '<button class="btn ghost" data-a="close">Nichts ausgewählt — schließen</button>');
    return sheet("Excel-Import", body, { full: true });
  }

  function runImportWorkbook() {
    var d = importDraft, r = d.result;
    var rows = splitDuplicates(wbRows(d)).fresh;
    var trips = 0, added = 0, pays = wbPayRows(d), payAdded = 0;
    function takePay(from, to) {
      var mine = pays.filter(function (p) { return !p.done && p.date >= from && p.date <= to; });
      mine.forEach(function (p) { p.done = true; });
      if (mine.length) payAdded += R.importPay(mine);
    }
    function makeTrip(name, list) {
      if (!list.length) return;
      R.createTrip(name);
      if (d.cur !== R.getState().trip.baseCurrency && R.getState().rates[d.cur]) { rebase(d.cur); R.updateTrip({ baseCurrency: d.cur }); }
      var rg = wbRange(list);
      R.updateTrip({ startDate: rg.start, endDate: rg.end });
      added += R.importExpenses(list).added;
      takePay(rg.start, rg.end);
      trips++;
    }
    var selC = wbCountries(rows);
    if (d.target === "new" && d.perCountry && selC.length > 1) {
      // Länder in zeitlicher Reihenfolge
      selC.sort(function (a, b) {
        function first(c) { return rows.filter(function (e) { return e.country === c; }).map(function (e) { return e.date; }).sort()[0]; }
        return first(a) < first(b) ? -1 : 1;
      });
      selC.forEach(function (c) { makeTrip(c, rows.filter(function (e) { return e.country === c; })); });
      var rest = rows.filter(function (e) { return !e.country; });
      if (rest.length) makeTrip("Weitere Ausgaben", rest);
    } else if (d.target === "new") {
      var nm = document.getElementById("imp-name");
      makeTrip(((nm && nm.value) || "").trim() || "Meine Reise", rows);
    } else {
      added = R.importExpenses(rows).added;
    }
    takePay("0000", "9999"); // Rest (oder Import in die aktuelle Reise)
    importDraft = null;
    ui.sheet = null;
    var payTxt = payAdded ? " · " + payAdded + (isEn() ? " payments" : " Zahlungen") : "";
    if (trips > 1) { ui.view = "home"; showToast(trips + " Reisen angelegt · " + added + " Ausgaben übernommen" + payTxt); }
    else { ui.view = "trip"; ui.tab = "overview"; showToast(added + " Ausgaben übernommen" + payTxt); }
    render();
  }

  function runImport() {
    if (!importDraft || !importDraft.result) return;
    if (importDraft.result.kind === "workbook") { runImportWorkbook(); return; }
    if (importDraft.result.kind === "bank") { runImportBank(); return; }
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
      if (!data || data.app !== "TripCash") { window.alert(tr("Das ist keine TripCash-Sicherung.")); return; }
      var n = Object.keys(data.slices || {}).length;
      var when = data.exportedAt ? new Date(data.exportedAt).toLocaleString("de-DE") : "?";
      var q = isEn() ? "Restore backup from " + when + " with " + n + (n === 1 ? " trip" : " trips") + "?\n\nEverything currently in the app will be replaced."
        : "Sicherung vom " + when + " mit " + n + (n === 1 ? " Reise" : " Reisen") + " wiederherstellen?\n\nAlles, was gerade in der App ist, wird ersetzt.";
      if (!window.confirm(q)) return;
      R.restoreBackup(data).then(function (err) { if (err) window.alert(tr(err)); else window.location.reload(); });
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
        "<p>TripCash behält deine Reisekosten im Blick — ohne Internet, ohne Excel-Gefummel.</p>" +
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
    var otherLang = isEn() ? { id: "de", label: "Deutsch" } : { id: "en", label: "English" };
    inner = '<button class="ob-lang" data-a="lang" data-lang="' + otherLang.id + '" translate="no">🌐 ' + otherLang.label + "</button>" + inner;
    var dots = '<div class="ob-dots">' + [0, 1, 2].map(function (i) { return '<i class="' + (i === step ? "on" : "") + '"></i>'; }).join("") + "</div>";
    return '<div class="ob">' + inner + dots + "</div>";
  }

  /* ---------------- Tooltip für Diagramme ---------------- */

  var tipEl = null;
  function showTip(el, x, y) {
    if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "tip"; document.body.appendChild(tipEl); }
    tipEl.innerHTML = esc(tr(el.getAttribute("data-tip"))) + (el.getAttribute("data-tip2") ? "<span>" + esc(el.getAttribute("data-tip2")) + "</span>" : "");
    tipEl.style.display = "block";
    var r = el.getBoundingClientRect();
    var left = x != null ? x : r.left + r.width / 2;
    left = Math.max(70, Math.min(window.innerWidth - 70, left));
    tipEl.style.left = left + "px";
    tipEl.style.top = Math.max(40, r.top) + "px";
  }
  function hideTip() { if (tipEl) tipEl.style.display = "none"; }

  /* ---------------- Events (delegiert) ---------------- */

  function closeSheet() {
    if (ui.sheet === "add") leaveAdd();
    else if (ui.sheet === "payedit") { ui.sheet = "pay"; ui.payEdit = null; importDraft = null; tripDraft = null; render(); return; }
    else if (ui.sheet === "day" && ui.dayBack) { ui.sheet = "period"; pendingSheetScroll = ui.dayBack.scroll; ui.dayBack = null; }
    else { ui.sheet = null; qa = null; ui.sheetBack = null; ui.dayBack = null; }
    importDraft = null; tripDraft = null; render();
  }

  appEl.addEventListener("click", function (evt) {
    var el = evt.target.closest("[data-a]");
    if (!el || !appEl.contains(el)) { hideTip(); return; }
    var a = el.getAttribute("data-a");
    var s = R.getState();

    switch (a) {
      case "sheet-bg": if (evt.target === el) closeSheet(); return;
      case "close": closeSheet(); return;
      case "tab": {
        var nt = el.getAttribute("data-tab"), same = nt === ui.tab && !ui.sheet;
        ui.tab = nt; ui.sheet = null; ui.sheetBack = null; ui.widget = false; ui.view = "trip"; render();
        var m = document.getElementById("main"); if (m && same) m.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      case "home": ui.view = "home"; ui.sheet = null; render(); return;
      case "open-trip": R.switchTrip(el.getAttribute("data-code")); ui.view = "trip"; ui.tab = "overview"; ui.catFilter = null; ui.search = ""; maybePromptBackup(); render(); return;
      case "new-trip": tripDraft = { isNew: true }; ui.sheet = "trip"; render(); setTimeout(function () { var n = document.getElementById("t-name"); if (n) n.focus(); }, 50); return;
      case "edit-trip": tripDraft = { isNew: false }; ui.sheet = "trip"; render(); return;
      case "trip-save": saveTripSheet(); return;
      case "add": openAdd("expense"); render(); return;
      case "polar-open": if (!window.TripCashPolar) return; ui.sheet = "polar"; window.TripCashPolar.open(); render(); return;
      case "ps-map": ui.sheet = null; ui.mapView = "view"; ui.mapCat = null; ui.mapFresh = true; render(); return;
      case "toggle-start-today":
        R.setSetting("startToday", !startToday());
        showToast(startToday() ? (isEn() ? "⚡ TripCash now opens with “Today”" : "⚡ TripCash öffnet jetzt direkt mit „Heute“") : (isEn() ? "TripCash opens normally again" : "TripCash öffnet wieder normal"));
        render(); return;
      case "guide": if (!window.TripCashGuides) return; ui.guide = el.getAttribute("data-v") || ""; ui.sheet = "guide"; render(); var sb = appEl.querySelector(".sheet-body"); if (sb) sb.scrollTop = 0; return;
      case "wg-open": ui.widget = true; ui.sheet = null; render(); if (!R.getSettings().wgHelpSeen) R.setSetting("wgHelpSeen", true); return;
      case "wg-close": ui.widget = false; ui.view = "trip"; ui.tab = "overview"; render(); return;
      case "wg-add": openAdd("expense"); render(); return;
      case "wg-fuel": openFuel(); render(); return;
      case "withdraw": openAdd("withdraw"); render(); return;
      case "edit": {
        var en = findExpense(el.getAttribute("data-id"));
        if (!en) return;
        var sb = appEl.querySelector(".sheet-body");
        ui.sheetBack = ui.sheet && ui.sheet !== "add" ? { sheet: ui.sheet, scroll: sb ? sb.scrollTop : 0 } : null;
        openAdd(null, en); render(); return;
      }
      case "key": pressKey(el.getAttribute("data-k")); return;
      case "qa-cur":
        qa.cur = el.getAttribute("data-cur");
        if (qa.details) { render(); return; }
        el.parentNode.querySelectorAll(".chip").forEach(function (c) { c.classList.toggle("on", c === el); });
        updateAmountDom(); return;
      case "qa-cat":
        var prevStay = qa.cat === "unterkunft";
        if (qa.cat !== el.getAttribute("data-cat")) qa.sub = "";
        var toStay = el.getAttribute("data-cat") === "unterkunft";
        if (toStay && !prevStay && qa.spreadTo && qa.spreadTo >= qa.date) { qa.checkout = addDays(qa.spreadTo, 1); qa.spreadTo = ""; }
        if (!toStay && prevStay && qa.checkout && qa.checkout > qa.date) { qa.spreadTo = addDays(qa.checkout, -1); qa.checkout = ""; }
        qa.cat = el.getAttribute("data-cat");
        if ((qa.cat === "unterkunft") !== prevStay && qa.details) { render(); return; }
        var subsEl = document.getElementById("qa-subs");
        if (subsEl) subsEl.innerHTML = subChips();
        el.parentNode.querySelectorAll(".cat").forEach(function (c) { c.classList.toggle("on", c === el); c.setAttribute("aria-checked", c === el); });
        return;
      case "qa-cash": qa.cash = el.getAttribute("data-v") === "1"; el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); updateAmountDom(); return;
      case "qa-refund": qa.refund = el.getAttribute("data-v") === "1"; el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); return;
      case "qa-details": qa.details = !qa.details; render(); return;
      case "qa-sub":
        var sv = el.getAttribute("data-v");
        qa.sub = qa.sub === sv ? "" : sv;
        el.parentNode.querySelectorAll(".chip").forEach(function (c) { c.classList.toggle("on", c.getAttribute("data-v") === qa.sub); });
        return;
      case "split-on":
        qa.splitOn = true;
        if (!qa.items.length) qa.items = [{ name: "", amt: qa.amt, cat: qa.cat, sub: qa.sub }, { name: "", amt: "", cat: qa.cat, sub: "" }];
        render(); return;
      case "split-off": qa.splitOn = false; render(); return;
      case "split-add": qa.items.push({ name: "", amt: "", cat: qa.cat, sub: "" }); render(); return;
      case "split-del": qa.items.splice(+el.getAttribute("data-i"), 1); if (!qa.items.length) qa.splitOn = false; render(); return;
      case "split-sub": (function (it) { var v = el.getAttribute("data-v"); it.sub = it.sub === v ? "" : v; })(qa.items[+el.getAttribute("data-i")]); render(); return;
      case "qa-prepaid": qa.prepaid = el.getAttribute("data-v") === "1"; el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); return;
      case "qa-fav": qa.saveFav = el.getAttribute("data-v") === "1"; el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); return;
      case "qa-split-mine": qa.splitMine = parseFloat(el.getAttribute("data-v")); el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); return;
      case "qa-split-payer": qa.splitPaidByMe = el.getAttribute("data-v") === "1"; el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el); }); return;
      case "backup-later": ui.sheet = null; render(); return;
      case "pin": pinDraft = null; pinEntry = ""; pinError = ""; ui.sheet = "pin"; render(); return;
      case "pin-key": pressPin(el.getAttribute("data-k"), "set"); return;
      case "lock-key": pressPin(el.getAttribute("data-k"), "lock"); return;
      case "pin-off": R.setSetting("pinHash", ""); ui.sheet = null; showToast("PIN-Sperre ist aus"); render(); return;
      case "favorites": ui.sheet = "favorites"; render(); return;
      case "fav-del": R.removeFavorite(el.getAttribute("data-id")); render(); return;
      case "toggle-geo":
        var ng = !R.getSettings().geo;
        R.setSetting("geo", ng);
        if (ng && navigator.geolocation) { try { navigator.geolocation.getCurrentPosition(function () {}, function () {}, { timeout: 8000 }); } catch (e) {} }
        render(); return;
      case "share-trip":
        if (!window.TripCashShare) return;
        ui.sheet = "sharetrip"; window.TripCashShare.open(); render(); return;
      case "map-open": ui.mapView = "view"; ui.mapCat = null; ui.mapFresh = true; render(); return;
      case "map-close":
        if (ui.mapView === "pick") { ui.mapView = null; render(); return; }
        if (ui.mapView === "pickplace") { ui.mapView = "view"; mapPickTmp = null; ui.sheet = "places"; render(); return; }
        ui.mapView = null; render(); return;
      case "map-pick": ui.mapView = "pick"; ui.mapFresh = true; mapPickTmp = qa && qa.geo ? qa.geo.slice() : null; render(); return;
      case "map-pick-ok": if (qa && mapPickTmp) qa.geo = mapPickTmp; ui.mapView = null; render(); return;
      case "places-unknown": ui.sheet = "places"; render(); return;
      case "place-set": {
        var pk = el.getAttribute("data-v"), pn = 0, plabel = pk;
        R.getState().expenses.forEach(function (e) { if (e.place && window.TripCashMap.normKey(e.place) === pk) { pn++; plabel = e.place; } });
        ui.pickPlace = { key: pk, label: plabel, n: pn }; ui.sheet = null; ui.mapView = "pickplace"; ui.mapFresh = true;
        var cur = (R.getSettings().placeAliases || {})[pk]; mapPickTmp = cur ? cur.slice() : null;
        render(); return;
      }
      case "place-pick-ok": {
        if (!mapPickTmp) { showToast(isEn() ? "Tap the map first" : "Erst auf die Karte tippen"); render(); return; }
        var al = Object.assign({}, R.getSettings().placeAliases || {}); al[ui.pickPlace.key] = mapPickTmp; R.setSetting("placeAliases", al);
        showToast((isEn() ? "Saved: " : "Gespeichert: ") + ui.pickPlace.label + " (" + ui.pickPlace.n + (isEn() ? " entries)" : " Einträge)"));
        ui.mapView = "view"; ui.mapFresh = false; mapPickTmp = null; render(); return;
      }
      case "place-ignore": { var ig = Object.assign({}, R.getSettings().geoCache || {}); ig[el.getAttribute("data-v")] = 0; R.setSetting("geoCache", ig); render(); return; }
      case "place-del": { var al2 = Object.assign({}, R.getSettings().placeAliases || {}); delete al2[el.getAttribute("data-v")]; R.setSetting("placeAliases", al2); render(); return; }
      case "map-pick-clear": if (qa) qa.geo = null; mapPickTmp = null; ui.mapView = null; render(); return;
      case "map-zoom": window.TripCashMap.zoom("full", +el.getAttribute("data-d")); return;
      case "map-fit": window.TripCashMap.fit("full"); return;
      case "map-locate": window.TripCashMap.locate("full"); return;
      case "map-cat":
        var mc = el.getAttribute("data-cat") || null;
        ui.mapCat = ui.mapCat === mc ? null : mc; render(); return;
      case "settle":
        var sn = el.getAttribute("data-name"), sa = parseFloat(el.getAttribute("data-amount"));
        R.settleWith(sn, sa);
        showToast("Mit " + sn + " ausgeglichen"); render(); return;
      case "fav-use": useFavorite(el.getAttribute("data-id")); return;
      case "qa-save": saveQa(); return;
      case "qa-delete":
        if (!qa.confirmDel) { qa.confirmDel = true; el.innerHTML = icon("trash", 18) + " Wirklich löschen?"; return; }
        var de = findExpense(qa.id);
        if (de && de.stayId) R.deleteStay(de.stayId); else if (de) R.deleteExpense(de.id);
        leaveAdd(); showToast("Gelöscht"); render(); return;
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
      case "lang":
        R.setSetting("lang", el.getAttribute("data-lang"));
        window.location.reload(); // sauber neu zeichnen in der neuen Sprache
        return;
      case "theme":
        R.setTheme(el.getAttribute("data-theme"));
        render(); return;
      case "gallery": ui.sheet = "gallery"; render(); return;
      case "rates": ui.sheet = "rates"; render(); return;
      case "news": ui.sheet = "news"; ui.newsFrom = ""; ui.newsAll = true; ui.newsFrom = String(+APP_VERSION - 1); render(); return;
      case "news-ok": ui.sheet = null; render(); return;
      case "notifs": {
        var un = {}; unreadNotifs(R.getState()).forEach(function (n) { un[n.id] = true; });
        ui.notifUnread = un; ui.notifSettings = false; ui.sheet = "notifs";
        markAllRead(buildNotifs(R.getState()));
        render(); return;
      }
      case "survey": svKind = "s1"; ui.sheet = "survey"; render(); return;
      case "survey2": svKind = "s2"; ui.sheet = "survey"; render(); return;
      case "survey3": svKind = "s3"; ui.sheet = "survey"; render(); return;
      case "install":
        if (installEvt) {
          var ev = installEvt; installEvt = null;
          ev.prompt();
          (ev.userChoice || Promise.resolve({})).then(function (c) { if (c && c.outcome === "accepted") { R.setSetting("installed", true); askPersist(); } render(); });
        } else { ui.sheet = "install-help"; render(); }
        return;
      case "day-detail": {
        hideTip();
        // Aus Monat/Woche heraus: ✕ am Tag führt zurück dorthin (an dieselbe Stelle)
        var psb = appEl.querySelector(".sheet-body");
        ui.dayBack = ui.sheet === "period" ? { scroll: psb ? psb.scrollTop : 0 } : null;
        ui.dayView = el.getAttribute("data-v"); ui.sheet = "day"; render(); return;
      }
      case "period-month": case "period-week":
        hideTip(); ui.period = { type: a === "period-month" ? "month" : "week", key: el.getAttribute("data-cat") }; ui.sheet = "period"; render(); return;
      case "period-step": {
        var pp = ui.period, st = +el.getAttribute("data-v");
        if (pp.type === "month") { var md = new Date(pp.key + "-15T12:00:00"); md.setMonth(md.getMonth() + st); pp.key = window.tcISO(md).slice(0, 7); }
        else pp.key = addDays(pp.key, 7 * st);
        render(); return;
      }
      case "day-step": ui.dayView = addDays(ui.dayView, +el.getAttribute("data-v")); render(); return;
      case "day-add": { var dd = ui.dayView; openAdd("expense"); qa.date = dd; qa.details = true; render(); return; }
      case "km": ui.kmEdit = null; ui.sheet = "km"; kmCurrent = null; render(); return;
      case "km-fact": kmCurrent = null; render(); return;
      case "km-add": ui.kmEdit = null; ui.sheet = "km"; render(); setTimeout(function () { var i = document.getElementById("km-val"); if (i) i.focus(); }, 80); return;
      case "km-edit": { var ko = R.odoList().filter(function (o) { return o.id === el.getAttribute("data-v"); })[0]; ui.kmEdit = ko || null; pendingSheetScroll = 0; render(); return; }
      case "km-del": R.deleteOdo(el.getAttribute("data-v")); ui.kmEdit = null; showToast(isEn() ? "Reading deleted" : "Stand gelöscht"); render(); return;
      case "km-save": {
        var kv = parseInt((document.getElementById("km-val").value || "").replace(/\D/g, ""), 10);
        if (!(kv > 0)) { var ki = document.getElementById("km-val"); ki.classList.remove("shake"); void ki.offsetWidth; ki.classList.add("shake"); return; }
        R.setOdo({ id: ui.kmEdit && ui.kmEdit.id, date: document.getElementById("km-date").value || R.todayISO(), km: kv, note: document.getElementById("km-note").value.trim() });
        ui.kmEdit = null; showToast((isEn() ? "Saved: " : "Gespeichert: ") + kmFmt(kv)); render(); return;
      }
      case "km-import": {
        var rows = parseOdoText((document.getElementById("km-paste") || {}).value);
        if (!rows.length) { var pi = document.getElementById("km-paste-info"); if (pi) pi.textContent = isEn() ? "No readings found — date line, then the reading below." : "Nichts erkannt — Datumszeile, darunter der Kilometerstand."; return; }
        var na = R.importOdo(rows);
        showToast((isEn() ? "Imported: " : "Übernommen: ") + na + (isEn() ? " readings" : " Stände")); render(); return;
      }
      case "toggle-km": R.setSetting("extraKm", !kmOn()); render(); return;
      case "toggle-nz": {
        var on = !nzOn(); R.setSetting("nzMode", on); applyBrand();
        showToast(on ? (isEn() ? "YourTripNZ is on — see the NZ tab 🥝" : "YourTripNZ ist an — schau in den NZ-Tab 🥝") : (isEn() ? "Back to plain TripCash" : "Zurück zum normalen TripCash"));
        render(); return;
      }
      case "nz-guide": ui.sheet = "nzguide"; render(); return;
      case "pay-open": ui.sheet = "pay"; ui.payEdit = null; pendingSheetScroll = 0; render(); return;
      case "pay-add": { var lp = R.payList().filter(function (p) { return p.kind === "wage"; }).pop(); ui.payEdit = { kind: "wage", employer: lp ? lp.employer : "", currency: lp ? lp.currency : R.getState().trip.baseCurrency }; ui.payMore = false; ui.sheet = "payedit"; render(); return; }
      case "pay-edit": { var pe = R.payList().filter(function (p) { return p.id === el.getAttribute("data-v"); })[0]; if (!pe) return; ui.payEdit = Object.assign({}, pe); ui.payMore = false; ui.sheet = "payedit"; render(); return; }
      case "pay-kind": payDraftRead(); ui.payEdit.kind = el.getAttribute("data-v"); render(); return;
      case "pay-more": payDraftRead(); ui.payMore = true; render(); return;
      case "pay-emp": { var pi = document.getElementById("pay-employer"); if (pi) pi.value = el.getAttribute("data-v"); return; }
      case "pay-save": paySave(); return;
      case "pay-del": if (confirm(isEn() ? "Delete this payment?" : "Diese Zahlung löschen?")) { R.deletePay(el.getAttribute("data-v")); ui.payEdit = null; ui.sheet = "pay"; render(); } return;
      case "nz-guide-on": R.setSetting("nzMode", true); applyBrand(); ui.sheet = null; ui.tab = "nz"; render(); showToast(isEn() ? "YourTripNZ is on 🥝" : "YourTripNZ ist an 🥝"); return;
      case "nz-guide-go": ui.sheet = null; ui.tab = "nz"; render(); return;
      case "nz-edit": ui.nzEdit = !ui.nzEdit; render(); return;
      case "nz-apps": ui.nzApps = !ui.nzApps; render(); return;
      case "nz-wx": if (!ui.nzBusy) nzWeatherLoad(R.getState(), el.getAttribute("data-v") === "gps"); return;
      case "nz-camp": if (!ui.nzBusy) { ui.nzCampAll = false; nzCampsLoad(R.getState(), el.getAttribute("data-v") === "gps"); } return;
      case "nz-campf": ui.nzCampF = el.getAttribute("data-v"); ui.nzCampAll = false; render(); return;
      case "nz-campall": ui.nzCampAll = true; render(); return;
      case "nz-toggle": { var hd = Object.assign({}, nzHidden()), id = el.getAttribute("data-v"); hd[id] = !hd[id]; R.setSetting("nzHidden", hd); render(); return; }
      case "map-heat-toggle": ui.mapHeat = !ui.mapHeat; render(); return;
      case "map-heat": ui.mapHeat = true; ui.mapView = "view"; ui.mapCat = null; ui.mapFresh = true; render(); return;
      case "install-later": R.setSetting("installLater", Date.now()); render(); return;
      case "backup-snooze": R.setSetting("backupLater", Date.now()); render(); return;
      case "sv-pick": {
        var q = el.getAttribute("data-q"), v = el.getAttribute("data-v"), cur = svAnswers()[q];
        svSet(q, cur === v ? "" : v);
        el.parentNode.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === el && cur !== v); });
        var c = svCount(), ce = document.getElementById("sv-count"), pi = document.querySelector(".sv-prog i");
        if (ce) ce.textContent = c.n + " / " + c.total; if (pi) pi.style.width = Math.round(c.n / c.total * 100) + "%";
        return;
      }
      case "sv-send": window.open("https://wa.me/?text=" + encodeURIComponent(svText()), "_blank"); svDone("wa"); return;
      case "sv-share":
        if (navigator.share) { navigator.share({ title: "TripCash-Umfrage", text: svText() }).then(function () { svDone("share"); }).catch(function () {}); }
        else { try { navigator.clipboard.writeText(svText()).then(function () { svDone("copy"); }); } catch (e) {} }
        return;
      case "sv-copy":
        try { navigator.clipboard.writeText(svText()).then(function () { svDone("copy"); }, function () { showToast(isEn() ? "Copying failed" : "Kopieren ging nicht"); render(); }); } catch (e) {}
        return;
      case "notif-settings": ui.notifSettings = !ui.notifSettings; render(); return;
      case "notif-toggle": {
        var off = Object.assign({}, R.getSettings().notifOff || {}), k = el.getAttribute("data-v");
        off[k] = !off[k]; R.setSetting("notifOff", off); render(); return;
      }
      case "notif-go": {
        var v = el.getAttribute("data-v");
        ui.sheet = null;
        if (v === "tab-stats") { ui.view = "trip"; ui.tab = "stats"; }
        else if (v === "tab-overview") { ui.view = "trip"; ui.tab = "overview"; }
        else if (v === "rates") { ui.sheet = "rates"; }
        else if (v === "backup") { render(); doBackup(); return; }
        else if (v === "survey") { svKind = "s1"; ui.sheet = "survey"; }
        else if (v === "survey2") { svKind = "s2"; ui.sheet = "survey"; }
        else if (v === "survey3") { svKind = "s3"; ui.sheet = "survey"; }
        else if (v === "km-add") { ui.kmEdit = null; ui.sheet = "km"; }
        else if (v === "add-yesterday") { openAdd("expense"); qa.date = addDays(R.todayISO(), -1); qa.details = true; }
        render(); return;
      }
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
      case "report": ui.reportView = true; ui.sheet = null; render(); return;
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
      case "bank-row": if (importDraft) { var bi = +el.getAttribute("data-v"); importDraft.bsel[bi] = !importDraft.bsel[bi]; render(); } return;
      case "bank-grp": if (importDraft && importDraft.items) { var gk = el.getAttribute("data-v"), gl = importDraft.items.filter(function (it) { return it.grp === gk; }), allOn = gl.every(function (it) { return importDraft.bsel[it.i]; }); gl.forEach(function (it) { importDraft.bsel[it.i] = !allOn; }); render(); } return;
      case "imp-cur": if (importDraft) { importDraft.cur = el.getAttribute("data-v"); importDraft.curTouched = true; render(); } return;
      case "imp-dup": if (importDraft) { var dk = el.getAttribute("data-v"); importDraft.dupSkip = importDraft.dupSkip || {}; importDraft.dupSkip[dk] = !importDraft.dupSkip[dk]; render(); } return;
      case "imp-block":
        var bid = el.getAttribute("data-id");
        importDraft.sel[bid] = importDraft.sel[bid] === false;
        render(); return;
      case "imp-split": importDraft.perCountry = el.getAttribute("data-v") === "1"; render(); return;
      case "backup": if (ui.sheet === "backup-due") ui.sheet = null; doBackup(); return;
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
      var v = parseNum(inp.value);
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
    } else if (t.classList.contains("km-photo-input")) {
      t.value = "";
      readOdoPhoto(file);
    } else if (t.classList.contains("photo-input")) {
      var files = Array.prototype.slice.call(t.files || []);
      t.value = "";
      files.forEach(function (f) { R.compressImage(f).then(function (u) { if (qa) { qa.photos.push(u); loadThumbs(); } }).catch(function () {}); });
    } else if (t.classList.contains("restore-input")) {
      t.value = "";
      if (file) doRestore(file);
    } else if (t.id === "imp-cur" && importDraft) {
      if (t.value) { importDraft.cur = t.value; importDraft.curTouched = true; } render();
    } else if (t.id === "qa-cur-sel" && t.value) {
      qa.cur = t.value; render();
    } else if (t.id === "c-from" || t.id === "c-to") {
      calc.from = document.getElementById("c-from").value; calc.to = document.getElementById("c-to").value; saveCalc(); updateCalc();
    } else if (t.getAttribute("data-split") && qa) {
      var it = qa.items[+t.getAttribute("data-i")];
      if (it && t.getAttribute("data-split") === "cat") { it.cat = t.value; it.sub = ""; render(); }
    } else if (t.getAttribute("data-qa") && qa) {
      qa[t.getAttribute("data-qa")] = t.value; updateAmountDom();
    } else if (t.id === "set-fee") {
      var fv = parseNum(t.value);
      R.setSetting("cardFee", Math.max(0, Math.min(10, fv)));
      showToast(fv > 0 ? "Kartengebühr " + String(fv).replace(".", ",") + " % — gilt für neue Einträge" : "Keine Kartengebühr"); render();
    }
  });

  appEl.addEventListener("input", function (evt) {
    var t = evt.target;
    if (t.id === "search") {
      ui.search = t.value;
      var lb = document.getElementById("list-body");
      if (lb) lb.innerHTML = renderListBody(R.getState());
    } else if (t.id === "km-val") {
      kmHint();
    } else if (t.id === "km-paste") {
      var pr = parseOdoText(t.value), inf = document.getElementById("km-paste-info");
      if (inf) inf.textContent = pr.length ? (isEn() ? pr.length + " readings found · " : pr.length + " Stände erkannt · ") + dDE(pr[0].date, true) + " – " + dDE(pr[pr.length - 1].date, true) + " · " + kmFmt(pr[0].km) + " → " + kmFmt(pr[pr.length - 1].km) : "";
    } else if (t.getAttribute("data-sv")) {
      svSet(t.getAttribute("data-sv"), t.value);
      var c2 = svCount(), ce2 = document.getElementById("sv-count"), pi2 = document.querySelector(".sv-prog i");
      if (ce2) ce2.textContent = c2.n + " / " + c2.total; if (pi2) pi2.style.width = Math.round(c2.n / c2.total * 100) + "%";
    } else if (t.getAttribute("data-split") && qa) {
      var si = qa.items[+t.getAttribute("data-i")], f = t.getAttribute("data-split");
      if (si && f === "name") si.name = t.value;
      if (si && f === "amt") { si.amt = t.value; updateSplitDom(); }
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
    if (locked) { if (/^[0-9]$/.test(evt.key)) pressPin(evt.key, "lock"); else if (evt.key === "Backspace") pressPin("del", "lock"); evt.preventDefault(); return; }
    if (ui.mapView && evt.key === "Escape") { ui.mapView = null; render(); return; }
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
    groups.sort(function (a, b) { return a < b ? 1 : a > b ? -1 : 0; });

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

    var range = s.trip.startDate ? dDE(s.trip.startDate, true) + (s.trip.endDate ? " bis " + dDE(s.trip.endDate, true) : "") : "";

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
  window.TripCashKit = { own: own, tr: tr, isEn: isEn, esc: esc, money: money, icon: icon, pict: pict, flagFor: flagFor, dDE: dDE, weekday: weekday, WD: WD, WD_LONG: WD_LONG,
    daysBetween: daysBetween, monthName: monthName, kmStats: kmStats, kmOn: kmOn, kmFmt: kmFmt, isExpense: isExpense, entryRow: entryRow, tripDays: tripDays,
    saveFile: saveFile, download: download, toast: function (t) { showToast(t); render(); }, rerenderSheet: function (name) { if (ui.sheet === name) render(); }, syncBack: function () { syncBackGuard(); } };

  if (window.TripCashStats) window.TripCashStats.scope = function (v) { ui.scope = v; render(); };

  window.ReisekasseUI = {
    init: function () {
      if (window.TripCashI18n) window.TripCashI18n.apply(R.getSettings().lang);
      // Ortsverzeichnis früh laden (20 KB) — für Karte, Statistik und Bon-Scanner
      if (window.TripCashMap && window.TripCashMap.loadPlaces) window.TripCashMap.loadPlaces().then(function () { if (ui.tab === "stats" && !ui.sheet) render(); }).catch(function () {});
      if (R.activeTripCode() && R.listTrips().length) ui.view = "trip";
      if (R.getSettings().pinHash) locked = true;
      handleGo();
      // Schalter „Beim Öffnen direkt ‚Heute‘ zeigen“
      if (!ui.widget && startToday() && R.isOnboarded() && R.activeTripCode() && !/[?&]go=/.test(location.search || "")) { ui.view = "trip"; ui.widget = true; }
      maybeShowNews();
      applyBrand();
      if (isStandalone()) { if (!R.getSettings().installed) R.setSetting("installed", true); askPersist(); }
      render(); dismissBoot();
      fetchNews();
      setTimeout(processGeoQueue, 2500);
      setTimeout(lookupUnknownPlaces, 6000);
      document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") { fetchNews(); processGeoQueue(); if (!ui.sheet) refreshBell(); } });
    },
    rerender: function () { if (ui.sheet || ui.photoView || ui.reportView || ui.mapView) return; render(); },
    rerenderStatus: function () {},
    setView: function (v) { ui.view = v; render(); }
  };
})();
