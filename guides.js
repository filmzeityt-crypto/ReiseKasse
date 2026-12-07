/* TripCash — Bild-Anleitungen in der App (v74).
   Drei Anleitungen mit gezeichneten Handy-Bildchen: „Heute“ als Widget, Umzug zu Chrome
   (Verknüpfungen per langem Drücken) und Polarsteps-Export. Erkennt Samsung Internet vs. Chrome
   und zeigt den passenden Weg zuerst. Zweisprachig, hell und dunkel. */

(function () {
  "use strict";
  var R = window.Reisekasse;
  function K() { return window.TripCashKit; }
  function en() { return K().isEn(); }
  function L(de, e) { return en() ? e : de; }
  var URL = "filmzeityt-crypto.github.io/ReiseKasse";

  var ua = navigator.userAgent || "";
  var browser = /SamsungBrowser/i.test(ua) ? "samsung" : /EdgA|OPR|Firefox|FxiOS/i.test(ua) ? "other" : /Chrome\//.test(ua) ? "chrome" : "other";
  function standalone() { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { return false; } }

  /* ---------- Bausteine für die Handy-Bildchen ---------- */
  function phone(inner, cls) { return '<div class="ag-ph' + (cls ? " " + cls : "") + '"><div class="ag-scr">' + inner + "</div></div>"; }
  function app(c, name, ring, img) {
    return '<div class="ag-app">' + (img ? '<img src="' + img + '" alt="" />' : '<i style="background:' + c + '"></i>') + (ring ? '<b class="ag-ring"></b>' : "") + "<span>" + name + "</span></div>";
  }
  function home(ring, extra) {
    return '<div class="ag-home"><div class="ag-grid">' + app("#34a853", L("Telefon", "Phone")) + app("#25d366", "WhatsApp") + app("#ea4335", L("Kamera", "Camera")) + app("#fbbc04", L("Galerie", "Gallery")) +
      app("", "TripCash", ring, "icon-192.png") + app("#1db954", "Polarsteps") + app("#4285f4", "Maps") + app("#888", L("Einstell.", "Settings")) + "</div>" + (extra || "") + (ring ? '<span class="ag-finger" style="left:12%;top:50%">👆</span>' : "") + "</div>";
  }
  function row(t, hi, right) { return '<div class="ag-row' + (hi ? " hi" : "") + '">' + t + (right != null ? "<span>" + right + "</span>" : "") + "</div>"; }
  function page(title, rows, bar) { return (bar ? '<div class="ag-bar"><span class="ag-url">' + bar + "</span></div>" : "") + '<div class="ag-page"><b>' + title + "</b>" + rows + "</div>"; }
  function step(n, text, small, pic) {
    return '<div class="ag-step"><div class="ag-num">' + n + '</div><div class="ag-txt">' + text + (small ? "<small>" + small + "</small>" : "") + "</div>" + (pic ? '<div class="ag-pic">' + pic + "</div>" : "") + "</div>";
  }
  function head(t, sub) { return '<div class="ag-h"><b>' + t + "</b>" + (sub ? "<span>" + sub + "</span>" : "") + "</div>"; }
  function warn(t) { return '<div class="ag-warn">' + t + "</div>"; }
  function note() { return '<p class="ag-note">' + L("Gezeichnete Beispielbilder — auf deinem Handy können Menüs leicht anders aussehen oder heißen.", "Drawn example pictures — menus on your phone may look or be named slightly differently.") + "</p>"; }

  /* ---------- Anleitung 1: „Heute“ als Widget (Schalter) ---------- */
  function wgSwitch() {
    var on = !!R.getSettings().startToday;
    return head(L("Weg A · Der Schalter", "Way A · The switch"), L("Klappt in jedem Browser — empfohlen, 30 Sekunden", "Works in every browser — recommended, 30 seconds")) +
      step(1, L("<b>TripCash öffnen</b> wie immer — über das TripCash-Icon (heller Kasten mit gelbem Anhänger „TC“).", "<b>Open TripCash</b> as usual — via the TripCash icon (light tile with a yellow “TC” tag)."), "", phone(home(true))) +
      step(2, L("Oben in der Übersicht auf <b>„Heute ⚡“</b> tippen (unter der großen Summe, links).", "At the top of the overview tap <b>“Today ⚡”</b> (below the big total, on the left)."), "",
        phone('<div class="ag-ov"><small>' + L("Ausgegeben", "Spent") + '</small><b>8.655 €</b><div class="ag-stats"><div class="hi"><em>' + L("Heute", "Today") + ' ⚡</em>12 €</div><div><em>Ø</em>46 €</div><div><em>' + L("Tage", "Days") + "</em>190</div></div></div>" + '<span class="ag-finger" style="left:14%;top:30%">👆</span>')) +
      step(3, L("Zum <b>gelb umrandeten Kasten</b> scrollen und den Schalter <b>„Beim Öffnen direkt ‚Heute‘ zeigen“</b> einschalten.", "Scroll to the <b>yellow-framed box</b> and switch on <b>“Open straight to ‘Today’”</b>."),
        on ? L("✓ Ist bei dir schon an.", "✓ Already on for you.") : "",
        phone('<div class="ag-wg"><div class="ag-wt"><small>' + L("Heute ausgegeben", "Spent today") + "</small><b>12,00 €</b></div>" + '<div class="ag-acts"><div>＋</div><div>⛽</div><div>🚗</div></div><div class="ag-sw hi">⚡ ' + L("Beim Öffnen direkt „Heute“", "Open straight to “Today”") + '<i class="on"></i></div></div>')) +
      step(4, L("<b>Fertig!</b> Ab jetzt öffnet das TripCash-Icon direkt „Heute“ — dein Widget.", "<b>Done!</b> From now on the TripCash icon opens “Today” right away — your widget."),
        L("Zur normalen App: ‹ oben links oder die Zurück-Taste vom Handy.", "To the normal app: ‹ top left or your phone's back button.")) +
      '<button class="btn' + (on ? " ghost" : "") + ' ag-cta" data-a="toggle-start-today">' + (on ? "✓ " + L("Schalter ist an — ausschalten?", "Switch is on — turn off?") : "⚡ " + L("Jetzt direkt einschalten", "Switch it on now")) + "</button>";
  }
  /* ---------- Anleitung 2: Chrome + langes Drücken ---------- */
  function chromeWay(moving, ch) {
    var h = head(L("Weg " + ch + " · Extra-Icons per langem Drücken", "Way " + ch + " · Extra icons via long-press"), L("Geht nur, wenn TripCash über Chrome installiert ist", "Only works if TripCash is installed via Chrome"));
    var n = 1;
    if (moving) {
      h += step(n++, L("<b>Sicherung machen</b> in der App, die du jetzt benutzt: <b>Mehr → Sicherung → „Sicherung an mich schicken“</b> und die Datei speichern.", "<b>Make a backup</b> in the app you use now: <b>More → Backup → “Send backup to me”</b> and save the file."),
        L("Deine Daten liegen in Samsung Internet. Die Chrome-App startet leer — mit der Sicherung holst du alles rüber.", "Your data lives in Samsung Internet. The Chrome app starts empty — the backup brings everything across."),
        phone(page(L("Mehr", "More"), row(L("Excel & Bericht", "Excel & report"), false, "›") + row("🛡️ " + L("Sicherung an mich schicken", "Send backup to me"), true) + row(L("Sicherung wiederherstellen", "Restore backup"))))) +
      '<button class="btn sm ghost ag-cta" data-a="backup">🛡️ ' + L("Sicherung jetzt machen", "Make the backup now") + "</button>";
      h += step(n++, L("<b>Chrome</b> öffnen (rund, rot-gelb-grün) und eingeben:<br><b>" + URL + "</b>", "Open <b>Chrome</b> (round, red-yellow-green) and type:<br><b>" + URL + "</b>"), "",
        phone(page("TripCash", "", URL)));
      h += step(n++, L("Oben rechts <b>⋮</b> → <b>„App installieren“</b> (oder „Zum Startbildschirm hinzufügen“ → „Installieren“).", "Top right <b>⋮</b> → <b>“Install app”</b> (or “Add to Home screen” → “Install”)."), "",
        phone(page("", "", URL) + '<div class="ag-menu"><div>' + L("Neuer Tab", "New tab") + "</div><div>" + L("Verlauf", "History") + '</div><div class="hi">📲 ' + L("App installieren", "Install app") + "</div><div>" + L("Einstellungen", "Settings") + "</div></div>"));
      h += step(n++, L("Die neue App öffnen, eine Reise anlegen (Name egal) → <b>Mehr → Sicherung → „Sicherung wiederherstellen“</b> → Datei aus Schritt 1.", "Open the new app, create a trip (any name) → <b>More → Backup → “Restore backup”</b> → the file from step 1."),
        L("Erst wenn alles da ist, das alte Samsung-Icon löschen. Danach nur noch die Chrome-App benutzen.", "Only delete the old Samsung icon once everything is there. From then on, only use the Chrome app."),
        phone(page(L("Mehr → Sicherung", "More → Backup"), row("🛡️ " + L("Sicherung an mich schicken", "Send backup to me")) + row("📂 " + L("Sicherung wiederherstellen", "Restore backup"), true))));
    }
    h += step(n++, L("Auf dem Startbildschirm das <b>TripCash-Icon 1 Sekunde gedrückt halten</b> (nicht nur antippen).", "On the home screen <b>hold the TripCash icon for 1 second</b> (don't just tap)."), "", phone(home(true)));
    h += step(n++, L("Ein Menü klappt auf: <b>Heute</b>, <b>+ Ausgabe</b>, <b>Kilometer</b>. Antippen = direkt dorthin.", "A menu pops up: <b>Today</b>, <b>+ Expense</b>, <b>Odometer</b>. Tap = go straight there."), "",
      phone('<div class="ag-home dim"></div><div class="ag-pop"><div class="hi"><img src="icons/sc-today.png" alt="" />' + L("Heute", "Today") + '</div><div><img src="icons/sc-add.png" alt="" />+ ' + L("Ausgabe", "Expense") + '</div><div><img src="icons/sc-km.png" alt="" />' + L("Kilometer", "Odometer") + "</div></div>"));
    h += step(n++, L("Einen Eintrag <b>festhalten und auf einen freien Platz ziehen</b> — schon hast du ein eigenes Icon.", "<b>Hold an entry and drag it</b> onto a free spot — now it's its own icon."), "",
      phone(home(false, '<div class="ag-drag"><div><img src="icons/sc-today.png" alt="" /><span>' + L("Heute", "Today") + '</span></div><div><img src="icons/sc-km.png" alt="" /><span>' + L("Kilometer", "Odometer") + "</span></div></div>")));
    h += warn(L("<b>Kein Menü beim langen Drücken?</b> Chrome kennt die Verknüpfungen erst nach einem App-Update. In Chrome oben <b>about://webapks</b> eintippen → bei TripCash auf <b>„Update“</b> → ein paar Minuten warten → nochmal versuchen.",
      "<b>No menu on long-press?</b> Chrome only knows the shortcuts after an app update. Type <b>about://webapks</b> in Chrome's address bar → tap <b>“Update”</b> next to TripCash → wait a few minutes → try again."));
    return h;
  }
  /* ---------- Weg C: Extra-Icons direkt mit Samsung Internet ---------- */
  function samsungIcons(ch) {
    return head(L("Weg " + ch + " · Extra-Icons mit Samsung Internet", "Way " + ch + " · Extra icons with Samsung Internet"), L("Ohne Umzug — zum Ausprobieren", "No moving — worth a try")) +
      step(1, L("In <b>Samsung Internet</b> öffnen:<br><b>" + URL + "/index.html?go=km</b>", "In <b>Samsung Internet</b> open:<br><b>" + URL + "/index.html?go=km</b>"),
        L("Andere Icons: Ende austauschen — <b>?go=widget</b> = Heute · <b>?go=fuel</b> = Tanken · <b>?go=add</b> = + Ausgabe", "Other icons: swap the end — <b>?go=widget</b> = Today · <b>?go=fuel</b> = Fuel · <b>?go=add</b> = + Expense"),
        phone(page(L("Kilometer", "Odometer"), row("215.200 km"), "…?go=km") + '<div class="ag-sbar"><span>‹ ›</span><span>⌂</span><span class="hi">≡</span></div>')) +
      step(2, L("Unten rechts <b>Menü ≡</b> → <b>„Seite hinzufügen zu“</b> → <b>„Startbildschirm“</b>.", "Bottom right <b>menu ≡</b> → <b>“Add page to”</b> → <b>“Home screen”</b>."), "",
        phone('<div class="ag-home dim"></div><div class="ag-pop" style="top:auto;bottom:34px"><div>🔖 ' + L("Lesezeichen", "Bookmarks") + '</div><div class="hi">➕ ' + L("Seite hinzufügen zu …", "Add page to …") + "</div><div>📱 " + L("Startbildschirm", "Home screen") + "</div></div>" + '<div class="ag-sbar"><span>‹ ›</span><span>⌂</span><span>≡</span></div>')) +
      step(3, L("Fertig — ein eigenes Icon, das direkt zur km-Eingabe springt. Für „Heute“ und „Tanken“ wiederholen.", "Done — its own icon that jumps straight to the odometer. Repeat for “Today” and “Fuel”."), "");
  }
  function widgetGuide() {
    var h = "";
    if (browser === "samsung") h += '<div class="ag-info">🌐 ' + L("Du nutzt <b>Samsung Internet</b>. Dort gibt's kein Menü beim langen Drücken — nimm Weg A (oder B). Weg C geht nur nach einem Umzug zu Chrome.", "You're using <b>Samsung Internet</b>. There's no long-press menu there — use way A (or B). Way C needs a move to Chrome first.") + "</div>";
    else if (browser === "chrome") h += '<div class="ag-info">🌐 ' + L("Du nutzt <b>Chrome</b>" + (standalone() ? " als installierte App" : "") + " — Weg A und Weg B klappen beide.", "You're using <b>Chrome</b>" + (standalone() ? " as an installed app" : "") + " — ways A and B both work.") + "</div>";
    h += wgSwitch();
    if (browser === "samsung") h += samsungIcons("B") + chromeWay(true, "C");
    else if (browser === "chrome") h += chromeWay(!standalone(), "B");
    else h += chromeWay(true, "B") + samsungIcons("C");
    h += warn(L("<b>Wo liegen meine Daten?</b> Kurzer Test: <b>Chrome</b> öffnen und <b>" + URL + "</b> eingeben. Sind deine Reisen da, nutzt du Chrome. Ist es leer, liegen sie in Samsung Internet.",
      "<b>Where's my data?</b> Quick test: open <b>Chrome</b> and type <b>" + URL + "</b>. If your trips are there, you're on Chrome. If it's empty, they're in Samsung Internet."));
    return h + note();
  }
  /* ---------- Anleitung 3: Polarsteps-Export ---------- */
  function polarGuide() {
    var h = head(L("Polarsteps-Export holen", "Get your Polarsteps export"), L("Einmal ~5 Minuten, dann auf eine Mail warten", "About 5 minutes once, then wait for an email"));
    h += step(1, L("Die <b>Polarsteps-App</b> öffnen und unten auf dein <b>Profil</b> tippen.", "Open the <b>Polarsteps app</b> and tap your <b>profile</b> at the bottom."), "",
      phone('<div class="ag-page"><b>Polarsteps</b><div class="ag-mapph"></div></div><div class="ag-sbar"><span>🌍</span><span>🔍</span><span class="hi">👤</span></div>'));
    h += step(2, L("Oben das <b>Zahnrad ⚙️</b> (Settings) → <b>„Account“</b>.", "Tap the <b>gear ⚙️</b> (Settings) at the top → <b>“Account”</b>."), L("Kann je nach Version „Konto“ heißen.", "May be called “Konto” depending on version."),
      phone(page("Settings", row("Account", true, "›") + row("Notifications", false, "›") + row("Units", false, "›"))));
    h += step(3, L("Ganz nach unten → <b>„Download my data“</b> → bestätigen (evtl. Passwort).", "Scroll to the bottom → <b>“Download my data”</b> → confirm (maybe password)."),
      L("Auf der Website: polarsteps.com → oben rechts dein Name → „Account settings“ → „Privacy“ → „Download a copy of your data“ → „Start My Archive“.", "On the website: polarsteps.com → your name top right → “Account settings” → “Privacy” → “Download a copy of your data” → “Start My Archive”."),
      phone(page("Account", row("E-Mail", false, "›") + row("Privacy", false, "›") + row("⬇️ Download my data", true, "›") + row('<span style="color:#c62828">Delete account</span>'))));
    h += step(4, L("<b>Auf eine Mail warten</b> (Stunden bis 1–3 Tage, auch im Spam schauen). Den Link antippen → eine <b>ZIP</b> landet in „Downloads“.", "<b>Wait for an email</b> (hours up to 1–3 days, check spam too). Tap the link → a <b>ZIP</b> lands in “Downloads”."),
      L("Der Link gilt nur ein paar Tage.", "The link only works for a few days."),
      phone(page("✉️ Polarsteps", '<div class="ag-mailbtn">⬇️ Download</div><small class="ag-sm">→ polarsteps-data.zip</small>')));
    h += step(5, L("Hier in TripCash: <b>Mehr → „Polarsteps importieren“ → „Datei wählen“</b> → die ZIP antippen.", "Here in TripCash: <b>More → “Import Polarsteps” → “Choose file”</b> → tap the ZIP."), "",
      phone(page(L("Mehr", "More"), row(L("Aus Excel importieren", "Import from Excel"), false, "›") + row("🧭 " + L("Polarsteps importieren", "Import Polarsteps"), true, "›") + row(L("Karte", "Map"), false, "›"))));
    h += '<button class="btn ag-cta" data-a="polar-open">🧭 ' + L("Zum Polarsteps-Import", "Go to Polarsteps import") + "</button>";
    h += warn(L("<b>ZIP zu groß / Fehler?</b> In „Eigene Dateien“ die ZIP antippen → <b>Entpacken</b> → Ordner <b>trip → (deine Reise)</b> → nur <b>trip.json</b> und <b>locations.json</b> wählen.",
      "<b>ZIP too big / error?</b> In “My Files” tap the ZIP → <b>Extract</b> → folder <b>trip → (your trip)</b> → pick only <b>trip.json</b> and <b>locations.json</b>."));
    return h + note();
  }

  var GUIDES = {
    widget: function () { return { title: L("„Heute“ als Widget", "“Today” as a widget"), body: widgetGuide() }; },
    polar: function () { return { title: L("Polarsteps-Export", "Polarsteps export"), body: polarGuide() }; }
  };
  function list() {
    return '<div class="group">' +
      '<button class="item" data-a="guide" data-v="widget"><span class="ic">⚡</span><span class="grow">' + L("„Heute“ als Widget & Extra-Icons", "“Today” as a widget & extra icons") + "<small>" + L("Schalter, langes Drücken, Umzug zu Chrome", "Switch, long-press, moving to Chrome") + "</small></span>" + K().icon("chev", 18) + "</button>" +
      '<button class="item" data-a="guide" data-v="polar"><span class="ic">🧭</span><span class="grow">' + L("Polarsteps-Export holen", "Get your Polarsteps export") + "<small>" + L("Wo es den Download gibt und wie er in TripCash kommt", "Where to download it and how to get it into TripCash") + "</small></span>" + K().icon("chev", 18) + "</button></div>";
  }

  window.TripCashGuides = {
    browser: browser,
    render: function (name) {
      if (!name || !GUIDES[name]) return { title: L("Anleitungen", "Guides"), body: '<div translate="no">' + list() + "</div>" };
      var g = GUIDES[name]();
      return { title: g.title, body: '<div class="ag" translate="no">' + g.body + "</div>" };
    }
  };
})();
