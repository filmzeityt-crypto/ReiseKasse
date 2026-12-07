/* TripCash — Kassenbon scannen (Texterkennung direkt auf dem Gerät),
   spezialisiert auf englische Bons aus Neuseeland.
   Nutzt Tesseract (vendor/ocr), komplett offline, sobald die Dateien einmal
   geladen und vom Service Worker gespeichert wurden (~7 MB, einmalig).

   Ablauf: Foto verkleinern & kontrastieren → Text erkennen → aus dem Text
   Summe, Datum, Geschäft, Währung und eine Kategorie ableiten. */

(function () {
  "use strict";

  var BASE = (function () {
    var u = window.location.href.split("#")[0].split("?")[0];
    return u.slice(0, u.lastIndexOf("/") + 1);
  })();
  var OCR = BASE + "vendor/ocr/";

  var libPromise = null, workerPromise = null;
  var progressCb = null;

  function loadLib() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (libPromise) return libPromise;
    libPromise = new Promise(function (resolve, reject) {
      var sc = document.createElement("script");
      sc.src = OCR + "tesseract.min.js";
      sc.onload = function () { window.Tesseract ? resolve(window.Tesseract) : reject(new Error("no tesseract")); };
      sc.onerror = function () { libPromise = null; reject(new Error("load failed")); };
      document.head.appendChild(sc);
    });
    return libPromise;
  }

  function getWorker() {
    if (workerPromise) return workerPromise;
    workerPromise = loadLib().then(function (T) {
      return T.createWorker("eng", 1, {
        workerPath: OCR + "worker.min.js",
        corePath: OCR,
        langPath: OCR.replace(/\/$/, ""),
        gzip: true,
        logger: function (m) {
          if (!progressCb || !m) return;
          if (m.status === "recognizing text") progressCb("read", m.progress || 0);
          else progressCb("load", m.progress || 0);
        }
      });
    }).catch(function (e) { workerPromise = null; throw e; });
    return workerPromise;
  }

  // Bild laden, auf max. 1800 px bringen, in Graustufen mit mehr Kontrast
  function prepareImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1800;
        var scale = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        var ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        try {
          var d = ctx.getImageData(0, 0, c.width, c.height);
          var px = d.data;
          for (var i = 0; i < px.length; i += 4) {
            var g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
            g = (g - 128) * 1.35 + 128; // Kontrast anheben
            g = g < 0 ? 0 : g > 255 ? 255 : g;
            px[i] = px[i + 1] = px[i + 2] = g;
          }
          ctx.putImageData(d, 0, 0);
        } catch (e) {}
        URL.revokeObjectURL(url);
        resolve(c);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode failed")); };
      img.src = url;
    });
  }

  // Fotos von Bons auf dem Schoß / im Auto: Bon (helles Papier) finden und ausschneiden,
  // Ausrichtung schätzen, Schrift groß genug machen und lokal schwarz-weiß machen.
  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode failed")); };
      img.src = url;
    });
  }
  function findPaper(img) {
    // kleine Analyse-Kopie: "Weiß" = alle drei Farbkanäle hell und ähnlich (Haut/Sitze fallen raus)
    var a = 220, sc = Math.min(1, a / Math.max(img.width, img.height));
    var w = Math.max(1, Math.round(img.width * sc)), h = Math.max(1, Math.round(img.height * sc));
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var x = c.getContext("2d"); x.drawImage(img, 0, 0, w, h);
    var px; try { px = x.getImageData(0, 0, w, h).data; } catch (e) { return null; }
    var mins = [];
    for (var i = 0; i < px.length; i += 4) mins.push(Math.min(px[i], px[i + 1], px[i + 2]));
    var sorted = mins.slice().sort(function (p, q) { return p - q; });
    var thr = Math.max(150, sorted[Math.floor(sorted.length * 0.6)]);
    var rows = new Array(h).fill(0), cols = new Array(w).fill(0), n = 0;
    for (var y = 0; y < h; y++) for (var xx = 0; xx < w; xx++) {
      var k = (y * w + xx) * 4, m = mins[y * w + xx], spread = Math.max(px[k], px[k + 1], px[k + 2]) - m;
      if (m >= thr && spread < 40) { rows[y]++; cols[xx]++; n++; }
    }
    if (n < w * h * 0.06) return null;
    function span(arr, len) {
      var mx = Math.max.apply(null, arr), lo = 0, hi = len - 1, cut = mx * 0.25;
      while (lo < len && arr[lo] < cut) lo++;
      while (hi > lo && arr[hi] < cut) hi--;
      return [lo, hi];
    }
    var r = span(rows, h), cc = span(cols, w);
    var mx = 0.03 * w, my = 0.03 * h;
    var box = { x: Math.max(0, (cc[0] - mx) / sc), y: Math.max(0, (r[0] - my) / sc), w: 0, h: 0 };
    box.w = Math.min(img.width, (cc[1] + mx) / sc) - box.x; box.h = Math.min(img.height, (r[1] + my) / sc) - box.y;
    if (box.w * box.h < img.width * img.height * 0.08) return null;
    return box;
  }
  // Unscharfe Maske: Ränder der Schrift kräftiger (hilft bei verwackelten/kleinen Bons)
  function sharpen(canvas) {
    var w = canvas.width, h = canvas.height, ctx = canvas.getContext("2d"), d;
    try { d = ctx.getImageData(0, 0, w, h); } catch (e) { return canvas; }
    var src = d.data, out = new Uint8ClampedArray(src.length);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var k = (y * w + x) * 4;
      if (y === 0 || x === 0 || y === h - 1 || x === w - 1) { out[k] = src[k]; out[k + 1] = src[k + 1]; out[k + 2] = src[k + 2]; out[k + 3] = 255; continue; }
      for (var c = 0; c < 3; c++) {
        var v = 5 * src[k + c] - src[k - 4 + c] - src[k + 4 + c] - src[k - w * 4 + c] - src[k + w * 4 + c];
        out[k + c] = v;
      }
      out[k + 3] = 255;
    }
    d.data.set(out); ctx.putImageData(d, 0, 0);
    return canvas;
  }
  function binarize(canvas) {
    // Bradley-Roth: Pixel dunkler als 85 % des lokalen Mittelwerts → schwarz
    var w = canvas.width, h = canvas.height, ctx = canvas.getContext("2d");
    var d; try { d = ctx.getImageData(0, 0, w, h); } catch (e) { return canvas; }
    var px = d.data, g = new Float32Array(w * h), ii = new Float64Array((w + 1) * (h + 1));
    for (var i = 0, j = 0; i < px.length; i += 4, j++) g[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    for (var y = 1; y <= h; y++) { var rs = 0; for (var x = 1; x <= w; x++) { rs += g[(y - 1) * w + x - 1]; ii[y * (w + 1) + x] = ii[(y - 1) * (w + 1) + x] + rs; } }
    var s2 = Math.max(8, Math.round(w / 24));
    for (var yy = 0; yy < h; yy++) {
      var y1 = Math.max(0, yy - s2), y2 = Math.min(h, yy + s2 + 1);
      for (var xx = 0; xx < w; xx++) {
        var x1 = Math.max(0, xx - s2), x2 = Math.min(w, xx + s2 + 1);
        var sum = ii[y2 * (w + 1) + x2] - ii[y1 * (w + 1) + x2] - ii[y2 * (w + 1) + x1] + ii[y1 * (w + 1) + x1];
        var cnt = (y2 - y1) * (x2 - x1), v = g[yy * w + xx] * cnt < sum * 0.85 ? 0 : 255, k = (yy * w + xx) * 4;
        px[k] = px[k + 1] = px[k + 2] = v;
      }
    }
    ctx.putImageData(d, 0, 0);
    return canvas;
  }
  // Laufen die Textzeilen waagerecht? Zeilen erzeugen starke Hell-Dunkel-Wechsel im Zeilenprofil,
  // quer dazu ist das Profil gleichmäßiger. Liefert true, wenn das Bild um 90° gedreht ist.
  function looksSideways(img, box) {
    var a = 360, sc = Math.min(1, a / Math.max(box.w, box.h));
    var w = Math.max(8, Math.round(box.w * sc)), h = Math.max(8, Math.round(box.h * sc));
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var x = c.getContext("2d"); x.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, w, h);
    var px; try { px = x.getImageData(0, 0, w, h).data; } catch (e) { return box.w > box.h * 1.15; }
    var g = new Float32Array(w * h), mean = 0;
    for (var i = 0, j = 0; i < px.length; i += 4, j++) { g[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; mean += g[j]; }
    mean /= w * h;
    var rows = new Float32Array(h), cols = new Float32Array(w);
    for (var y = 0; y < h; y++) for (var xx = 0; xx < w; xx++) if (g[y * w + xx] < mean * 0.78) { rows[y]++; cols[xx]++; }
    // Wie stark schwankt das Profil von Nachbar zu Nachbar (Zeilenlücken)?
    function jitter(arr, n, len) { var t = 0; for (var k = 1; k < n; k++) t += Math.abs(arr[k] - arr[k - 1]); return t / Math.max(1, n) / Math.max(1, len); }
    var jr = jitter(rows, h, w), jc = jitter(cols, w, h);
    return jc > jr * 1.25;
  }
  // Liefert die Bild-Varianten, die gelesen werden sollen: [{ canvas, rot }]
  function prepareReceipt(file) {
    return loadImage(file).then(function (img) {
      var box = findPaper(img) || { x: 0, y: 0, w: img.width, h: img.height };
      // Bon ist meist hochkant — liegt der helle Bereich quer, zuerst die Drehungen probieren
      var rots = box.w > box.h * 1.15 ? [90, 270, 0] : [0, 90, 270];
      return rots.map(function (rot) {
        var cache = null;
        return { rot: rot, get: function () { return cache || (cache = buildVariant(img, box, rot)); } };
      });
    });
  }
  function buildVariant(img, box, rot) {
    var tw = rot % 180 ? box.h : box.w, th = rot % 180 ? box.w : box.h;
    // Bonbreite auf ~1300 px bringen (Thermodrucker-Schrift wird sonst zu klein), max. ~7 MP
    var sc = Math.min(3, 1300 / tw);
    if (tw * th * sc * sc > 7e6) sc = Math.sqrt(7e6 / (tw * th));
    var c = document.createElement("canvas");
    c.width = Math.round(tw * sc); c.height = Math.round(th * sc);
    var x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180);
    var dw = box.w * sc, dh = box.h * sc;
    x.drawImage(img, box.x, box.y, box.w, box.h, -dw / 2, -dh / 2, dw, dh);
    // Graustufen-Kopie mit mehr Kontrast — für blassen Druck, den die Schwarz-Weiß-Umwandlung zerstört
    var g = document.createElement("canvas"); g.width = c.width; g.height = c.height;
    var gx = g.getContext("2d"); gx.drawImage(c, 0, 0);
    try {
      var gd = gx.getImageData(0, 0, g.width, g.height), gp = gd.data, lo = 255, hi = 0, k;
      for (k = 0; k < gp.length; k += 16) { var v0 = 0.299 * gp[k] + 0.587 * gp[k + 1] + 0.114 * gp[k + 2]; if (v0 < lo) lo = v0; if (v0 > hi) hi = v0; }
      var span = Math.max(40, hi - lo);
      for (k = 0; k < gp.length; k += 4) { var v = (0.299 * gp[k] + 0.587 * gp[k + 1] + 0.114 * gp[k + 2] - lo) / span * 255; v = v < 0 ? 0 : v > 255 ? 255 : v; gp[k] = gp[k + 1] = gp[k + 2] = v; }
      gx.putImageData(gd, 0, 0);
    } catch (e) {}
    // Kopfbereich (oberes Drittel) für Logos/Ladennamen
    var hd = document.createElement("canvas"); hd.width = g.width; hd.height = Math.round(g.height * 0.33);
    hd.getContext("2d").drawImage(g, 0, 0);
    // Schwarz-Weiß aus einer geschärften Kopie
    var cs = document.createElement("canvas"); cs.width = c.width; cs.height = c.height; cs.getContext("2d").drawImage(c, 0, 0);
    return { canvas: binarize(sc > 1.6 ? sharpen(cs) : cs), gray: g, head: hd, rot: rot };
  }

  /* ---------------- Text verstehen ---------------- */

  /* Spezialisiert auf englische Kassenbons, v. a. Neuseeland:
     "$" = NZD, GST (15 %) ist im Preis enthalten und steht als eigene Zeile da,
     Summe heißt "TOTAL", "Total NZD", "Balance due", "Amount due" …,
     bezahlt wird oft per "EFTPOS", Datum meist TT/MM/JJJJ oder "28 Nov 2026". */

  // Stärke der Summen-Wörter: höher = sicherer die Endsumme
  var TOTAL_RULES = [
    [/\b(balance\s*due|amount\s*due|total\s*due|amount\s*payable|total\s*payable|grand\s*total|total\s*(nzd|aud|usd|\$)|total\s*incl\.?\s*(gst|tax)|total\s*amount|total\s*sale|sale\s*total|invoice\s*total)\b/i, 5],
    [/^\W*total\b/i, 4],
    [/\btotal\b/i, 3],
    [/\b(to\s*pay|amount|purchase|zu\s*zahlen|summe|gesamt)\b/i, 2],
    [/\b(eftpos|visa|mastercard|master\s*card|debit|credit\s*card|paywave|contactless|amex|card\s*payment)\b/i, 1]
  ];
  // Zeilen, deren Betrag NIE die Endsumme ist
  var NEVER = /([il1|]nc[il1|]udes|[il1|]ncl\.?\s*g[s5]t|\bincl(udes|uding|\.)?\s+(g\.?\s?[s5]\.?\s?t|gst|g[o0]r|tax|vat)|gst\s+(of|amount|component|content)\b|sub\s*-?\s*total|subtotal|change\b|change\s*due|cash\s*(tendered|given|paid|received)|tendered|rounding|round(ed)?\s*off|you\s*saved|savings|saving\b|discount|club\s*(price|card)|onecard|clubcard|points|rewards|tip\b|gratuity|surcharge\s*%|qty|quantity|zwischensumme|rückgeld|mwst|gst\s*no|gst\s*#|gst\s*reg|ird|abn|acc(ount)?\s*no|auth|ref\b|terminal|merchant\s*id|tsn|stan\b|rrn)/i;
  // GST-Hinweiszeilen ("GST included", "Incl. GST 15%", "GST 15% $4.50") — außer es ist die Total-Zeile
  var GST_LINE = /\b(gst|tax|vat)\b/i;

  // Typische Lesefehler in Wörtern glätten: T0TAL → TOTAL, EFTP0S → EFTPOS, 1TEMS → lTEMS
  function fixWords(line) {
    return line.replace(/([A-Za-z])[0]|[0](?=[A-Za-z])/g, function (m) { return m.replace("0", "o"); })
      .replace(/([A-Za-z])[1|]|[1|](?=[A-Za-z]{2})/g, function (m) { return m.replace(/[1|]/, "l"); });
  }

  function totalScore(line) {
    for (var i = 0; i < TOTAL_RULES.length; i++) if (TOTAL_RULES[i][0].test(line)) return TOTAL_RULES[i][1];
    return 0;
  }

  // Beträge in einer Zeile: "$12.50" "12.50" "1,234.56" "-2.00" (Rabatt → ignoriert)
  function amountsIn(line, allowInt) {
    var out = [];
    line = String(line).replace(/\bN\s?[Z2]\s?[D0O]\s?(?=\d)/gi, "NZD ").replace(/\bNZ\$\s?/gi, "NZD ");
    var re = /(-?)\s?\$?\s?(\d{1,3}(?:[,' ]\d{3})+(?:\.\d{2})?|\d+[.,]\d{2}(?!\d)|\d+)/g;
    var m;
    while ((m = re.exec(line))) {
      if (m[1] === "-") continue;
      var raw = m[2];
      var hasDec = /[.,]\d{2}$/.test(raw);
      if (!hasDec && !allowInt) continue;
      if (raw.replace(/\D/g, "").length > 9) continue;
      var v;
      if (/^\d{1,3}([, ']\d{3})+(\.\d{2})?$/.test(raw)) v = parseFloat(raw.replace(/[, ']/g, ""));
      else v = parseFloat(raw.replace(",", "."));
      if (v > 0 && isFinite(v)) out.push(v);
    }
    return out;
  }

  var CUR_HINTS = [
    ["NZD", /\bnzd\b|\bnz\$|new\s*zealand|\bgst\b|\b(nz|aotearoa)\b|auckland|wellington|christchurch|queenstown|rotorua|dunedin|nelson|taupo|wanaka/i],
    ["AUD", /\baud\b|a\$|australia/i], ["USD", /\busd\b|us\$/i], ["EUR", /€|\beur\b|euro/i], ["GBP", /£|\bgbp\b/i],
    ["THB", /฿|\bthb\b|baht/i], ["JPY", /¥|\bjpy\b/i], ["SGD", /\bsgd\b|s\$/i], ["CAD", /\bcad\b|c\$/i], ["FJD", /\bfjd\b|fiji/i]
  ];
  var DOLLARS = ["NZD", "AUD", "USD", "SGD", "CAD", "FJD"];

  // hint: bevorzugte Dollar-Währung aus der Reise (z. B. NZD)
  // Gewichtet: Währungscodes/Ländernamen zählen viel, Symbole wenig — und nur direkt vor einer Zahl.
  // Die Texterkennung liest "$" gern als "§" oder macht aus Flecken ein "£": in Neuseeland (GST, 0800, NZ-Orte)
  // wechselt TripCash deshalb nur bei eindeutigem Code (GBP, EUR …) die Währung.
  var CODES = [["NZD", /\bnzd\b|\bnz\$|new\s*zealand|aotearoa/gi], ["AUD", /\baud\b|\ba\$|australia/gi], ["USD", /\busd\b|\bus\$/gi],
    ["EUR", /\beur\b|\beuro\b/gi], ["GBP", /\bgbp\b|united\s*kingdom|\bvat\s*(reg|no)/gi], ["THB", /\bthb\b|baht/gi], ["JPY", /\bjpy\b/gi],
    ["SGD", /\bsgd\b|\bs\$/gi], ["CAD", /\bcad\b|\bc\$/gi], ["FJD", /\bfjd\b|fiji/gi]];
  var SYMS = [["EUR", /€\s?\d|\d\s?€/g], ["GBP", /£\s?\d|\d\s?£/g], ["THB", /฿\s?\d|\d\s?฿/g], ["JPY", /¥\s?\d|\d\s?¥/g]];
  var NZ_SIGNS = /\bg\.?\s?[s5]\.?\s?t\b|gst\s*(reg|no|#)|\b0800\b|\b0508\b|\b\d{2,3}-\d{3}-\d{3}\b|\bnz\b|auckland|wellington|christchurch|queenstown|rotorua|dunedin|nelson|taupo|wanaka|greymouth|hamilton|tauranga|napier|whangarei|invercargill|te anau|kaikoura|picton|blenheim|hokitika|westport|timaru|oamaru|gisborne/gi;
  function detectCurrency(text, hint) {
    var score = {}, code = null, codeN = 0;
    CODES.forEach(function (c) { var n = (text.match(c[1]) || []).length; if (n) { score[c[0]] = (score[c[0]] || 0) + n * 3; if (n > codeN) { codeN = n; code = c[0]; } } });
    var nz = (text.match(NZ_SIGNS) || []).length;
    if (nz) score.NZD = (score.NZD || 0) + nz * 2;
    var dollar = (text.match(/[$§]\s?\d/g) || []).length;
    var dollarCur = hint && DOLLARS.indexOf(hint) !== -1 ? hint : "NZD";
    if (dollar) score[dollarCur] = (score[dollarCur] || 0) + dollar;
    SYMS.forEach(function (c) {
      var n = (text.match(c[1]) || []).length;
      if (!n) return;
      // In einem Dollar-Land ist ein einzelnes "£"/"€" fast immer ein Lesefehler
      if ((nz || dollar || hint === "NZD") && !code) return;
      score[c[0]] = (score[c[0]] || 0) + n;
    });
    var best = null, bestN = 0;
    Object.keys(score).forEach(function (k) { if (score[k] > bestN) { bestN = score[k]; best = k; } });
    if (best) return best;
    if (/\$/.test(text)) return dollarCur;
    return null;
  }

  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  // Lesefehler in Zahlen glätten: "3O/11/2O26" → "30/11/2026", "30 / 11 / 2026" → "30/11/2026"
  function fixDigits(text) {
    return String(text || "")
      .replace(/(\d)[oO](?=\d|\b)/g, "$10").replace(/\b[oO](?=\d)/g, "0")
      .replace(/(\d)[lI|](?=\d)/g, "$11").replace(/(\d)[lI|](?=[\/.\-])/g, "$11").replace(/([\/.\-])[lI|](?=\d)/g, "$11")
      .replace(/(\d)\s*([\/.\-])\s*(?=\d)/g, "$1$2");
  }

  // Lesefehler in Datumszahlen: "01/12/2b", "0l/l2/26", "O1.12.2S" → Ziffern
  var DIGLIKE = { o: "0", O: "0", D: "0", l: "1", I: "1", i: "1", "|": "1", Z: "2", z: "2", S: "5", s: "5", b: "6", G: "6", B: "8", g: "9", q: "9" };
  function fixDateTokens(t) {
    return t.replace(/\b([0-9oODlIi|]{1,2})([.\/\-])([0-9oODlIi|Zz]{1,2})\2([0-9oODlIi|ZzSsbGBgq]{2,4})\b/g, function (m, d, sep, mo, y) {
      function fx(x) { return x.replace(/[oODlIi|ZzSsbGBgq]/g, function (c) { return DIGLIKE[c] || c; }); }
      return fx(d) + sep + fx(mo) + sep + fx(y);
    });
  }
  function detectDate(text) {
    text = fixDigits(fixDateTokens(String(text || "")))
      .replace(/(\d[\s\-.\/]*)[0D](ct)\b/gi, "$1O$2")          // 15-0ct-26 → 15-Oct-26
      .replace(/(\d[\s\-.\/]*)([A-Za-z]{3})[\s\-.\/]*[O]([0-9])\b/g, "$1$2 0$3") // Oct-O6
      .replace(/(\d[\s\-.\/]*)(n)[0](v)\b/gi, "$1$2o$3")
      .replace(/(\d[\s\-.\/]*)(j)[uv](n|l)\b/gi, "$1$2u$3");
    var today = new Date();
    var cands = [];
    function add(y, mo, d, prio) {
      if (y < 100) y += 2000;
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return;
      var diff = (today - new Date(y, mo - 1, d, 12)) / 86400000;
      if (diff < -1 || diff > 800) return;
      cands.push({ iso: y + "-" + pad2(mo) + "-" + pad2(d), prio: prio });
    }
    var m, re;
    // 28 Nov 2026 · 28-Nov-26 · 28 November 2026
    re = /\b(\d{1,2})[\s\-.\/]*(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*[\s\-.\/,]*(\d{2,4})\b/gi;
    while ((m = re.exec(text))) add(+m[3], MONTHS[m[2].toLowerCase()], +m[1], 3);
    // Nov 28, 2026
    re = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/gi;
    while ((m = re.exec(text))) add(+m[3], MONTHS[m[1].toLowerCase()], +m[2], 3);
    // 2026-11-28 · 2026/11/28 · 2026.11.28
    re = /\b(20\d{2})[\-\/.](\d{1,2})[\-\/.](\d{1,2})\b/g;
    while ((m = re.exec(text))) add(+m[1], +m[2], +m[3], 2);
    // 28/11/2026 · 28/11/26 · 28.11.2026 (NZ: Tag zuerst)
    re = /\b(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})\b/g;
    while ((m = re.exec(text))) {
      var d = +m[1], mo = +m[2];
      if (mo > 12 && d <= 12) { var t = d; d = mo; mo = t; } // US-Format als Ausweichlösung
      add(+m[3], mo, d, 1);
    }
    cands.sort(function (a, b) { return b.prio - a.prio; });
    return cands.length ? cands[0].iso : null;
  }

  var NOT_MERCHANT = /(^\W*store\s*\d|tax\s*invoice|receipt|invoice|gst|welcome|thank|customer|copy|date|time|tel\b|ph\b|phone|fax|www|http|\.co\.nz|\.com|store\s*#|store\s*no|terminal|operator|cashier|server|table|order|^\W*$|rechnung|beleg|kassenbon|quittung)/i;

  // Bekannte Geschäfte in NZ — oft steht der Name nur als Logo oben, im Text aber
  // irgendwo als Webadresse, Firmenname oder in der Fußzeile
  var CHAINS = [
    ["Countdown", /countdown/i], ["Woolworths", /woolworths/i], ["New World", /new\s*world/i], ["Pak'nSave", /pak\s*'?\s*n\s*save|paknsave/i],
    ["Four Square", /four\s*square|foursquare/i], ["FreshChoice", /fresh\s*choice/i], ["SuperValue", /super\s*value/i], ["Night 'n Day", /night\s*'?n\s*day/i],
    ["Z", /\bz\s*energy\b|\bz\.co\.nz/i], ["BP", /\bbp\b(?!\w)|bp\s*connect/i], ["Mobil", /\bmobil\b/i], ["Caltex", /caltex/i], ["Gull", /\bgull\b/i],
    ["Waitomo", /waitomo\s*(fuel|group)/i], ["NPD", /\bnpd\b/i], ["Challenge", /\bchallenge\b/i], ["Allied", /allied\s*petroleum/i],
    ["The Warehouse", /the\s*warehouse|thewarehouse/i], ["Warehouse Stationery", /warehouse\s*stationery/i], ["Kmart", /\bkmart\b/i], ["Farmers", /\bfarmers\b/i],
    ["Briscoes", /briscoes/i], ["Mitre 10", /mitre\s*10/i], ["Bunnings", /bunnings/i], ["Supercheap Auto", /super\s*cheap/i], ["Repco", /\brepco\b/i],
    ["Torpedo7", /torpedo\s*7/i], ["Kathmandu", /kathmandu/i], ["Macpac", /macpac/i], ["Rebel Sport", /rebel\s*sport/i], ["Hunting & Fishing", /hunting\s*&?\s*fishing/i],
    ["Noel Leeming", /noel\s*leeming/i], ["JB Hi-Fi", /jb\s*hi\s*-?\s*fi/i], ["Chemist Warehouse", /chemist\s*warehouse/i], ["Unichem", /unichem/i], ["Life Pharmacy", /life\s*pharmacy/i],
    ["2degrees", /2\s*degrees/i], ["Spark", /\bspark\b/i], ["One NZ", /one\s*nz/i], ["Liquorland", /liquorland/i], ["Super Liquor", /super\s*liquor/i], ["Bottle-O", /bottle\s*-?\s*o\b/i],
    ["McDonald's", /mc\s*donald/i], ["Burger King", /burger\s*king/i], ["KFC", /\bkfc\b/i], ["Subway", /\bsubway\b/i], ["Domino's", /domino/i], ["Hell Pizza", /hell\s*pizza/i],
    ["Fergburger", /fergburger/i], ["Wendy's", /wendy/i], ["Carl's Jr", /carl'?s\s*jr/i], ["InterCity", /intercity/i], ["Interislander", /interislander/i],
    ["Bluebridge", /bluebridge/i], ["Air New Zealand", /air\s*new\s*zealand|airnz/i], ["Jucy", /\bjucy\b/i], ["YHA", /\byha\b/i], ["Top 10", /top\s*10\s*holiday/i],
    ["Animates", /animates/i], ["Kiwi Camps", /kiwi\s*camps?/i], ["7-Eleven", /7\s*-?\s*eleven/i], ["IKEA", /\bikea\b/i], ["Coles", /\bcoles\b/i], ["Aldi", /\baldi\b/i]
  ];
  function knownChain(text) {
    for (var i = 0; i < CHAINS.length; i++) if (CHAINS[i][1].test(text)) return CHAINS[i][0];
    return fuzzyChain(text);
  }
  // Verschwommene Namen im Kopf des Bons: "C0UNTD0WN", "Pak n Sav", "Warehous" — max. 1–2 falsche Zeichen
  function squash(t) { return String(t).toLowerCase().replace(/0/g, "o").replace(/[1|!]/g, "l").replace(/5/g, "s").replace(/8/g, "b").replace(/[^a-z]/g, ""); }
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i], best = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  var FUZZY = null;
  function fuzzyChain(text) {
    if (!FUZZY) FUZZY = CHAINS.map(function (c) { return [c[0], squash(c[0].replace(/^the\s+/i, ""))]; }).filter(function (c) { return c[1].length >= 6; });
    var head = [];
    String(text).split(/\n/).slice(0, 8).forEach(function (l) {
      // Nicht über Lücken/Rauschen hinweg zusammenziehen: an 2+ Leerzeichen und Sonderzeichen trennen
      l.split(/\s{2,}|[|=\[\]{}()<>@~»«™§¢]/).forEach(function (chunk) {
        var letters = (chunk.match(/[a-z]/gi) || []).length;
        if (letters >= 4 && letters >= chunk.replace(/\s/g, "").length * 0.6) head.push(chunk);
      });
    });
    for (var h = 0; h < head.length; h++) {
      var line = squash(head[h]);
      if (line.length < 4) continue;

      // Bester Treffer der Zeile: am weitesten vorne, dann mit den wenigsten Fehlern ("Bunnings Warehouse" → Bunnings)
      var best = null;
      for (var k = 0; k < FUZZY.length; k++) {
        var name = FUZZY[k][1], max = name.length >= 8 ? 2 : 1, found = null;
        var ix = line.indexOf(name);
        if (ix !== -1) found = { pos: ix, d: 0 };
        for (var st = 0; !found && st + name.length - max <= line.length; st++) {
          for (var len = name.length - max; len <= name.length + max; len++) {
            if (st + len > line.length) break;
            var dd = lev(line.substr(st, len), name, max);
            if (dd <= max) { found = { pos: st, d: dd }; break; }
          }
        }
        if (found && (!best || found.pos < best.pos || (found.pos === best.pos && found.d < best.d))) best = { pos: found.pos, d: found.d, name: FUZZY[k][0] };
      }
      if (best) return best.name;
    }
    // Abgeschnittener Anfang eines langen Namens am Wortanfang: "noel lee…" → Noel Leeming
    for (var h2 = 0; h2 < head.length; h2++) {
      var ln = squash(head[h2]);
      for (var pk = 0; pk < FUZZY.length; pk++) {
        var nm = FUZZY[pk][1];
        if (nm.length >= 9) { var at = ln.indexOf(nm.slice(0, Math.ceil(nm.length * 0.6))); if (at !== -1 && at <= 2) return FUZZY[pk][0]; }
      }
    }
    return "";
  }
  function fromDomainOrCompany(lines) {
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(/(?:www\.)?([a-z0-9\-]{3,})\.(?:co\.nz|com\.au|com|nz|net)\b/i);
      if (m && !/^(www|mail|gmail|outlook|hotmail)$/i.test(m[1])) return m[1].replace(/-/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }
    for (var j = 0; j < lines.length; j++) {
      var c = lines[j].match(/^([A-Za-z][A-Za-z&'.\- ]{2,40}?)\s+(?:ltd|limited|nz ltd|\(nz\) ltd)\b/i);
      if (c) return c[1].trim();
    }
    return "";
  }

  function detectMerchant(lines) {
    var all = lines.join("\n");
    var chain = knownChain(all);
    if (chain) return chain;
    var first = detectMerchantTop(lines);
    if (first) return first.replace(/\s+(\(nz\)\s*)?(ltd|limited|nz ltd)\.?$/i, "").trim();
    return fromDomainOrCompany(lines);
  }

  function detectMerchantTop(lines) {
    for (var i = 0; i < Math.min(lines.length, 7); i++) {
      var l = lines[i].replace(/[^\p{L}\p{N}&'.\- ]/gu, " ").replace(/\s+/g, " ").trim();
      var letters = (l.match(/\p{L}/gu) || []).length;
      if (letters < 3 || letters < l.length * 0.55 || NOT_MERCHANT.test(l)) continue;
      if (/^\d/.test(l) && /\b(st|street|rd|road|ave|avenue|lane|drive|dr|place|pl|quay|highway|hwy)\b/i.test(l)) continue; // Adresse
      if (l === l.toUpperCase()) l = l.toLowerCase().replace(/(^|[\s\-\d'])\p{L}/gu, function (c) { return c.toUpperCase(); }).replace(/'S\b/g, "'s");
      return l.slice(0, 40);
    }
    return "";
  }

  // Neuseeländische Ketten & typische englische Wörter → Kategorie
  var NZ_CATS = [
    ["unterkunft", /(yha|bbh|base\s*backpackers|nomads|haka\s*lodge|jucy\s*snooze|top\s*10|holiday\s*park|motor\s*(inn|lodge)|motel|hotel|hostel|backpackers|lodge|airbnb|booking\.com|campground|camping|doc\s*(hut|campsite)|great\s*walk|accommodation|guest\s*house|b\s*&\s*b|bed\s*&\s*breakfast|novotel|ibis|rydges|millennium|copthorne|scenic\s*hotel|quest\s*apartments)/i],
    ["transport", /(super\s*cheap|repco|tyre|tire\s*(shop|centre)|car\s*parts|z\s*energy|\bz\b\s*station|\bbp\b|mobil|caltex|gull|waitomo|npd|challenge|fuel|petrol|diesel|unleaded|91\s*octane|95\s*octane|intercity|naked\s*bus|skip\s*bus|at\s*hop|metlink|snapper|bee\s*card|interislander|bluebridge|ferry|fullers|air\s*new\s*zealand|jetstar|airport|parking|wilson\s*parking|park\s*mate|toll|uber|taxi|ola\b|shuttle|rental|jucy|apollo|britz|maui|spaceships|wicked|ezi\s*car|go\s*rentals|transfer|train|kiwirail|tranzalpine|bus\b|coach)/i],
    ["essen", /(countdown|woolworths|new\s*world|pak\s*'?n\s*save|paknsave|pak\s*n\s*save|four\s*square|fresh\s*choice|supervalue|super\s*value|night\s*'?n\s*day|on\s*the\s*spot|7-?eleven|supermarket|grocer|bakery|cafe|café|coffee|espresso|flat\s*white|restaurant|bistro|eatery|kitchen|diner|bar\s*&\s*grill|pub\b|tavern|brewery|takeaway|take\s*away|pizza|burger|fergburger|mcdonald|burger\s*king|kfc|subway|domino|hell\s*pizza|wendy|carl'?s\s*jr|sushi|noodle|thai|indian|kebab|fish\s*(and|&|n)\s*chips|dairy|liquor|liquorland|super\s*liquor|bottle-?o|thirsty\s*liquor|wine|beer|food|meal|breakfast|lunch|dinner|mains|entree|dessert|drinks?)/i],
    ["freizeit", /(i-?site|tour|cruise|milford|doubtful|bungy|bungee|aj\s*hackett|skyline|luge|gondola|shotover|jet\s*boat|kayak|rafting|skydive|nzone|hobbiton|waitomo\s*caves|glow\s*worm|te\s*papa|museum|gallery|zoo|aquarium|hot\s*pools?|polynesian\s*spa|hell'?s\s*gate|ski|lift\s*pass|remarkables|coronet|cardrona|treble\s*cone|cinema|event\s*cinemas|reading\s*cinemas|ticket|admission|entry|activity|adventure|whale\s*watch|dolphin|scuba|dive|surf|golf|park\s*entry)/i],
    ["einkauf", /(the\s*warehouse|warehouse\s*stationery|kmart|farmers|briscoes|mitre\s*10|bunnings|torpedo7|kathmandu|macpac|rebel\s*sport|hunting\s*&\s*fishing|noel\s*leeming|jb\s*hi-?fi|harvey\s*norman|chemist\s*warehouse|unichem|life\s*pharmacy|pharmacy|chemist|spark|one\s*nz|2degrees|vodafone|sim\s*card|souvenir|gift|clothing|apparel|outdoor|hardware|store|shop|mall|duty\s*free)/i]
  ];

  // Unterkategorie aus Händler/Text (erste passende Regel gewinnt)
  var NZ_SUBS = [
    [/(z\s*energy|\bz\b\s*station|\bbp\b|mobil|caltex|gull|waitomo|npd|challenge|fuel|petrol|diesel|unleaded|octane)/i, "Sprit"],
    [/(countdown|woolworths|new\s*world|pak\s*'?n\s*save|paknsave|four\s*square|fresh\s*choice|supervalue|super\s*value|supermarket|grocer)/i, "Supermarkt"],
    [/(liquor|liquorland|bottle-?o|thirsty|wine|beer|brewery)/i, "Getränke"],
    [/(cafe|café|coffee|espresso|flat\s*white|bakery)/i, "Café"],
    [/(mcdonald|burger\s*king|kfc|subway|domino|hell\s*pizza|wendy|carl'?s\s*jr|fergburger|takeaway|take\s*away|fish\s*(and|&|n)\s*chips|kebab)/i, "Takeaway"],
    [/(restaurant|bistro|eatery|diner|bar\s*&\s*grill|pub\b|tavern)/i, "Restaurant"],
    [/(night\s*'?n\s*day|on\s*the\s*spot|7-?eleven|dairy)/i, "Snacks"],
    [/(yha|bbh|base\s*backpackers|nomads|haka\s*lodge|hostel|backpackers)/i, "Hostel"],
    [/(top\s*10|holiday\s*park|campground|camping|doc\s*(hut|campsite)|great\s*walk)/i, "Camping"],
    [/(motel|motor\s*(inn|lodge)|hotel|novotel|ibis|rydges|millennium|copthorne|quest)/i, "Motel/Hotel"],
    [/(airbnb)/i, "Airbnb"],
    [/(intercity|naked\s*bus|skip\s*bus|at\s*hop|metlink|snapper|bee\s*card|bus\b|coach)/i, "Bus"],
    [/(interislander|bluebridge|ferry|fullers)/i, "Fähre"],
    [/(air\s*new\s*zealand|jetstar|airways|flight)/i, "Flug"],
    [/(parking|park\s*mate|wilson|toll)/i, "Parken/Maut"],
    [/(uber|taxi|ola\b|shuttle)/i, "Taxi/Uber"],
    [/(jucy|apollo|britz|maui|spaceships|wicked|ezi\s*car|go\s*rentals|rental)/i, "Mietwagen/Camper"],
    [/(chemist|pharmacy|unichem|life\s*pharmacy)/i, "Apotheke"],
    [/(spark|one\s*nz|2degrees|vodafone|sim\s*card)/i, "SIM/Handy"],
    [/(kathmandu|macpac|torpedo7|hunting\s*&\s*fishing|mitre\s*10|bunnings|outdoor)/i, "Ausrüstung"],
    [/(souvenir|gift|duty\s*free)/i, "Souvenirs"],
    [/(tour|cruise|milford|doubtful|hobbiton|whale\s*watch)/i, "Tour"],
    [/(museum|te\s*papa|gallery|zoo|aquarium|admission|entry|hot\s*pools?|cinema)/i, "Eintritt"],
    [/(bungy|bungee|skydive|jet\s*boat|kayak|rafting|luge|gondola|ski|lift\s*pass|dive|surf|golf)/i, "Aktivität"]
  ];
  var SUB_PARENT = { "Sprit": "transport", "Supermarkt": "essen", "Getränke": "essen", "Café": "essen", "Takeaway": "essen", "Restaurant": "essen", "Snacks": "essen",
    "Hostel": "unterkunft", "Camping": "unterkunft", "Motel/Hotel": "unterkunft", "Airbnb": "unterkunft", "Bus": "transport", "Fähre": "transport", "Flug": "transport",
    "Parken/Maut": "transport", "Taxi/Uber": "transport", "Mietwagen/Camper": "transport", "Apotheke": "einkauf", "SIM/Handy": "einkauf", "Ausrüstung": "einkauf",
    "Souvenirs": "einkauf", "Tour": "freizeit", "Eintritt": "freizeit", "Aktivität": "freizeit" };

  function nzSub(text, cat) {
    for (var i = 0; i < NZ_SUBS.length; i++) {
      if (NZ_SUBS[i][0].test(text) && (!cat || SUB_PARENT[NZ_SUBS[i][1]] === cat)) return NZ_SUBS[i][1];
    }
    return "";
  }

  function nzCategory(text) {
    for (var i = 0; i < NZ_CATS.length; i++) if (NZ_CATS[i][1].test(text)) return NZ_CATS[i][0];
    return null;
  }

  // Kategorie einzelner Artikel (Supermarkt-, Outdoor- und Kleidungswörter)
  var ITEM_RULES = [
    [/(beer|lager|\bipa\b|wine|cider|vodka|\brum\b|whisk|gin\b|spirits|rtd|cans?\s*\d+pk)/i, "essen", "Getränke"],
    [/(unleaded|diesel|petrol|\bfuel\b|octane|\b9[158]\b\s*(ul|unl))/i, "transport", "Sprit"],
    [/(sunscreen|sunblock|spf\s*\d|paracetamol|panadol|nurofen|ibuprofen|plaster|band-?aid|repellent|bushman|aerogard|toothpaste|toothbrush|shampoo|conditioner|soap|body\s*wash|deodorant|deo\b|tampon|razor|vitamin|tablets|cream\b|lotion)/i, "einkauf", "Apotheke"],
    [/(sun\s*gl|glasses|shirt|\btee\b|t-shirt|singlet|jacket|jumper|hoodie|fleece|pants|trousers|shorts|socks|undies|underwear|boxers|bra\b|shoes|boots|jandals|sandals|thongs|\bhat\b|\bcap\b|beanie|gloves|swim|togs|bikini|rain\s*coat|poncho|men'?s|women'?s|womens|mens\b|one\s*size|\bsize\b|\bxl\b)/i, "einkauf", "Kleidung"],
    [/(butane|canister|gas\b|cooker|stove|burner|torch|headlamp|head\s*lamp|batter|tent|sleeping|\bmat\b|tarp|rope|cord|bungee|carabiner|\btool|adapter|charger|cable|usb|power\s*bank|padlock|\block\b|bottle|flask|knife|lighter|matches|chair|cooler|chilly\s*bin|bucket|container|tape|pegs|camp|hiking|backpack|dry\s*bag|towel|pillow|blanket|lantern)/i, "einkauf", "Ausrüstung"],
    [/(sim\b|prepay|top\s*up|data\s*pack|recharge)/i, "einkauf", "SIM/Handy"],
    [/(souvenir|postcard|magnet|keyring|key\s*ring|kiwi\s*plush)/i, "einkauf", "Souvenirs"],
    [/(milk|bread|banana|apple|orange|cheese|butter|egg|chicken|beef|mince|pork|lamb|pasta|rice|noodle|cereal|weet-?bix|yog|juice|water|coke|cola|pepsi|lemonade|chips|crisps|chocolate|choc\b|biscuit|cookie|fruit|veg|tomato|potato|onion|carrot|lettuce|salad|ham\b|bacon|sausage|coffee|\btea\b|sugar|flour|\boil\b|sauce|snack|muesli|oats|wrap|tortilla|tuna|beans|soup|pie\b|sandwich|avocado|kumara|peanut|jam\b|honey|marmite|vegemite|ice\s*cream|lollies|gum\b|energy\s*drink|red\s*bull|v\s*energy)/i, "essen", "Supermarkt"]
  ];
  function itemCategory(name, fallback) {
    for (var i = 0; i < ITEM_RULES.length; i++) if (ITEM_RULES[i][0].test(name)) return { cat: ITEM_RULES[i][1], sub: ITEM_RULES[i][2] };
    return { cat: fallback || null, sub: "" };
  }

  // Einzelne Artikel zwischen Kopf und Summenzeile: "Beschreibung ... $11.99"
  // (Preis auch in der Zeile darunter; Strichcodes, Mengenzeilen und Rabatte werden verrechnet)
  var ITEM_SKIP = /(tax\s*invoice|invoice|gst|phone|ph:|tel|till|store|terminal|operator|cashier|served|table\b|date\b|time\b|www|\.co\.nz|\.com|receipt|welcome|thank|eftpos|visa|mastercard|card|cash|change|balance|rounding|items?\s*(sold|purchased|count))/i;
  var DISCOUNT = /(discount|saving|promo|special|club\s*price|markdown|less\b|coupon|voucher|off\b)/i;
  var ITEM_NEVER = /(sub\s*-?\s*total|subtotal|change\s*due|tendered|rounding|you\s*saved|points|rewards|surcharge|auth|\bref\b|terminal|merchant\s*id|\brrn\b|\bstan\b|zwischensumme)/i;
  function detectItems(lines, words, totalIdx) {
    if (totalIdx == null) return [];
    var items = [], pending = null;
    for (var i = 0; i < totalIdx; i++) {
      var raw = lines[i], w = words[i];
      if (/^[\d\s\-*#]{6,}$/.test(raw)) continue;                 // Strichcode / Artikelnummer
      if (/\d{1,2}[:.]\d{2}\s*(am|pm)\b/i.test(raw) || /\b\d{1,2}[\-\/.](\d{1,2}|[a-z]{3})[\-\/.]\d{2,4}\b/i.test(raw)) { pending = null; continue; }
      var neg = /-\s?\$?\s?\d+[.,]\d{2}\b|\b\d+[.,]\d{2}\s?-/.test(raw);
      var amts = amountsIn(raw.replace(/-\s?(\$?\s?\d)/g, "$1"), false);
      var label = raw.replace(/@\s*\$?\s?\d+[.,]\d{2}\s*\/?\s*(kg|ea|each)?/gi, " ").replace(/-?\s?\$?\s?\d+[.,]\d{2}-?/g, " ").replace(/\s+/g, " ").trim();
      var letters = (label.match(/[A-Za-z]/g) || []).length;
      if (amts.length && (neg || DISCOUNT.test(w)) && items.length) {
        var last = items[items.length - 1];
        last.amount = Math.round((last.amount - amts[amts.length - 1]) * 100) / 100;
        continue;
      }
      if (totalScore(w) || ITEM_NEVER.test(w) || ITEM_SKIP.test(w)) { pending = null; continue; }
      if (/\d+\s*(@|x)\s*\$?\d/i.test(raw) && items.length && !letters) continue; // "2 @ 3.50"
      if (amts.length && letters >= 3) {
        items.push({ name: label.replace(/\s+\d{6,}.*$/, "").replace(/[*#]+/g, "").trim().slice(0, 50), amount: amts[amts.length - 1] });
        pending = null;
      } else if (amts.length && pending) {
        items.push({ name: pending.slice(0, 50), amount: amts[amts.length - 1] });
        pending = null;
      } else if (!amts.length && letters >= 4) {
        pending = label;
      }
    }
    return items.filter(function (it) { return it.amount > 0 && it.name; });
  }

  // Straßenadresse vom Bon ("22 Stoddard Rd", "Shop 5, 12 Queen Street") — für die genaue Position des Ladens
  var STREET = "(road|rd|street|st|avenue|ave|drive|dr|place|pl|terrace|tce|highway|hwy|way|lane|ln|crescent|cres|boulevard|blvd|quay|parade|pde|square|sq|mall|close|grove|esplanade)";
  var ADDR_RE = new RegExp("\\b(\\d{1,4}[a-z]?)\\s*[,\\-]?\\s+([a-z][a-z'\\-]+(?:\\s+[a-z][a-z'\\-]+){0,3})\\s+" + STREET + "\\b\\.?", "i");
  function detectAddress(lines) {
    for (var i = 0; i < Math.min(lines.length, 14); i++) {
      var l = lines[i];
      if (/(phone|ph:|tel|gst|invoice|till|www|total)/i.test(l)) continue;
      var m = l.match(ADDR_RE);
      if (m) {
        var street = (m[1] + " " + m[2] + " " + m[3]).replace(/\s+/g, " ");
        return street.replace(/\b(\w)(\w*)/g, function (x, a, b) { return a.toUpperCase() + b.toLowerCase(); }).replace(/\bRd\b/, "Road").replace(/\bSt\b/, "Street").replace(/\bAve\b/, "Avenue").replace(/\bDr\b/, "Drive").replace(/\bTce\b/, "Terrace").replace(/\bHwy\b/, "Highway");
      }
    }
    return "";
  }

  function parseReceipt(text, opts) {
    opts = opts || {};
    var lines = String(text || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var words = lines.map(fixWords); // nur für Schlüsselwörter; Beträge aus der Originalzeile
    var currency = detectCurrency(text, opts.dollar);
    var allowInt = false;

    // 1) Beste Summen-Zeile: höchster Score, bei Gleichstand die weiter unten
    var best = null;
    lines.forEach(function (raw, i) {
      var l = words[i];
      var sc = totalScore(l);
      if (!sc || NEVER.test(l)) return;
      if (GST_LINE.test(l) && !/total/i.test(l)) return;           // "GST 15% $4.50", "Incl GST"
      if (/\b(gst|tax)\b.*\b(incl|included|content|component)\b|\b(incl|includes|included)\b.*\b(gst|tax)\b/i.test(l) && !/^\W*total/i.test(l) && sc < 5) return;
      var a = amountsIn(raw, allowInt);
      if (!a.length && lines[i + 1] && !totalScore(words[i + 1])) a = amountsIn(lines[i + 1], allowInt); // Betrag in der nächsten Zeile
      if (!a.length) return;
      var v = a[a.length - 1];
      if (!best || sc > best.sc || (sc === best.sc && i >= best.i)) best = { v: v, sc: sc, i: i };
    });
    var total = best ? best.v : null, how = best ? (best.sc >= 3 ? "total" : "payment") : "";

    // 2) sonst: größter plausibler Betrag (ohne Wechselgeld, Bargeld gegeben, Datum/Uhrzeit)
    if (total == null) {
      var all = [];
      lines.forEach(function (l, i) {
        if (NEVER.test(words[i]) || GST_LINE.test(words[i])) return;
        var clean = l.replace(/\b\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?\b/gi, " ").replace(/\b\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}\b/g, " ");
        all = all.concat(amountsIn(clean, allowInt));
      });
      if (all.length) { total = Math.max.apply(null, all); how = "max"; }
    }

    var merchant = detectMerchant(lines);
    var head = words.slice(0, 14).join(" ");
    var guess = window.TripCashExcel ? window.TripCashExcel.guessCategory : function () { return null; };
    var category = nzCategory(merchant) || nzCategory(head) || guess(merchant) || null;
    var sub = nzSub(merchant, category) || nzSub(head, category);
    // Artikel nur übernehmen, wenn sie zusammen ungefähr die Summe ergeben
    var items = best ? detectItems(lines, words, best.i) : [];
    var itemSum = items.reduce(function (a, it) { return a + it.amount; }, 0);
    if (items.length < 2 || !(total > 0) || itemSum > total + 0.05 || itemSum < total * 0.6) items = [];
    items = items.map(function (it) {
      var c = itemCategory(it.name, category);
      if (!c.sub && c.cat === category) c.sub = sub;
      return { name: it.name, amount: it.amount, category: c.cat || category, sub: c.sub };
    });
    // NZ: GST = 3/23 der Summe — "includes GST of $4.43" verrät die Summe (≈ 33,97 → 33,99)
    var gst = null;
    lines.forEach(function (l, i) {
      if (!/(g\.?\s?[s5]\.?\s?t|\bgst|\btax\b)/i.test(words[i])) return;
      if (!/(incl|[il1|]nc[il1|]ud|\bof\b|amount|amt|total)/i.test(words[i])) return;
      if (/(reg|no\b|#|\d{2,3}-\d{3}-\d{3})/i.test(words[i])) return;
      var am = amountsIn(l, false).concat(lines[i + 1] ? amountsIn(lines[i + 1], false) : []);
      if (am.length) gst = am[0];
    });
    var allAmounts = [];
    lines.forEach(function (l) { allAmounts = allAmounts.concat(amountsIn(l, false)); });
    return { gst: gst, allAmounts: allAmounts, address: detectAddress(lines), items: items, sub: sub, amount: total, how: how, currency: currency, date: detectDate(text), merchant: merchant, category: category, text: text };
  }

  // Mehrere Lesemodi nacheinander, bis eine eindeutige Summe gefunden ist:
  // 6 = ein Textblock (Zeilen bleiben zusammen), 4 = eine Spalte, 3 = automatisch
  var PASSES = ["6", "4", "3"];
  var RANK = { total: 3, payment: 2, max: 1, "": 0 };

  // Mehrere Betrag-Nennungen (Total, EFTPOS, Purchase …) bestätigen sich gegenseitig
  function scoreParse(p) {
    var sc = (RANK[p.how] || 0) * 100 + (p.date ? 25 : 0) + (p.merchant ? 15 : 0) + (p.currency ? 5 : 0);
    if (p.amount > 0) {
      var hits = (String(p.text).match(new RegExp(p.amount.toFixed(2).replace(".", "[.,]"), "g")) || []).length;
      sc += Math.min(3, hits) * 20;
    }
    sc += Math.min(40, (String(p.text).match(/\b[a-z]{4,}\b/gi) || []).length) / 2;
    return sc;
  }
  function scan(file, onProgress, opts) {
    progressCb = onProgress || null;
    return Promise.all([getWorker(), prepareReceipt(file)]).then(function (res) {
      var worker = res[0], variants = res[1];
      var best = null;
      function read(canvas, psm) {
        return worker.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: "1", tessedit_char_whitelist: "" })
          .catch(function () {})
          .then(function () { return worker.recognize(canvas); })
          .then(function (r) {
            var parsed = parseReceipt(r && r.data ? r.data.text : "", opts);
            parsed._score = scoreParse(parsed);
            if (!best || parsed._score > best._score) best = parsed;
            return parsed;
          });
      }
      var parses = [];
      var _read = read;
      read = function (c, psm) { return _read(c, psm).then(function (p) { parses.push(p); return p; }); };
      // Alle Lesungen zusammenführen: GST-Probe (NZ 15 %) für die Summe, Datum/Laden aus der ersten Lesung, die sie fand
      function merged() {
        if (!best) return best;
        var out = Object.assign({}, best), gsts = [], amts = [];
        parses.forEach(function (p) { if (p.gst > 0) gsts.push(p.gst); amts = amts.concat(p.allAmounts || []); });
        var ok = null;
        gsts.forEach(function (g) {
          var target = g * 23 / 3, tol = Math.max(0.06, target * 0.006);
          amts.forEach(function (a0) {
            var vs = [a0];
            if (a0 >= 100) vs.push(+String(a0.toFixed(2)).slice(1)); // "133.99" → 33.99 (Strich/Rand als 1 gelesen)
            vs.forEach(function (a) { if (a > 0 && Math.abs(a - target) <= tol && (!ok || Math.abs(a - target) < Math.abs(ok - target))) ok = a; });
          });
        });
        if (ok) { out.amount = ok; out.how = "total"; out.gstChecked = true; }
        var byScore = parses.slice().sort(function (a, b) { return b._score - a._score; });
        var votes = {};
        parses.forEach(function (p) { if (p.date) votes[p.date] = (votes[p.date] || 0) + 1 + p._score / 1000; });
        var topDate = Object.keys(votes).sort(function (a, b) { return votes[b] - votes[a]; })[0];
        if (topDate) out.date = topDate;
        var chainHit = parses.map(function (p) { return p.merchant; }).filter(function (m) { return m && CHAINS.some(function (c) { return c[0] === m; }); })[0];
        if (chainHit) out.merchant = chainHit;
        ["date", "merchant", "address", "currency"].forEach(function (k) { if (!out[k]) { var h = byScore.filter(function (p) { return p[k]; })[0]; if (h) out[k] = h[k]; } });
        if ((!out.items || !out.items.length)) { var it = byScore.filter(function (p) { return p.items && p.items.length; })[0]; if (it) out.items = it.items; }
        out.category = out.category || (byScore.filter(function (p) { return p.category; })[0] || {}).category || null;
        out.sub = out.sub || (byScore.filter(function (p) { return p.sub; })[0] || {}).sub || "";
        return out;
      }
      function isChain(m) { return m && CHAINS.some(function (c) { return c[0] === m; }); }
      function done() { var m = merged(); return m && m.gstChecked && m.date && isChain(m.merchant); }
      // Zum Schluss: Kopf extra lesen, wenn noch keine bekannte Kette gefunden wurde
      function finish() {
        var m = merged();
        if (m && isChain(m.merchant)) return m;
        return worker.setParameters({ tessedit_pageseg_mode: "11" }).catch(function () {})
          .then(function () { return worker.recognize(bestVar.head); })
          .then(function (r) {
            var t = (r && r.data && r.data.text) || "", ch = knownChain(t);
            if (ch) { m.merchant = ch; var cat = nzCategory(ch); if (cat && !m.category) m.category = cat; }
            return m;
          }).catch(function () { return m; });
      }
      // Gut genug: sichere Summe (Total oder GST-Probe) und Datum
      function good() { var m = merged(); return m && (m.gstChecked || m.how === "total") && m.date; }
      var bestVar = null;
      // 1) Drehungen der Reihe nach (wahrscheinlichste zuerst) mit Schwarz-Weiß + Graustufen
      function tryRot(i) {
        if (i >= variants.length) return Promise.resolve();
        var v = variants[i].get(), before = best ? best._score : -1;
        return read(v.canvas, "6").then(function () {
          if (!bestVar || (best && best._score > before)) bestVar = v;
          if (good()) return;
          return read(v.gray, "6").then(function () {
            if (best && best._score > before) bestVar = v;
            if (good()) return;
            return tryRot(i + 1);
          });
        });
      }
      return tryRot(0).then(function () {
        if (done()) return merged();
        // 2) beste Drehung zusätzlich mit einem anderen Lesemodus, dann Kopf für den Ladennamen
        return (good() ? Promise.resolve() : read(bestVar.canvas, "4")).then(finish);
      });
    }).then(function (r) {
      progressCb = null;
      return r;
    }, function (e) { progressCb = null; throw e; });
  }

  // Nur die Programmvariante laden, die das Gerät nutzt (mit/ohne SIMD)
  function hasSimd() {
    try {
      return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
    } catch (e) { return false; }
  }
  var OCR_FILES = ["tesseract.min.js", "worker.min.js", hasSimd() ? "tesseract-core-simd-lstm.wasm.js" : "tesseract-core-lstm.wasm.js", "eng.traineddata.gz"];
  function prepare(onProgress) {
    progressCb = onProgress || null;
    // Alle nötigen Dateien explizit in den Offline-Cache legen
    var pre = (window.caches ? caches.open("tripcash-ocr-v2").then(function (c) {
      return Promise.all(OCR_FILES.map(function (f) {
        return c.match(OCR + f).then(function (hit) { return hit || c.add(OCR + f); });
      }));
    }) : Promise.resolve()).catch(function () {});
    return Promise.all([pre, getWorker()]).then(function () { progressCb = null; return true; });
  }

  // Tacho-Foto: nur Ziffern lesen, normal und invertiert (helle Ziffern auf dunklem Display),
  // liefert alle 4- bis 7-stelligen Zahlen — die Auswahl trifft die App anhand des letzten Stands.
  function readNumbers(file, onProgress) {
    progressCb = onProgress || null;
    return Promise.all([getWorker(), prepareImage(file)]).then(function (res) {
      var worker = res[0], canvas = res[1];
      var inv = document.createElement("canvas"); inv.width = canvas.width; inv.height = canvas.height;
      var ictx = inv.getContext("2d"); ictx.drawImage(canvas, 0, 0);
      try { var d = ictx.getImageData(0, 0, inv.width, inv.height); for (var i = 0; i < d.data.length; i += 4) { d.data[i] = 255 - d.data[i]; d.data[i + 1] = 255 - d.data[i + 1]; d.data[i + 2] = 255 - d.data[i + 2]; } ictx.putImageData(d, 0, 0); } catch (e) {}
      var runs = [[canvas, "11"], [inv, "11"], [canvas, "6"], [inv, "6"]], found = [];
      function run(k) {
        if (k >= runs.length) return Promise.resolve();
        return worker.setParameters({ tessedit_pageseg_mode: runs[k][1], tessedit_char_whitelist: "0123456789 " }).catch(function () {})
          .then(function () { return worker.recognize(runs[k][0]); })
          .then(function (r) {
            var txt = (r && r.data && r.data.text) || "";
            txt.split(/\n/).forEach(function (line) {
              (line.match(/\d[\d ]{2,9}\d/g) || []).forEach(function (m) {
                var joined = m.replace(/ /g, "");
                if (joined.length >= 4 && joined.length <= 7) found.push(+joined);
                m.split(/ +/).forEach(function (p) { if (p.length >= 4 && p.length <= 7) found.push(+p); });
              });
            });
            return run(k + 1);
          });
      }
      return run(0).then(function () {
        return worker.setParameters({ tessedit_char_whitelist: "", tessedit_pageseg_mode: "6" }).catch(function () {}).then(function () {
          progressCb = null;
          return found.filter(function (v, i) { return found.indexOf(v) === i; });
        });
      });
    }, function (e) { progressCb = null; throw e; });
  }

  window.TripCashScan = {
    readNumbers: readNumbers,
    scan: scan,
    prepare: prepare,
    isLoaded: function () { return !!workerPromise; },
    parseReceipt: parseReceipt,
    nzCategory: function (t) { var c = nzCategory(t || ""); return c ? { category: c, sub: nzSub(t || "", c) } : null; },
    itemCategory: itemCategory
  };
})();
