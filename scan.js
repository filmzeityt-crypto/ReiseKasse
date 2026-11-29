/* TripCash — Kassenbon scannen (Texterkennung direkt auf dem Gerät).
   Nutzt Tesseract (vendor/ocr), komplett offline, sobald die Dateien einmal
   geladen und vom Service Worker gespeichert wurden (~9 MB, einmalig).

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
      return T.createWorker(["deu", "eng"], 1, {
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

  /* ---------------- Text verstehen ---------------- */

  var TOTAL_WORDS = /(zu\s*zahlen|gesamtbetrag|endbetrag|endsumme|summe|gesamt|total|grand\s*total|amount\s*due|betrag|to\s*pay|tổng|jumlah|toplam|ยอดรวม|รวม)/i;
  var SKIP_WORDS = /(zwischensumme|sub\s*-?\s*total|mwst|ust\.?|vat|tax|netto|steuer|rückgeld|rueckgeld|change|gegeben|erhalten|tendered|trinkgeld|tip|rabatt|discount|pfand|punkte|bonus|kartenzahlung\s*nr|ta-nr|tse|terminal)/i;

  // Beträge in einer Zeile: "12,50" "1.234,56" "1,234.56" "350" (bei Währungen ohne Cent)
  function amountsIn(line, allowInt) {
    var out = [];
    var re = /(\d{1,3}(?:[.,' ]\d{3})+(?:[.,]\d{1,2})?|\d+[.,]\d{2}(?!\d)|\d+)/g;
    var m;
    while ((m = re.exec(line))) {
      var raw = m[1];
      var hasDec = /[.,]\d{1,2}$/.test(raw) && !/^\d{1,3}([.,]\d{3})+$/.test(raw);
      if (!hasDec && !allowInt) continue;
      if (!hasDec && raw.length > 9) continue;
      var v = window.TripCashExcel ? window.TripCashExcel.parseAmount(raw.replace(/[' ]/g, "")) : parseFloat(raw.replace(",", "."));
      if (v > 0 && isFinite(v)) out.push(v);
    }
    return out;
  }

  var CUR_HINTS = [
    ["EUR", /€|\beur\b|euro/i], ["THB", /฿|\bthb\b|baht/i], ["USD", /\$|\busd\b/i], ["GBP", /£|\bgbp\b/i],
    ["VND", /₫|\bvnd\b|\bđ\b/i], ["IDR", /\bidr\b|\brp\.?\s?\d/i], ["JPY", /¥|\bjpy\b|円/i], ["CHF", /\bchf\b/i],
    ["TRY", /₺|\btry\b|\btl\b/i], ["INR", /₹|\binr\b/i], ["SGD", /\bsgd\b|s\$/i], ["CZK", /\bkč\b|\bczk\b/i],
    ["PLN", /\bzł\b|\bpln\b/i], ["HUF", /\bhuf\b|\bft\b/i], ["MXN", /\bmxn\b/i], ["AUD", /\baud\b|a\$/i]
  ];
  var NO_CENTS = { THB: 0, VND: 1, IDR: 1, JPY: 1, KRW: 1, HUF: 1 };

  function detectCurrency(text) {
    var best = null, bestN = 0;
    CUR_HINTS.forEach(function (h) {
      var re = new RegExp(h[1].source, "gi");
      var n = (text.match(re) || []).length;
      if (n > bestN) { bestN = n; best = h[0]; }
    });
    return best;
  }

  function detectDate(text) {
    var today = new Date();
    var cands = [];
    var re = /(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})|(\d{4})-(\d{2})-(\d{2})/g, m;
    while ((m = re.exec(text))) {
      var y, mo, d;
      if (m[4]) { y = +m[4]; mo = +m[5]; d = +m[6]; }
      else { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
      if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      var dt = new Date(y, mo - 1, d, 12);
      var diff = (today - dt) / 86400000;
      if (diff < -1 || diff > 800) continue;
      cands.push(y + "-" + (mo < 10 ? "0" : "") + mo + "-" + (d < 10 ? "0" : "") + d);
    }
    return cands[0] || null;
  }

  var NOT_MERCHANT = /(rechnung|beleg|kassenbon|quittung|receipt|invoice|tax|kasse|bon\b|datum|date|uhrzeit|tel|fax|www|http|ust|steuer|filiale|^\W*$)/i;

  function detectMerchant(lines) {
    for (var i = 0; i < Math.min(lines.length, 6); i++) {
      var l = lines[i].replace(/[^\p{L}\p{N}&'.\- ]/gu, " ").replace(/\s+/g, " ").trim();
      var letters = (l.match(/\p{L}/gu) || []).length;
      if (letters < 3 || letters < l.length * 0.5 || NOT_MERCHANT.test(l)) continue;
      if (l === l.toUpperCase()) l = l.toLowerCase().replace(/(^|[\s\-\d])\p{L}/gu, function (c) { return c.toUpperCase(); });
      return l.slice(0, 40);
    }
    return "";
  }

  function parseReceipt(text) {
    var lines = String(text || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var currency = detectCurrency(text);
    var allowInt = !!(currency && NO_CENTS[currency] !== undefined);

    // 1) Zeilen mit "Summe/Total" (die letzte zählt), ohne Zwischensumme/MwSt.
    var total = null, how = "";
    for (var i = lines.length - 1; i >= 0; i--) {
      var l = lines[i];
      if (!TOTAL_WORDS.test(l) || SKIP_WORDS.test(l)) continue;
      var a = amountsIn(l, allowInt);
      if (!a.length && lines[i + 1] && !TOTAL_WORDS.test(lines[i + 1])) a = amountsIn(lines[i + 1], allowInt); // Betrag in der Folgezeile
      if (a.length) { total = a[a.length - 1]; how = "total"; break; }
    }
    // 2) sonst: größter plausibler Betrag
    if (total == null) {
      var all = [];
      lines.forEach(function (l) { if (!SKIP_WORDS.test(l) && !/\d{1,2}[.:]\d{2}[.:]\d{2}|\d{1,2}\.\d{1,2}\.\d{2,4}/.test(l)) all = all.concat(amountsIn(l, allowInt)); });
      if (all.length) { total = Math.max.apply(null, all); how = "max"; }
    }
    var merchant = detectMerchant(lines);
    var guess = window.TripCashExcel ? window.TripCashExcel.guessCategory : function () { return null; };
    var textForCat = lines.slice(0, 12).join(" ").replace(/\b(bar|cash|bargeld)\b/gi, " ");
    var category = guess(merchant) || guess(textForCat) || null;
    return { amount: total, how: how, currency: currency, date: detectDate(text), merchant: merchant, category: category, text: text };
  }

  function scan(file, onProgress) {
    progressCb = onProgress || null;
    return Promise.all([getWorker(), prepareImage(file)]).then(function (res) {
      var worker = res[0], canvas = res[1];
      return worker.recognize(canvas);
    }).then(function (r) {
      progressCb = null;
      return parseReceipt(r && r.data ? r.data.text : "");
    }, function (e) { progressCb = null; throw e; });
  }

  // Scanner-Dateien vorab laden (für offline), ohne zu scannen
  var OCR_FILES = ["tesseract.min.js", "worker.min.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-lstm.wasm.js", "deu.traineddata.gz", "eng.traineddata.gz"];
  function prepare(onProgress) {
    progressCb = onProgress || null;
    // Alle Dateien explizit in den Offline-Cache legen (auch die Variante ohne SIMD)
    var pre = (window.caches ? caches.open("tripcash-ocr-v1").then(function (c) {
      return Promise.all(OCR_FILES.map(function (f) {
        return c.match(OCR + f).then(function (hit) { return hit || c.add(OCR + f); });
      }));
    }) : Promise.resolve()).catch(function () {});
    return Promise.all([pre, getWorker()]).then(function () { progressCb = null; return true; });
  }

  window.TripCashScan = {
    scan: scan,
    prepare: prepare,
    isLoaded: function () { return !!workerPromise; },
    parseReceipt: parseReceipt
  };
})();
