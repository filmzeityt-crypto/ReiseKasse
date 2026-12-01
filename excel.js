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
      // SheetJS liefert das Datum als Mitternacht in der Ortszeit des Geräts (in Neuseeland UTC+13!).
      // Daher die lokalen Werte nehmen; liegt die Uhrzeit nahe Mitternacht UTC, die UTC-Werte.
      if (v.getHours() === 0 && v.getMinutes() < 60) return iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
      if (v.getUTCHours() === 0) return iso(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
      return iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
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
    transport: ["rego", "wof", "carjam", "auto", "repairs", "repair", "werkstatt", "reifen", "tyre", "battery", "fuel cap", "aa-member", "parken", "parking", "transport", "taxi", "grab", "uber", "bolt", "bus", "bahn", "zug", "train", "flug", "flight", "fähre", "faehre", "ferry", "boot", "roller", "scooter", "mietwagen", "benzin", "tanken", "sprit", "maut", "parken", "tuk", "metro", "u-bahn", "ubahn", "fahrt", "transfer", "visum", "visa"],
    essen: ["essen", "food", "restaurant", "café", "cafe", "kaffee", "coffee", "frühstück", "fruehstueck", "mittag", "abendessen", "dinner", "lunch", "breakfast", "snack", "bier", "beer", "drinks", "getränk", "getraenk", "streetfood", "imbiss", "lebensmittel", "supermarkt", "7-eleven", "eis", "wasser", "bar"],
    freizeit: ["freizeit", "eintritt", "tour", "ausflug", "museum", "tempel", "temple", "massage", "aktivität", "aktivitaet", "tauchen", "diving", "schnorcheln", "party", "kino", "spa", "nationalpark", "sightseeing", "activity", "ticket", "kurs", "show"],
    einkauf: ["2degrees", "handyvertrag", "handyvertag", "kmart", "warehouse", "ikea", "einkauf", "shopping", "kleidung", "souvenir", "geschenk", "apotheke", "drogerie", "sim", "kosmetik", "shop", "markt", "klamotten", "medizin", "einkaufen"],
    sonstiges: ["sonstiges", "sonstige", "other", "misc", "diverses", "gebühr", "gebuehr", "trinkgeld", "insurance", "versicherung", "fotobuch"]
  };

  // Kontext: "Camping pot", "Campingstuhl", "Gas für Kocher" = Ausrüstung (Einkauf), nicht Unterkunft
  var GEAR = /(pot\b|topf|pan\b|pfanne|stuhl|chair|tisch|table|kocher|cooker|stove|gas\b|kartusche|canister|lampe|lamp|torch|lantern|matte|mat\b|matratze|mattress|zelt|tent|schlafsack|sleeping|tarp|plane|kühlbox|cooler|chilly|bin\b|geschirr|besteck|cutlery|kanister|eimer|bucket|seil|rope|heringe|pegs|kissen|pillow|decke|blanket|ausrüstung|gear|equipment|shop\b|store\b|laden|zeug|sachen|mitre|bunnings|kmart|warehouse|kathmandu|torpedo|briscoes)/;
  function guessCategory(text) {
    var t = norm(text);
    if (!t) return null;
    if (/camp/.test(t) && GEAR.test(t)) return "einkauf";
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
    var lines = text.split(/\r?\n/).slice(0, 15), firstLine = lines[0] || "";
    var counts = { ";": 0, ",": 0, "\t": 0 };
    for (var i = 0; i < firstLine.length; i++) if (counts.hasOwnProperty(firstLine[i])) counts[firstLine[i]]++;
    if (!counts[";"] && !counts[","] && !counts["\t"]) {
      // erste Zeile ohne Trennzeichen (z. B. „Created date / time : …“) → die Zeile mit den meisten nehmen
      lines.forEach(function (l) {
        var c = { ";": 0, ",": 0, "\t": 0 };
        for (var k = 0; k < l.length; k++) if (c.hasOwnProperty(l[k])) c[l[k]]++;
        if (c[","] + c[";"] + c["\t"] > counts[","] + counts[";"] + counts["\t"]) counts = c;
      });
    }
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
        var wb = X.read(new Uint8Array(buf), { type: "array", cellDates: true, cellNF: true });
        return wb.SheetNames.map(function (n) {
          var ws = wb.Sheets[n];
          var start = ws["!ref"] ? X.utils.decode_range(ws["!ref"]).s : { r: 0, c: 0 };
          return {
            name: n,
            rows: X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" }),
            // Zahlenformat einer Zelle (z. B. '#,##0.00 "€"') — verrät die Währung
            fmt: function (i, c) { var cell = ws[X.utils.encode_cell({ r: start.r + i, c: start.c + c })]; return (cell && cell.z) || ""; }
          };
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

  /* ---------------- Tagesformat & Zusatztabellen ----------------
     Typisches Reise-Excel: eine Zeile pro Tag, je Kategorie eine Spalte
     (Sonstige | Tank | Transport | Unterkunft | Aktivitäten | Essen | Einkauf),
     dazu Land, Ort, Anmerkungen — und daneben kleine Listen
     ("Besondere Anschaffungen", "Flüge", "Extra Ausgaben" …). */

  var DAY_CATS = [
    [/^(sonstige|sonstiges|sonst\.?|other|misc|diverses)$/, "sonstiges", ""],
    [/^(tank|tanken|sprit|benzin|diesel|fuel|petrol)$/, "transport", "Sprit"],
    [/^(transport|fahrten|fahrt|verkehr|travel|transportation)$/, "transport", ""],
    [/^(unterkunft|unterkünfte|übernachtung|uebernachtung|hotel|hostel|accommodation|stay)$/, "unterkunft", ""],
    [/^(aktivitäten|aktivitaeten|aktivität|freizeit|ausflüge|activities|activity|fun)$/, "freizeit", ""],
    [/^(essen|food|lebensmittel|verpflegung|restaurant|essen & trinken|essen und trinken)$/, "essen", ""],
    [/^(einkauf|einkäufe|einkaeufe|shopping|einkaufen)$/, "einkauf", ""]
  ];
  function dayCat(h) {
    var t = norm(h);
    for (var i = 0; i < DAY_CATS.length; i++) if (DAY_CATS[i][0].test(t)) return { cat: DAY_CATS[i][1], sub: DAY_CATS[i][2] };
    return null;
  }

  function curFromFmt(z) {
    z = String(z || "");
    if (/€|EUR/i.test(z)) return "EUR";
    if (/\$-1409|NZ\$|NZD/i.test(z)) return "NZD";
    if (/\$-C09|A\$|AUD/i.test(z)) return "AUD";
    if (/£|GBP/.test(z)) return "GBP";
    if (/฿|THB/.test(z)) return "THB";
    if (/\$-409|US\$|USD/.test(z)) return "USD";
    return null;
  }

  var COUNTRY_FIX = { austalien: "Australien", australia: "Australien", "new zealand": "Neuseeland", "neu seeland": "Neuseeland", singapore: "Singapur", thailand: "Thailand", malaysia: "Malaysia" };
  function cleanCountry(v) {
    var s = String(v == null ? "" : v).split(/[\/,]| - /)[0].trim();
    if (!s) return "";
    var k = s.toLowerCase();
    if (COUNTRY_FIX[k]) return COUNTRY_FIX[k];
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  // "Bangkok (14.30)--> (Ayutthaya) --> Chiang Mai (8.45)" → "Chiang Mai"
  function cleanPlace(v) {
    var raw = String(v == null ? "" : v);
    // "Prokiwi (-->Waihi Beach--> Thames)": Route in Klammern = an dem Tag unterwegs → Ziel ist der Ort des Tages
    var inner = raw.match(/\(([^)]*(?:-+>|→|=>|>>)[^)]*)\)?/);
    if (inner) {
      var ip = inner[1].split(/\s*(?:-+>|→|=>|>>)\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (ip.length) return ip[ip.length - 1].replace(/^(bei|in|nach|to)\s+/i, "").replace(/[()]/g, "").trim().slice(0, 40);
    }
    var s = raw.replace(/\([^)]*\)?/g, " ").replace(/\s+/g, " ").trim();
    if (!s) return "";
    var parts = s.split(/\s*(?:-+>|→|=>|>>)\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
    var last = parts.length ? parts[parts.length - 1] : s;
    return last.replace(/^(bei|in|nach|to)\s+/i, "").slice(0, 40);
  }

  function findDailyHeader(rows) {
    var best = null;
    for (var i = 0; i < Math.min(rows.length, 40); i++) {
      var r = rows[i] || [], cats = [], date = -1, note = -1, place = -1, country = -1;
      r.forEach(function (v, c) {
        if (typeof v !== "string") return;
        var t = norm(v), dc = dayCat(v);
        if (dc) cats.push({ col: c, cat: dc.cat, sub: dc.sub, label: v.trim() });
        else if (date < 0 && /^(datum|date)$/.test(t)) date = c;
        else if (note < 0 && /^(anmerkung|anmerkungen|notiz|notizen|bemerkung|bemerkungen|kommentar|notes?|comments?)$/.test(t)) note = c;
        else if (place < 0 && /^(ort|orte|route|wo|place|location|strecke)$/.test(t)) place = c;
        else if (country < 0 && /^(land|country|länder)$/.test(t)) country = c;
      });
      // Kategorien nur aus dem zusammenhängenden Block (nicht aus Listen weiter rechts)
      if (cats.length >= 3) {
        cats.sort(function (a, b) { return a.col - b.col; });
        var block = [cats[0]];
        for (var k = 1; k < cats.length; k++) if (cats[k].col - block[block.length - 1].col <= 2) block.push(cats[k]); else break;
        if (block.length >= 3 && (!best || block.length > best.cats.length)) {
          if (date < 0) date = block[0].col - 1;
          best = { index: i, cats: block, date: date, note: note, place: place, country: country };
        }
      }
    }
    return best;
  }

  // Tages-Anmerkung auf die passenden Spalten verteilen: "parken, sushi" → Parken an Sonstige/Transport, Sushi an Essen.
  // Was sich nicht zuordnen lässt, kommt an die größte Ausgabe des Tages.
  var NOTE_WORDS = {
    essen: /(pizza|sushi|burger|nurger|subway|aubway|mcdonald|mcd\b|maccas|kfc|kebab|döner|doner|nudel|noodle|ramen|pho\b|fish|chips|bakery|bäcker|pie\b|pies\b|takeaway|take away|domino|wendy|carl'?s|thai|indisch|indian|chinese|curry|frühst|mittag|abend|essen|eis\b|ice ?cream|kaffee|coffee|cafe|café|bier|beer|wein|wine|countdown|woolworths|new world|pak|four square|supermarkt|lebensmittel|snack|getränk|drinks?)/i,
    freizeit: /(rugby|footy|match|spiel|konzert|concert|kino|cinema|museum|tour|eintritt|ticket|hot ?pools?|therme|bungy|skydive|kayak|surf|tauchen|dive|zoo|aquarium|hobbiton|gondola|luge|party|club\b)/i,
    transport: /(tank|sprit|benzin|diesel|fuel|petrol|fähre|faehre|ferry|bus\b|zug|train|flug|flight|uber|taxi|maut|toll|rego|wof|werkstatt|reparatur|repair|reifen|tyre|öl\b|oil\b)/i,
    parken: /(park(en|ing|haus|gebühr)?\b|parkplatz)/i,
    unterkunft: /(hostel|hotel|motel|camping|campground|camp\b|campsite|stellplatz|freedom camp|holiday park|airbnb|unterkunft|übernacht|zeltplatz)/i,
    einkauf: /(warehouse|kmart|bunnings|mitre|kathmandu|kleidung|schuhe|shoes|jacke|sim\b|2degrees|apotheke|chemist|pharmacy|souvenir|geschenk|einkauf|shopping)/i,
    sonstiges: /(wäsche|waesche|laundry|waschen|gebühr|fee\b|versicherung|insurance|trinkgeld|tip\b|friseur|haircut)/i
  };
  function noteTarget(part, rows) {
    function find(fn) { var r = rows.filter(fn); return r.length ? r[0] : null; }
    if (/camp/i.test(part) && GEAR.test(norm(part))) return find(function (e) { return e.category === "einkauf"; });
    if (NOTE_WORDS.parken.test(part)) {
      // Parken: lieber eine Transport-Ausgabe ohne Sprit, sonst Sonstige, sonst egal welche Transport-Ausgabe
      return find(function (e) { return e.category === "transport" && e.sub !== "Sprit"; }) || find(function (e) { return e.category === "sonstiges"; }) || find(function (e) { return e.category === "transport"; });
    }
    var order = ["essen", "freizeit", "unterkunft", "einkauf", "transport", "sonstiges"];
    for (var i = 0; i < order.length; i++) {
      if (!NOTE_WORDS[order[i]].test(part)) continue;
      var c = order[i];
      if (c === "transport" && /(tank|sprit|benzin|diesel|fuel|petrol)/i.test(part)) return find(function (e) { return e.sub === "Sprit"; }) || find(function (e) { return e.category === c; });
      if (c === "transport") return find(function (e) { return e.category === c && e.sub !== "Sprit"; }) || find(function (e) { return e.category === c; });
      return find(function (e) { return e.category === c; });
    }
    var g = guessCategory(part);
    return g ? find(function (e) { return e.category === g; }) : null;
  }
  function distributeNote(rows, note) {
    function addTo(e, txt) { e.note = e.note ? e.note + (e.note === "Rückerstattung" ? ": " : ", ") + txt : txt; }
    if (rows.length === 1) { addTo(rows[0], note); return; }
    var parts = note.split(/\s*(?:,|;|\+|&|\/|\bund\b|\band\b)\s*/i).map(function (x) { return x.trim(); }).filter(Boolean);
    var rest = [];
    parts.forEach(function (p) { var t = noteTarget(p, rows); if (t) addTo(t, p); else rest.push(p); });
    // Nichts zuzuordnen → ganze Anmerkung an die größte Ausgabe (wie bisher)
    if (rest.length === parts.length) { addTo(rows[0], note); return; }
    if (rest.length) addTo(rows[0], rest.join(", "));
  }

  function parseDaily(sh, h, year) {
    var rows = sh.rows, out = [], cur = null, dayCountry = {};
    for (var i = h.index + 1; i < rows.length; i++) {
      var r = rows[i] || [];
      var date = parseDate(r[h.date], year);
      if (!date) continue;
      // Land für JEDEN Tag merken — auch Tage ohne Ausgaben (z. B. Ankunft in Auckland)
      if (h.country >= 0 && cleanCountry(r[h.country])) dayCountry[date] = cleanCountry(r[h.country]);
      var dayRows = [];
      h.cats.forEach(function (c) {
        var v = r[c.col];
        var amt = typeof v === "number" ? v : parseAmount(v);
        if (!amt || !isFinite(amt)) return;
        if (!cur) cur = curFromFmt(sh.fmt(i, c.col));
        // negative Beträge = Geld zurück (z. B. Kaution) → als Rückerstattung übernehmen
        dayRows.push({ date: date, amount: Math.round(amt * 100) / 100, category: c.cat, sub: c.sub, note: amt < 0 ? "Rückerstattung" : "", place: "" });
      });
      if (!dayRows.length) continue;
      var place = h.place >= 0 ? cleanPlace(r[h.place]) : "";
      var country = h.country >= 0 ? cleanCountry(r[h.country]) : "";
      var note = h.note >= 0 ? String(r[h.note] == null ? "" : r[h.note]).trim() : "";
      dayRows.sort(function (a, b) { return b.amount - a.amount; });
      if (note) distributeNote(dayRows, note.slice(0, 120));
      for (var di = 1; di < dayRows.length; di++) {
        if (dayRows[di].amount > 0 && dayRows[di].amount === dayRows[di - 1].amount && dayRows[di].category !== dayRows[di - 1].category) {
          dayRows[di].dupOf = dayRows[di - 1].category + (dayRows[di - 1].sub ? "/" + dayRows[di - 1].sub : "");
        }
      }
      dayRows.forEach(function (e) { e.place = place; e.country = country; out.push(e); });
    }
    return { rows: out, currency: cur, dayCountry: dayCountry };
  }

  var ITEM_HEAD = /^(was|besondere anschaffungen|anschaffungen|artikel|items?|gekauft|beschreibung|description)$/;
  var FLIGHT_HEAD = /^(flüge|fluege|flights?)$/;
  function cellStr(rows, i, c) { var v = (rows[i] || [])[c]; return typeof v === "string" ? v.trim() : ""; }

  function findListBlocks(sh, daily, year) {
    var rows = sh.rows, blocks = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || [];
      for (var c = 0; c < r.length; c++) {
        var v = r[c];
        if (typeof v !== "string") continue;
        var t = norm(v);
        if (daily && i === daily.index && c >= daily.cats[0].col && c <= daily.cats[daily.cats.length - 1].col + 3) continue;
        var flight = FLIGHT_HEAD.test(t), item = ITEM_HEAD.test(t);
        if (!flight && !item) continue;
        var dateCol, textCol, amtCol;
        if (flight) {
          dateCol = c; textCol = c + 1; amtCol = c + 2;
          for (var k = c + 1; k <= c + 3; k++) if (/^(preis|price|betrag|kosten|amount)$/.test(norm(r[k]))) amtCol = k;
        } else {
          textCol = c; dateCol = c - 1;
          // Betragsspalte: rechts daneben die mit den meisten Zahlen (umgerechneter Betrag statt "1690THB")
          var bestN = 0; amtCol = c + 1;
          for (var k2 = c + 1; k2 <= c + 3; k2++) {
            var n = 0;
            for (var j = i + 1; j < Math.min(rows.length, i + 25); j++) if (typeof (rows[j] || [])[k2] === "number") n++;
            if (n > bestN || (n === bestN && n > 0)) { bestN = n; amtCol = k2; }
          }
          if (!bestN) continue;
        }
        // Titel: Beschriftung darüber ("Henning", "Extra Ausgaben") oder der Kopf selbst
        var l1 = cellStr(rows, i - 1, textCol) || cellStr(rows, i - 1, c), l2 = cellStr(rows, i - 2, textCol) || cellStr(rows, i - 2, c);
        var title = flight ? "Flüge" : ([l2.replace(/\s+/g, " "), l1.replace(/\s+/g, " ")].filter(function (x) { return x && !/^(gesamt|summe)$/i.test(x); }).join(" – ") || String(v).trim());
        var out = [], empty = 0, lastDate = null;
        for (var j2 = i + 1; j2 < rows.length && empty < 4; j2++) {
          var rr = rows[j2] || [];
          var text = String(rr[textCol] == null ? "" : rr[textCol]).trim();
          var av = rr[amtCol], amt = typeof av === "number" ? av : parseAmount(av);
          var d = dateCol >= 0 ? parseDate(rr[dateCol], year) : null;
          if (!text && !(amt > 0) && !d) { empty++; continue; }
          empty = 0;
          if (d) lastDate = d;
          if (amt < 0 && text && /steuer|rückzahl|ruckzahl|refund|\bird\b|tax back/i.test(text) && (d || lastDate)) {
            var taxy = /steuer|\btax\b|\bird\b/i.test(text);
            (sh.refunds = sh.refunds || []).push({ date: d || lastDate, from: "", to: "", employer: taxy ? "IRD" : "", amount: Math.round(-amt * 100) / 100, kind: taxy ? "refund" : "other", note: text.slice(0, 80) });
            continue;
          }
          if (!(amt > 0) || !text || ITEM_HEAD.test(norm(text))) continue;
          var cat = flight ? "transport" : (guessCategory(text) || "einkauf");
          out.push({ date: d || lastDate, amount: Math.round(amt * 100) / 100, category: cat, sub: flight ? "Flug" : "", note: text.slice(0, 80), place: "", country: "" });
        }
        out = out.filter(function (e) { return e.date; });
        fixYears(out);
        if (out.length) blocks.push({ title: title, rows: out, currency: curFromFmt(sh.fmt(i + 1, amtCol)) });
      }
    }
    return blocks;
  }

  /* Einnahmen-Block: Kopf „Einnahmen“ (+ „Wo“/„Arbeitgeber“, „Zeitraum“) → Lohnzahlungen
     z. B. 218,07 | DCF | 17.1-18.1   ·   49,85 | Pieters | 11.06.2026   ·   15,33 | Pieters | bin bonus */
  var PAY_HEAD = /^(einnahmen|einahmen|lohn|gehalt|income|wages?|verdienst)$/;
  var PAY_WHO = /^(wo|arbeitgeber|firma|job|employer|bei|von)$/;
  var PAY_WHEN = /^(zeitraum|wann|woche|periode|period|datum|date)$/;
  function pickYear(d, m, year, range) {
    if (!range) return iso(year, m, d);
    var best = null;
    [year - 1, year, year + 1].forEach(function (y) {
      var c = iso(y, m, d);
      if (c >= range[0] && c <= range[1] && (!best || Math.abs(+y - year) < Math.abs(+best.slice(0, 4) - year))) best = c;
    });
    return best || iso(year, m, d);
  }
  function addDays(isoS, n) { var p = isoS.split("-"); var dt = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)); return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()); }
  function parsePeriod(v, year, range) {
    if (v instanceof Date || typeof v === "number") { var d0 = parseDate(v, year); return d0 ? { from: d0, to: d0 } : null; }
    var s = String(v == null ? "" : v).trim();
    var full = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
    if (full) { var dd = parseDate(s, year); return dd ? { from: dd, to: dd } : null; }
    var ds = s.match(/\d{1,2}\.\d{1,2}/g);
    if (!ds) return null;
    var parts = ds.map(function (x) { var q = x.split("."); return pickYear(+q[0], +q[1], year, range); });
    var from = parts[0], to = parts[parts.length - 1];
    if (to < from) { var q2 = ds[ds.length - 1].split("."); to = iso(+from.slice(0, 4) + 1, +q2[1], +q2[0]); }
    return { from: from, to: to };
  }
  function findPayBlocks(sh, year, range) {
    var rows = sh.rows, out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || [];
      for (var c = 0; c < r.length; c++) {
        if (typeof r[c] !== "string" || !PAY_HEAD.test(norm(r[c]))) continue;
        var who = -1, when = -1;
        for (var k = c + 1; k <= c + 3; k++) { var t = norm(r[k]); if (who < 0 && PAY_WHO.test(t)) who = k; else if (when < 0 && PAY_WHEN.test(t)) when = k; }
        if (who < 0 && when < 0) continue;
        var empty = 0, last = null;
        for (var j = i + 1; j < rows.length && empty < 3; j++) {
          var rr = rows[j] || [], amt = typeof rr[c] === "number" ? rr[c] : parseAmount(rr[c]);
          if (!(amt > 0)) { empty++; continue; }
          empty = 0;
          var emp = who >= 0 ? String(rr[who] == null ? "" : rr[who]).trim() : "";
          var raw = when >= 0 ? rr[when] : null, per = raw != null && raw !== "" ? parsePeriod(raw, year, range) : null;
          var note = !per && typeof raw === "string" ? raw.trim() : "";
          if (!per && last) per = { from: last.to, to: last.to };
          if (!per) continue;
          var row = { date: per.to, from: per.from, to: per.to, employer: emp.slice(0, 40), amount: Math.round(amt * 100) / 100, kind: "wage", note: note.slice(0, 80) };
          out.push(row); last = per;
        }
      }
    }
    return out;
  }

  /* ---------------- Kontoauszug (ASB & andere Banken, CSV) ----------------
     ASB: Date,Unique Id,Tran Type,Cheque Number,Payee,Memo,Amount  (2026/11/02 · -45.20)
     andere: Datum | Beschreibung | Belastung/Gutschrift … */
  var BANK_DATE = /^(date|datum|transaction date|processed date|posted date|buchungstag|valuta|tran date|transaction\s*date)$/;
  var BANK_AMT = /^(amount|betrag|amount \(nzd\)|value|umsatz)$/;
  var BANK_DEBIT = /^(debit|withdrawals?|belastung|soll|money out|paid out)$/;
  var BANK_CREDIT = /^(credit|deposits?|gutschrift|haben|money in|paid in)$/;
  var BANK_TEXT = /^(payee|memo|memo\/description|op name|description|particulars|details|reference|code|other party|transaction details|beschreibung|verwendungszweck|empfänger|auftraggeber|tran type|type|narrative|name)$/;
  function bankDate(v) {
    if (v instanceof Date || typeof v === "number") return parseDate(v, new Date().getFullYear());
    var t = String(v == null ? "" : v).trim(), m;
    if ((m = t.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
    if ((m = t.match(/^(\d{4})(\d{2})(\d{2})$/))) return iso(+m[1], +m[2], +m[3]);
    if ((m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) { var y = +m[3]; if (y < 100) y += 2000; return iso(y, +m[2], +m[1]); }
    var mo = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    if ((m = t.match(/^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s-](\d{2,4})/i)) && mo[m[2].toLowerCase()]) { var y2 = +m[3]; if (y2 < 100) y2 += 2000; return iso(y2, mo[m[2].toLowerCase()], +m[1]); }
    return null;
  }
  function bankAmt(v) {
    if (typeof v === "number") return v;
    var t = String(v == null ? "" : v).trim().replace(/[$€£\s]|NZD|EUR/gi, "");
    if (!t) return NaN;
    var neg = /^\(.*\)$/.test(t) || /-$/.test(t) || /^-/.test(t) || /\bdr$/i.test(t);
    t = t.replace(/[()\-+]|dr$|cr$/gi, "");
    if (/,\d{2}$/.test(t) && !/\.\d{2}$/.test(t)) t = t.replace(/\./g, "").replace(",", "."); else t = t.replace(/,/g, "");
    var n = parseFloat(t);
    return isNaN(n) ? NaN : (neg ? -n : n);
  }
  function analyzeBank(rows) {
    rows = rows || [];
    var meta = rows.slice(0, 12).map(function (r) { return (r || []).join(" "); }).join(" ");
    var asb = /bank\s*12\b|\basb\b/i.test(meta);
    for (var i = 0; i < Math.min(rows.length, 30); i++) {
      var r = rows[i] || [], map = { text: [] };
      r.forEach(function (v, c) {
        var t = norm(v);
        if (map.date == null && BANK_DATE.test(t)) map.date = c;
        else if (map.amount == null && BANK_AMT.test(t)) map.amount = c;
        else if (map.debit == null && BANK_DEBIT.test(t)) map.debit = c;
        else if (map.credit == null && BANK_CREDIT.test(t)) map.credit = c;
        else if (BANK_TEXT.test(t)) { map.text.push(c); if (/^payee|other party|empfänger|auftraggeber|name$/.test(t)) map.payee = c; if (/^memo|^op name|particulars|reference|verwendungszweck|details|description|transaction details|narrative|beschreibung$/.test(t) && map.memo == null) map.memo = c; if (/^tran type|type$/.test(t)) map.type = c; }
      });
      if (map.date == null || (map.amount == null && map.debit == null) || !map.text.length) continue;
      // Nur echte Kontoauszüge (sonst bleibt es eine normale Ausgabenliste): Bank-Spalten oder Soll/Haben
      var headTxt = r.map(norm).join("|");
      var bankish = asb || map.debit != null || /payee|memo|particulars|tran type|unique id|balance|saldo|op name|other party|verwendungszweck|auftraggeber|empfänger|transaction/.test(headTxt);
      if (!bankish) continue;
      var out = [];
      rows.slice(i + 1).forEach(function (rr) {
        if (!rr) return;
        var d = bankDate(rr[map.date]);
        var a = map.amount != null ? bankAmt(rr[map.amount]) : (function () { var de = bankAmt(rr[map.debit]), cr = map.credit != null ? bankAmt(rr[map.credit]) : NaN; return !isNaN(de) && de !== 0 ? -Math.abs(de) : (!isNaN(cr) ? Math.abs(cr) : NaN); })();
        if (!d || isNaN(a) || a === 0) return;
        function cell(c) { return c == null ? "" : String(rr[c] == null ? "" : rr[c]).trim().replace(/[\s;,]+$/, ""); }
        var payee = cell(map.payee), memo = cell(map.memo), type = cell(map.type);
        if (!payee && !memo) { payee = map.text.map(cell).filter(Boolean).join(" · "); }
        // Kartennummern & Kürzel aus dem Memo
        memo = memo.replace(/\b\d{4}-?\*{4}-?\*{4}-?\d{4}\b/g, "").replace(/\b(df|c|card \d+)\b\s*$/i, "").replace(/\s+/g, " ").trim();
        out.push({ date: d, amount: Math.round(Math.abs(a) * 100) / 100, dir: a < 0 ? "out" : "in", payee: payee.slice(0, 60), memo: memo.slice(0, 80), type: type.slice(0, 20) });
      });
      if (out.length < 1) continue;
      var ds = out.map(function (x) { return x.date; }).sort();
      return { ok: true, kind: "bank", bank: asb ? "ASB" : "", rows: out, currency: asb ? "NZD" : (currencyIn(meta) || ""), from: ds[0], to: ds[ds.length - 1] };
    }
    return null;
  }

  // Jahresdreher korrigieren: "31.12.2026" zwischen 24.12.2025 und 04.01.2026 → 2025
  function fixYears(list) {
    var today = window.tcISO(new Date());
    for (var i = 0; i < list.length; i++) {
      var d = list[i].date, prev = i > 0 ? list[i - 1].date : null, next = null;
      for (var j = i + 1; j < list.length; j++) if (list[j].date !== d) { next = list[j].date; break; }
      var outOfOrder = (next && d > next) || d > today;
      if (!outOfOrder) continue;
      var cand = (parseInt(d.slice(0, 4), 10) - 1) + d.slice(4);
      if ((!prev || cand >= prev) && (!next || cand <= next)) list[i].date = cand;
    }
  }

  function analyzeWorkbook(sheets, opts) {
    var year = opts.year || new Date().getFullYear();
    var blocks = [], anyDaily = false, byDate = {}, payBlocks = [];
    sheets.forEach(function (sh) {
      if (!sh.fmt) sh.fmt = function () { return ""; };
      var h = findDailyHeader(sh.rows);
      if (!h) return;
      anyDaily = true;
      var d = parseDaily(sh, h, year);
      Object.keys(d.dayCountry).forEach(function (k) { byDate[k] = d.dayCountry[k]; });
      if (d.rows.length) blocks.push({ id: sh.name + ":daily", kind: "daily", sheet: sh.name, title: sh.name + " · Tagesausgaben", rows: d.rows, currency: d.currency, hasCountry: h.country >= 0 });
      findListBlocks(sh, h, year).forEach(function (b, n) {
        blocks.push({ id: sh.name + ":list" + n, kind: "list", sheet: sh.name, title: sh.name + " · " + b.title, rows: b.rows, currency: b.currency });
      });
      var dts = d.rows.map(function (e) { return e.date; }).sort();
      var rng = dts.length ? [addDays(dts[0], -45), addDays(dts[dts.length - 1], 75)] : null;
      var pays = findPayBlocks(sh, year, rng), seenR = {};
      (sh.refunds || []).forEach(function (x) { var k = x.date + "|" + x.amount; if (!seenR[k]) { seenR[k] = 1; pays.push(x); } });
      if (pays.length) payBlocks.push({ id: sh.name + ":pay", sheet: sh.name, title: sh.name + " · " + "Einnahmen", rows: pays, total: pays.reduce(function (t, x) { return t + x.amount; }, 0) });
    });
    if (!anyDaily || !blocks.length) return null;

    // Land für Zeilen ohne Land-Spalte: nach Datum aus den Tageszeilen übernehmen
    blocks.forEach(function (b) { b.rows.forEach(function (e) { if (e.country && !byDate[e.date]) byDate[e.date] = e.country; }); });
    var dates = Object.keys(byDate).sort();
    function countryAt(d) {
      if (!dates.length) return "";
      if (byDate[d]) return byDate[d];
      var prev = "";
      for (var i = 0; i < dates.length; i++) { if (dates[i] <= d) prev = byDate[dates[i]]; else break; }
      return prev || byDate[dates[0]];
    }
    var countries = [];
    blocks.forEach(function (b) {
      b.rows.forEach(function (e) { if (!e.country) e.country = countryAt(e.date); });
      b.total = b.rows.reduce(function (s, e) { return s + e.amount; }, 0);
      var ds = b.rows.map(function (e) { return e.date; }).sort();
      b.from = ds[0]; b.to = ds[ds.length - 1];
    });
    blocks.forEach(function (b) { b.rows.forEach(function (e) { if (e.country && countries.indexOf(e.country) === -1) countries.push(e.country); }); });
    // Länder in Reihenfolge des ersten Auftretens
    countries.sort(function (a, b) {
      function first(c) { var m = "9999"; blocks.forEach(function (bl) { bl.rows.forEach(function (e) { if (e.country === c && e.date < m) m = e.date; }); }); return m; }
      return first(a) < first(b) ? -1 : 1;
    });
    var curCount = {};
    blocks.forEach(function (b) { if (b.currency) curCount[b.currency] = (curCount[b.currency] || 0) + b.rows.length; });
    var currency = Object.keys(curCount).sort(function (a, b) { return curCount[b] - curCount[a]; })[0] || opts.baseCurrency || "EUR";
    return { ok: true, kind: "workbook", blocks: blocks, countries: countries, currency: currency, pay: payBlocks };
  }

  // Bestes Blatt einer Datei auswerten
  function parseFile(file, opts) {
    return fileToSheets(file).then(function (sheets) {
      var wbRes = analyzeWorkbook(sheets, opts || {});
      if (wbRes) return wbRes;
      for (var b = 0; b < sheets.length; b++) { var bk = analyzeBank(sheets[b].rows); if (bk) { bk.sheet = sheets[b].name; return bk; } }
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

      // Blatt 0: Tagestabelle wie in seiner eigenen Excel — eine Zeile pro Tag, Spalten je Kategorie (in Basiswährung)
      var en = window.TripCashI18n && window.TripCashI18n.lang() === "en";
      var COLS = en ? ["Other", "Fuel", "Transport", "Stay", "Activities", "Food", "Shopping"] : ["Sonstige", "Tank", "Transport", "Unterkunft", "Aktivitäten", "Essen", "Einkauf"];
      function colOf(e) {
        if (e.category === "transport") return e.sub === "Sprit" ? 1 : 2;
        return { sonstiges: 0, unterkunft: 3, freizeit: 4, essen: 5, einkauf: 6 }[e.category] == null ? 0 : { sonstiges: 0, unterkunft: 3, freizeit: 4, essen: 5, einkauf: 6 }[e.category];
      }
      var daily = exps.filter(function (e) { return !e.prepaid; });
      var byDay = {};
      daily.forEach(function (e) {
        var d = byDay[e.date] || (byDay[e.date] = { v: [0, 0, 0, 0, 0, 0, 0], notes: [], places: {} });
        d.v[colOf(e)] += R.convertExpense(e);
        if (e.note && d.notes.indexOf(e.note) === -1) d.notes.push(e.note);
        if (e.place) d.places[e.place] = (d.places[e.place] || 0) + 1;
      });
      var dKeys = Object.keys(byDay).sort();
      if (dKeys.length) {
        var WDN = en ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] : ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
        var limit = s.trip.dailyBudget > 0 ? s.trip.dailyBudget : 0;
        var tHead = [en ? "Weekday" : "Wochentag", en ? "Day" : "Tag", en ? "Date" : "Datum", en ? "Place" : "Ort"].concat(COLS, [en ? "Total" : "Gesamt", en ? "Notes" : "Anmerkungen"]);
        if (limit) tHead.push((en ? "Balance (" : "Bilanz (") + limit + ")");
        var tAoa = [tHead.map(str)];
        var start = s.trip.startDate && s.trip.startDate < dKeys[0] ? s.trip.startDate : dKeys[0];
        var end = dKeys[dKeys.length - 1];
        var dt = new Date(start + "T12:00:00"), n = 0;
        var LET = "EFGHIJK";
        while (n < 1200) {
          var iso = window.tcISO(dt);
          if (iso > end) break;
          n++;
          var row = tAoa.length + 1, dd = byDay[iso];
          var place = "";
          if (dd) { var best = 0; Object.keys(dd.places).forEach(function (pl) { if (dd.places[pl] > best) { best = dd.places[pl]; place = pl; } }); }
          var line = [str(WDN[dt.getDay()]), { t: "n", v: n }, dateCell(iso), str(place)];
          for (var c = 0; c < 7; c++) line.push(dd && dd.v[c] ? num(Math.round(dd.v[c] * 100) / 100) : null);
          var tot = dd ? dd.v.reduce(function (a, x) { return a + x; }, 0) : 0;
          line.push({ t: "n", f: "SUM(E" + row + ":K" + row + ")", v: Math.round(tot * 100) / 100, z: "#,##0.00" });
          line.push(str(dd ? dd.notes.join("; ") : ""));
          if (limit) line.push({ t: "n", f: limit + "-L" + row, v: Math.round((limit - tot) * 100) / 100, z: "#,##0.00" });
          tAoa.push(line);
          dt.setDate(dt.getDate() + 1);
        }
        var lastRow = tAoa.length;
        tAoa.push([]);
        var sumLine = [str(en ? "Total" : "Summe"), null, null, null];
        for (var c2 = 0; c2 < 8; c2++) {
          var L2 = c2 < 7 ? LET[c2] : "L";
          var val = 0; dKeys.forEach(function (k) { val += c2 < 7 ? byDay[k].v[c2] : byDay[k].v.reduce(function (a, x) { return a + x; }, 0); });
          sumLine.push({ t: "n", f: "SUM(" + L2 + "2:" + L2 + lastRow + ")", v: Math.round(val * 100) / 100, z: "#,##0.00" });
        }
        tAoa.push(sumLine);
        tAoa.push([str(en ? "Average per day" : "Ø pro Tag"), null, null, null, null, null, null, null, null, null, null,
          { t: "n", f: "L" + (lastRow + 2) + "/" + (lastRow - 1), v: Math.round(daily.reduce(function (a, e) { return a + R.convertExpense(e); }, 0) / Math.max(1, lastRow - 1) * 100) / 100, z: "#,##0.00" }]);
        var wsDay = sheetFrom(X, tAoa, [12, 6, 12, 22, 10, 10, 10, 11, 11, 10, 10, 11, 36, 11]);
        wsDay["!freeze"] = { xSplit: 0, ySplit: 1 };
        X.utils.book_append_sheet(wb, wsDay, en ? "Daily" : "Tagestabelle");
        // Vorab-Käufe (z. B. Auto, Versicherung) wie "Besondere Anschaffungen"
        var pre = exps.filter(function (e) { return e.prepaid; });
        if (pre.length) {
          var pAoa = [[str(en ? "Date" : "Datum"), str(en ? "What" : "Was"), str(en ? "Category" : "Kategorie"), str(en ? "Amount in " + base : "Betrag in " + base)]];
          pre.forEach(function (e) { pAoa.push([dateCell(e.date), str(e.note || e.sub || ""), str(tr(R.catFor(e.category).label)), num(R.convertExpense(e))]); });
          pAoa.push([]);
          pAoa.push([str(en ? "Total" : "Summe"), null, null, { t: "n", f: "SUM(D2:D" + (pre.length + 1) + ")", v: pre.reduce(function (a, e) { return a + R.convertExpense(e); }, 0), z: "#,##0.00" }]);
          X.utils.book_append_sheet(wb, sheetFrom(X, pAoa, [12, 34, 14, 14]), en ? "Special purchases" : "Besondere Anschaffungen");
        }
        // Tagestabelle als erstes Blatt
        wb.SheetNames.unshift(wb.SheetNames.splice(wb.SheetNames.indexOf(en ? "Daily" : "Tagestabelle"), 1)[0]);
        if (pre.length) wb.SheetNames.splice(1, 0, wb.SheetNames.splice(wb.SheetNames.indexOf(en ? "Special purchases" : "Besondere Anschaffungen"), 1)[0]);
      }

      // Einnahmen wie in seiner Tabelle: Einnahmen | Wo | Zeitraum (+ Brutto, Steuer, Stunden)
      var pays = R.payList ? R.payList() : [];
      if (pays.length) {
        var en3 = window.TripCashI18n && window.TripCashI18n.lang() === "en";
        function dd(x) { return x ? x.slice(8, 10).replace(/^0/, "") + "." + x.slice(5, 7).replace(/^0/, "") : ""; }
        var KIND = { wage: en3 ? "Pay" : "Lohn", refund: en3 ? "Tax refund" : "Steuer zurück", other: en3 ? "Paid back" : "Zurückbekommen" };
        var eAoa = [[str(en3 ? "Income" : "Einnahmen"), str(en3 ? "Where" : "Wo"), str(en3 ? "Period" : "Zeitraum"), str(en3 ? "Type" : "Art"), str(en3 ? "Gross" : "Brutto"), str(en3 ? "Tax" : "Steuer"), str(en3 ? "Hours" : "Stunden"), str(en3 ? "Note" : "Notiz"), str(en3 ? "Currency" : "Währung")]];
        pays.forEach(function (p) {
          eAoa.push([num(p.amount), str(p.employer || ""), str(p.from && p.to ? (p.from === p.to ? dd(p.from) + "." + p.from.slice(0, 4) : dd(p.from) + "-" + dd(p.to)) : dd(p.date) + "." + p.date.slice(0, 4)), str(KIND[p.kind] || ""),
            p.gross > 0 ? num(p.gross) : null, p.tax > 0 ? num(p.tax) : null, p.hours > 0 ? { t: "n", v: p.hours } : null, str(p.note || ""), str(p.currency || "")]);
        });
        eAoa.push([]);
        eAoa.push([{ t: "n", f: "SUM(A2:A" + (pays.length + 1) + ")", v: pays.reduce(function (t, p) { return t + p.amount; }, 0), z: "#,##0.00" }, str(en3 ? "Total" : "Summe")]);
        X.utils.book_append_sheet(wb, sheetFrom(X, eAoa, [12, 18, 14, 14, 10, 10, 9, 28, 9]), en3 ? "Income" : "Einnahmen");
      }

      // Kilometerstand (Extra): Datum, Stand, gefahren seit letztem Stand
      var odo = R.odoList ? R.odoList() : [];
      if (odo.length) {
        var en2 = window.TripCashI18n && window.TripCashI18n.lang() === "en";
        var kAoa = [[str(en2 ? "Date" : "Datum"), str(en2 ? "Odometer (km)" : "Kilometerstand"), str(en2 ? "Driven (km)" : "Gefahren (km)"), str(en2 ? "Note" : "Notiz")]];
        odo.forEach(function (o, i) {
          var r = kAoa.length + 1;
          kAoa.push([dateCell(o.date), { t: "n", v: o.km, z: "#,##0" }, i ? { t: "n", f: "B" + r + "-B" + (r - 1), v: o.km - odo[i - 1].km, z: "#,##0" } : null, str(o.note || "")]);
        });
        kAoa.push([]);
        kAoa.push([str(en2 ? "Total" : "Summe"), null, { t: "n", f: "B" + (odo.length + 1) + "-B2", v: odo[odo.length - 1].km - odo[0].km, z: "#,##0" }]);
        X.utils.book_append_sheet(wb, sheetFrom(X, kAoa, [12, 16, 14, 30]), en2 ? "Kilometres" : "Kilometer");
      }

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
    analyzeBank: analyzeBank,
    _test: { bankAmt: bankAmt, bankDate: bankDate, parseAmount: parseAmount, parseDate: parseDate, guessCategory: guessCategory, splitCsv: splitCsv }
  };
})();
