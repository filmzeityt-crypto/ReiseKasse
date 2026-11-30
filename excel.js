/* TripCash — Excel-Import & -Export.
   Die SheetJS-Bibliothek (vendor/xlsx.core.min.js) wird erst geladen, wenn sie
   gebraucht wird, und vom Service Worker für den Offline-Betrieb gecacht.

   Import: erkennt die Kopfzeile selbst (Datum, Betrag, Währung, Kategorie,
   Beschreibung, Ort, Bar …), versteht deutsche Zahlen ("1.234,50 €") und
   Datumsformate ("24.07.26", "2026-07-24", Excel-Datum). Zeilen ohne Datum
   bekommen das Datum der Zeile darüber — so wie man es in Excel oft führt. */

(function () {
  "use strict";

  var libPromise = null;
  function loadLib() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (libPromise) return libPromise;
    libPromise = new Promise(function (resolve, reject) {
      var sc = document.createElement("script");
      sc.src = "vendor/xlsx.core.min.js";
      sc.onload = function () { window.XLSX ? resolve(window.XLSX) : reject(new Error("xlsx missing")); };
      sc.onerror = function () { libPromise = null; reject(new Error("xlsx load failed")); };
      document.head.appendChild(sc);
    });
    return libPromise;
  }

  /* ---------------- Spalten erkennen ---------------- */

  var FIELDS = {
    date: ["datum", "date", "tag", "wann", "day"],
    amount: ["betrag", "amount", "preis", "kosten", "summe", "ausgabe", "ausgaben", "wert", "price", "cost", "eur", "euro", "€"],
    currency: ["währung", "waehrung", "currency", "whg", "wäh", "cur"],
    category: ["kategorie", "category", "kat", "art", "typ", "bereich", "rubrik"],
    note: ["beschreibung", "notiz", "was", "zweck", "bemerkung", "text", "note", "description", "posten", "artikel", "details", "kommentar", "verwendungszweck", "wofür", "wofuer", "item"],
    place: ["ort", "place", "location", "wo", "stadt", "land", "laden", "geschäft", "shop", "city"],
    cash: ["bar", "bezahlt mit", "zahlungsart", "zahlung", "payment", "bezahlt", "karte/bar"],
    reimbursed: ["erstattet", "erstattung", "reimbursed"],
    rate: ["kurs", "rate", "wechselkurs"],
    sub: ["unterkategorie", "subkategorie", "subcategory", "sub category"],
    conv: ["betrag in"],
    splitName: ["geteilt mit", "shared with", "split with"],
    share: ["mein anteil", "my share"],
    prepaid: ["vorab", "fixkosten", "prepaid"]
  };

  function norm(v) {
    return String(v == null ? "" : v).toLowerCase().replace(/\s+/g, " ").replace(/[:*]/g, "").trim();
  }

  // Bewertet, wie gut ein Kopfzellen-Text zu einem Feld passt (0 = gar nicht)
  function headerScore(text, field) {
    var t = norm(text);
    if (!t) return 0;
    var best = 0;
    FIELDS[field].forEach(function (k) {
      if (t === k) best = Math.max(best, 3);
      else if (t.indexOf(k + " ") === 0 || t.indexOf(k + "(") === 0) best = Math.max(best, 2);
      else if (k.length >= 4 && t.indexOf(k) !== -1) best = Math.max(best, 1);
    });
    return best;
  }

  function mapHeader(row) {
    var map = {};
    var used = {};
    var order = ["date", "sub", "amount", "conv", "share", "splitName", "currency", "category", "note", "place", "reimbursed", "prepaid", "rate", "cash"];
    order.forEach(function (field) {
      var bestCol = -1, bestScore = 0;
      row.forEach(function (cell, ci) {
        if (used[ci]) return;
        var sc = headerScore(cell, field);
        if (sc > bestScore) { bestScore = sc; bestCol = ci; }
      });
      if (bestCol !== -1) { map[field] = bestCol; used[bestCol] = true; }
    });
    return map;
  }

  /* ---------------- Werte verstehen ---------------- */

  var SYMBOLS = { "€": "EUR", "$": "USD", "£": "GBP", "฿": "THB", "¥": "JPY", "₫": "VND", "₺": "TRY", "₹": "INR", "₩": "KRW", "zł": "PLN", "kč": "CZK", "rp": "IDR", "chf": "CHF" };

  function currencyIn(str) {
    var s = String(str || "");
    var m = s.match(/\b([A-Z]{3})\b/);
    if (m && m[1] !== "NaN") return m[1];
    var low = s.toLowerCase();
    for (var sym in SYMBOLS) if (low.indexOf(sym) !== -1) return SYMBOLS[sym];
    return null;
  }

  function parseAmount(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    var s = String(v == null ? "" : v).trim();
    if (!s) return NaN;
    var neg = /^-|^\(.*\)$|-$/.test(s.replace(/\s/g, ""));
    s = s.replace(/[^0-9.,]/g, "");
    if (!s) return NaN;
    var lastC = s.lastIndexOf(","), lastD = s.lastIndexOf(".");
    if (lastC !== -1 && lastD !== -1) {
      // Beides vorhanden: das hintere Zeichen ist das Dezimaltrennzeichen
      if (lastC > lastD) s = s.replace(/\./g, "").replace(",", ".");
      else s = s.replace(/,/g, "");
    } else if (lastC !== -1) {
      s = (s.match(/,/g).length > 1) ? s.replace(/,/g, "") : s.replace(",", ".");
    } else if (lastD !== -1) {
      // "1.500" oder "1.234.567" = deutsche Tausenderpunkte
      if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    }
    var n = parseFloat(s);
    return neg ? -n : n;
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(y, m, d) {
    if (y < 100) y += 2000;
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
    return y + "-" + pad(m) + "-" + pad(d);
  }

  function parseDate(v, fallbackYear) {
    if (v == null || v === "") return null;
    if (v instanceof Date && !isNaN(v)) {
      // SheetJS liefert Mitternacht in UTC-nahen Zeiten — 12 h dazu vermeidet Tagessprünge
      var d = new Date(v.getTime() + 12 * 3600000);
      return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    if (typeof v === "number") {
      if (v > 20000 && v < 80000) { // Excel-Seriennummer
        var dt = new Date(Math.round((v - 25569) * 86400000) + 12 * 3600000);
        return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      }
      return null;
    }
    var s = String(v).trim();
    var m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/))) return iso(+m[3], +m[2], +m[1]);
    if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.?$/))) return iso(fallbackYear, +m[2], +m[1]);
    return null;
  }

  function truthy(v, header) {
    var s = norm(v);
    if (!s) return false;
    if (/^(ja|yes|x|1|true|wahr|✓|✔|y|j)$/.test(s)) return true;
    if (/\b(bar|cash|bargeld)\b/.test(s)) return true;
    return false;
  }

  /* ---------------- Kategorien ---------------- */

  var CAT_WORDS = {
    unterkunft: ["unterkunft", "hotel", "hostel", "airbnb", "übernachtung", "uebernachtung", "zimmer", "camping", "accommodation", "resort", "pension", "guesthouse", "gästehaus", "bungalow", "homestay", "lodge"],
    transport: ["transport", "taxi", "grab", "uber", "bolt", "bus", "bahn", "zug", "train", "flug", "flight", "fähre", "faehre", "ferry", "boot", "roller", "scooter", "mietwagen", "benzin", "tanken", "sprit", "maut", "parken", "tuk", "metro", "u-bahn", "ubahn", "fahrt", "transfer", "visum", "visa"],
    essen: ["essen", "food", "restaurant", "café", "cafe", "kaffee", "coffee", "frühstück", "fruehstueck", "mittag", "abendessen", "dinner", "lunch", "breakfast", "snack", "bier", "beer", "drinks", "getränk", "getraenk", "streetfood", "imbiss", "lebensmittel", "supermarkt", "7-eleven", "eis", "wasser", "bar"],
    freizeit: ["freizeit", "eintritt", "tour", "ausflug", "museum", "tempel", "temple", "massage", "aktivität", "aktivitaet", "tauchen", "diving", "schnorcheln", "party", "kino", "spa", "nationalpark", "sightseeing", "activity", "ticket", "kurs", "show"],
    einkauf: ["einkauf", "shopping", "kleidung", "souvenir", "geschenk", "apotheke", "drogerie", "sim", "kosmetik", "shop", "markt", "klamotten", "medizin", "einkaufen"],
    sonstiges: ["sonstiges", "sonstige", "other", "misc", "diverses", "gebühr", "gebuehr", "trinkgeld"]
  };

  function guessCategory(text) {
    var t = norm(text);
    if (!t) return null;
    var ids = window.Reisekasse ? window.Reisekasse.CATEGORIES : [];
    for (var i = 0; i < ids.length; i++) {
      if (t === ids[i].id || t === ids[i].label.toLowerCase()) return ids[i].id;
    }
    var order = ["unterkunft", "transport", "freizeit", "einkauf", "essen", "sonstiges"];
    for (var j = 0; j < order.length; j++) {
      var words = CAT_WORDS[order[j]];
      for (var k = 0; k < words.length; k++) {
        var w = words[k];
        var re = w.length <= 4 ? new RegExp("(^|[^a-zäöüß])" + w.replace(/[-.]/g, "\\$&") + "([^a-zäöüß]|$)") : null;
        if (re ? re.test(t) : t.indexOf(w) !== -1) return order[j];
      }
    }
    return null;
  }

  /* ---------------- Datei → Tabelle ---------------- */

  function splitCsv(text) {
    var firstLine = text.split(/\r?\n/)[0] || "";
    var counts = { ";": 0, ",": 0, "\t": 0 };
    for (var i = 0; i < firstLine.length; i++) if (counts.hasOwnProperty(firstLine[i])) counts[firstLine[i]]++;
    var delim = counts[";"] >= counts[","] && counts[";"] >= counts["\t"] ? ";" : (counts["\t"] > counts[","] ? "\t" : ",");
    if (!counts[";"] && !counts[","] && !counts["\t"]) delim = ";";
    var rows = [], row = [], cell = "", q = false;
    for (var p = 0; p < text.length; p++) {
      var c = text[p];
      if (q) {
        if (c === '"') { if (text[p + 1] === '"') { cell += '"'; p++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[p + 1] === "\n") p++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function decodeText(buf) {
    var utf = new TextDecoder("utf-8").decode(buf);
    if (utf.indexOf("�") === -1) return utf.replace(/^﻿/, "");
    try { return new TextDecoder("windows-1252").decode(buf); } catch (e) { return utf; }
  }

  function readFileBuffer(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error("read failed")); };
      r.readAsArrayBuffer(file);
    });
  }

  // Liefert alle Blätter als [{name, rows}]
  function fileToSheets(file) {
    var isCsv = /\.(csv|txt|tsv)$/i.test(file.name || "");
    return readFileBuffer(file).then(function (buf) {
      if (isCsv) return [{ name: file.name, rows: splitCsv(decodeText(buf)) }];
      return loadLib().then(function (X) {
        var wb = X.read(new Uint8Array(buf), { type: "array", cellDates: true });
        return wb.SheetNames.map(function (n) {
          return { name: n, rows: X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }) };
        });
      });
    });
  }

  /* ---------------- Tabelle → Einträge ---------------- */

  function findHeader(rows) {
    var best = null;
    for (var i = 0; i < Math.min(rows.length, 25); i++) {
      var map = mapHeader(rows[i] || []);
      var score = (map.date !== undefined ? 2 : 0) + (map.amount !== undefined ? 3 : 0) +
        (map.note !== undefined ? 1 : 0) + (map.category !== undefined ? 1 : 0);
      if (map.amount !== undefined && score >= 4 && (!best || score > best.score)) best = { index: i, map: map, score: score };
    }
    return best;
  }

  // Ohne Kopfzeile: Spalten am Inhalt erkennen
  function guessByContent(rows, year) {
    var cols = 0;
    rows.forEach(function (r) { cols = Math.max(cols, (r || []).length); });
    var dateHits = [], numHits = [], textHits = [];
    for (var c = 0; c < cols; c++) { dateHits[c] = 0; numHits[c] = 0; textHits[c] = 0; }
    rows.slice(0, 60).forEach(function (r) {
      (r || []).forEach(function (v, c) {
        if (v === "" || v == null) return;
        if (parseDate(v, year)) dateHits[c]++;
        else if (!isNaN(parseAmount(v)) && !/[a-zäöü]{3,}/i.test(String(v))) numHits[c]++;
        else textHits[c]++;
      });
    });
    function argmax(arr, skip) {
      var bi = -1;
      arr.forEach(function (v, i) { if (v > 0 && skip.indexOf(i) === -1 && (bi === -1 || v > arr[bi])) bi = i; });
      return bi;
    }
    var map = {};
    var d = argmax(dateHits, []);
    if (d !== -1) map.date = d;
    var a = argmax(numHits, [d]);
    if (a === -1) return null;
    map.amount = a;
    var t = argmax(textHits, [d, a]);
    if (t !== -1) map.note = t;
    return { index: -1, map: map };
  }

  function analyzeSheet(rows, opts) {
    opts = opts || {};
    var year = opts.year || new Date().getFullYear();
    var base = opts.baseCurrency || "EUR";
    rows = (rows || []).filter(function (r) { return r && r.some(function (v) { return v !== "" && v != null; }); });
    var head = findHeader(rows) || guessByContent(rows, year);
    if (!head) return { ok: false, reason: "Keine Spalte mit Beträgen gefunden." };
    var map = head.map;
    var headerRow = head.index >= 0 ? rows[head.index] : null;
    var headerCurrency = headerRow && map.amount !== undefined ? currencyIn(headerRow[map.amount]) : null;

    var out = [], skipped = 0, lastDate = null, negatives = 0;
    rows.slice(head.index + 1).forEach(function (r) {
      function col(f) { return map[f] !== undefined ? r[map[f]] : ""; }
      var rawAmt = col("amount");
      var amt = parseAmount(rawAmt);
      var noteVal = String(col("note") == null ? "" : col("note")).trim();
      var catVal = String(col("category") == null ? "" : col("category")).trim();
      var firstTxt = norm(r.filter(function (v) { return typeof v === "string" && v.trim(); })[0] || "");
      // Summen-/Zwischenzeilen überspringen
      if (/^(summe|gesamt|total|zwischensumme|übertrag|uebertrag)\b/.test(firstTxt) ||
          /^(summe|gesamt|total)/.test(norm(noteVal)) || /^(summe|gesamt|total)/.test(norm(catVal))) { skipped++; return; }
      if (isNaN(amt) || amt === 0) { if (rawAmt !== "" && rawAmt != null) skipped++; return; }
      var date = parseDate(col("date"), year) || lastDate;
      if (!date) { skipped++; return; }
      lastDate = date;
      if (amt < 0) negatives++;
      var cur = String(col("currency") || "").trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(cur)) cur = currencyIn(col("currency")) || currencyIn(rawAmt) || headerCurrency || base;
      var category = guessCategory(catVal) || guessCategory(noteVal) || "sonstiges";
      var note = noteVal;
      if (catVal && !guessCategory(catVal)) note = note ? note + " · " + catVal : catVal;
      var rate = parseAmount(col("rate"));
      out.push({
        date: date, amount: amt, currency: cur, category: category, note: note,
        place: String(col("place") == null ? "" : col("place")).trim(),
        cash: map.cash !== undefined ? truthy(col("cash")) : false,
        reimbursed: map.reimbursed !== undefined ? truthy(col("reimbursed")) : false,
        prepaid: map.prepaid !== undefined ? truthy(col("prepaid")) : false,
        sub: map.sub !== undefined ? String(col("sub") == null ? "" : col("sub")).trim() : "",
        split: (function () {
          var nm = map.splitName !== undefined ? String(col("splitName") == null ? "" : col("splitName")).trim() : "";
          if (!nm) return null;
          var full = parseAmount(col("conv")), share = parseAmount(col("share"));
          var mine = full > 0 && share >= 0 && share < full ? Math.round(share / full * 1000) / 1000 : 0.5;
          return { name: nm, mine: mine, paidByMe: true };
        })(),
        rate: rate > 0 && cur !== base ? rate : 0
      });
    });
    // Werden Ausgaben durchgehend negativ geführt, Vorzeichen umdrehen
    var flip = negatives > out.length / 2;
    var rowsOut = [];
    out.forEach(function (e) {
      if (flip) e.amount = -e.amount;
      if (e.amount > 0) rowsOut.push(e); else skipped++;
    });
    var labels = {};
    if (headerRow) Object.keys(map).forEach(function (f) { labels[f] = String(headerRow[map[f]]); });
    return { ok: rowsOut.length > 0, rows: rowsOut, skipped: skipped, labels: labels, guessed: head.index < 0,
      reason: rowsOut.length ? "" : "Keine Zeilen mit Datum und Betrag gefunden." };
  }

  // Bestes Blatt einer Datei auswerten
  function parseFile(file, opts) {
    return fileToSheets(file).then(function (sheets) {
      var best = null;
      sheets.forEach(function (sh) {
        var res = analyzeSheet(sh.rows, opts);
        res.sheet = sh.name;
        if (!best || (res.rows ? res.rows.length : 0) > (best.rows ? best.rows.length : 0)) best = res;
      });
      return best || { ok: false, reason: "Die Datei ist leer." };
    });
  }

  /* ---------------- Export ---------------- */

  function dateCell(isoDate) {
    var p = (isoDate || "").split("-");
    if (p.length !== 3) return { t: "s", v: isoDate || "" };
    // Excel-Datum als Zahl, damit Sortieren/Filtern in Excel funktioniert
    var serial = Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000 + 25569;
    var en = window.TripCashI18n && window.TripCashI18n.lang() === "en";
    return { t: "n", v: serial, z: en ? "DD/MM/YYYY" : "DD.MM.YYYY" };
  }
  function tr(s) { return window.TripCashI18n ? window.TripCashI18n.t(s) : s; }
  function num(v, fmt) { return { t: "n", v: Math.round(v * 100) / 100, z: fmt || "#,##0.00" }; }
  function str(v) { return { t: "s", v: v == null ? "" : String(v) }; }

  function sheetFrom(X, aoa, widths) {
    var ws = {};
    var maxC = 0;
    aoa.forEach(function (row, r) {
      row.forEach(function (cell, c) {
        if (cell == null) return;
        ws[X.utils.encode_cell({ r: r, c: c })] = cell;
        maxC = Math.max(maxC, c);
      });
    });
    ws["!ref"] = X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, aoa.length - 1), c: maxC } });
    ws["!cols"] = widths.map(function (w) { return { wch: w }; });
    return ws;
  }

  function exportXlsx() {
    var R = window.Reisekasse;
    var s = R.getState();
    var base = s.trip.baseCurrency;
    return loadLib().then(function (X) {
      var wb = X.utils.book_new();

      // Blatt 1: Ausgaben (älteste zuerst, wie man es in Excel führt)
      var exps = s.expenses.filter(function (e) { return e.kind !== "settlement" && e.kind !== "withdrawal"; })
        .slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0); });
      var head = ["Datum", "Kategorie", "Unterkategorie", "Beschreibung", "Ort", "Betrag", "Währung", "Kurs", "Betrag in " + base, "Bezahlt mit", "Erstattet", "Vorab", "Geteilt mit", "Mein Anteil in " + base].map(function (h) { return str(tr(h)); });
      var aoa = [head];
      exps.forEach(function (e) {
        var conv = R.convertFull(e);
        aoa.push([
          dateCell(e.date), str(tr(R.catFor(e.category).label)), str(tr(e.sub || "")), str(e.note || ""), str(e.place || ""),
          num(Number(e.amount)), str(e.currency),
          { t: "n", v: e.currency === base ? 1 : (e.amount ? conv / e.amount : 0), z: "0.0000##" },
          num(conv), str(tr(e.cash ? "Bar" : "Kartenzahlung")), str(e.reimbursed ? tr("ja") : ""), str(e.prepaid ? tr("ja") : ""),
          str(e.split && e.split.name ? e.split.name : ""), num(R.convertExpense(e))
        ]);
      });
      if (exps.length) {
        var last = exps.length + 1;
        aoa.push([]);
        aoa.push([str(tr("Summe")), null, null, null, null, null, null, null,
          { t: "n", f: "SUM(I2:I" + last + ")", v: exps.reduce(function (t, e) { return t + R.convertFull(e); }, 0), z: "#,##0.00" },
          null, null, null, null,
          { t: "n", f: "SUM(N2:N" + last + ")", v: exps.reduce(function (t, e) { return t + R.convertExpense(e); }, 0), z: "#,##0.00" }]);
      }
      X.utils.book_append_sheet(wb, sheetFrom(X, aoa, [12, 13, 16, 32, 18, 12, 9, 10, 14, 11, 10, 8, 14, 16]), (window.TripCashI18n && window.TripCashI18n.lang() === "en" ? "Expenses" : "Ausgaben"));

      // Blatt 2: Kategorien
      var d = R.computeDerived("all", true);
      var catAoa = [[str(tr("Kategorie")), str(tr("Betrag in " + base)), str(tr("Anteil"))]];
      d.byCat.slice().sort(function (a, b) { return b.value - a.value; }).forEach(function (c) {
        catAoa.push([str(tr(c.label)), num(c.value), { t: "n", v: d.totalBase ? c.value / d.totalBase : 0, z: "0.0%" }]);
      });
      catAoa.push([]);
      catAoa.push([str(tr("Gesamt")), num(d.totalBase)]);
      catAoa.push([str(tr("Tage")), { t: "n", v: d.dayCount }]);
      catAoa.push([str(tr("Ø pro Tag")), num(d.avgPerDay)]);
      if (s.trip.budget > 0) {
        catAoa.push([str(tr("Budget")), num(s.trip.budget)]);
        catAoa.push([str(tr("Übrig")), num(s.trip.budget - R.computeDerived("all", false).totalBase)]);
      }
      X.utils.book_append_sheet(wb, sheetFrom(X, catAoa, [16, 16, 10]), tr("Kategorien"));

      // Blatt 3: pro Tag
      var dayMap = {};
      exps.forEach(function (e) { dayMap[e.date] = (dayMap[e.date] || 0) + R.convertExpense(e); });
      var dayAoa = [[str(tr("Datum")), str(tr("Ausgaben in " + base))]];
      Object.keys(dayMap).sort().forEach(function (k) { dayAoa.push([dateCell(k), num(dayMap[k])]); });
      X.utils.book_append_sheet(wb, sheetFrom(X, dayAoa, [12, 18]), tr("Pro Tag"));

      // Blatt 4: Bargeld (nur wenn genutzt)
      var wds = s.expenses.filter(function (e) { return e.kind === "withdrawal"; });
      if (wds.length) {
        var wAoa = [[str(tr("Datum")), str(tr("Abgehoben")), str(tr("Währung")), str(tr("Notiz"))]];
        wds.slice().reverse().forEach(function (e) { wAoa.push([dateCell(e.date), num(e.amount), str(e.currency), str(e.note || "")]); });
        X.utils.book_append_sheet(wb, sheetFrom(X, wAoa, [12, 12, 9, 30]), tr("Bargeld"));
      }

      var name = (s.trip.name || "Reise").replace(/[^\wÀ-ſ -]/g, "").trim() || "Reise";
      var out = X.write(wb, { bookType: "xlsx", type: "array" });
      return { blob: new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename: name + " - TripCash.xlsx" };
    });
  }

  window.TripCashExcel = {
    preload: function () { return loadLib().catch(function () {}); },
    parseFile: parseFile,
    analyzeSheet: analyzeSheet,
    exportXlsx: exportXlsx,
    guessCategory: guessCategory, parseAmount: parseAmount, parseDate: parseDate, currencyIn: currencyIn,
    _test: { parseAmount: parseAmount, parseDate: parseDate, guessCategory: guessCategory, splitCsv: splitCsv }
  };
})();
