/* TripCash — Sprache (Deutsch / English).
   Die Oberfläche ist auf Deutsch geschrieben. Ist Englisch aktiv, übersetzt
   dieses Modul alle sichtbaren Texte, sobald sie im Dokument erscheinen
   (MutationObserver) — auch Popups, Hinweise und Fortschrittsanzeigen.
   Eigene Texte (Beschreibung, Ort, Reisename …) tragen translate="no" und
   bleiben unverändert. Zahlen- und Datumsformate stellt der übrige Code um. */

(function () {
  "use strict";

  // Ganze Texte/Phrasen (längste zuerst angewendet). Wortgrenzen werden beachtet.
  var EN = {
    // ---- Navigation & Kopf
    "Übersicht": "Overview", "Liste": "List", "Statistik": "Stats", "Mehr": "More",
    "Alle Einträge": "All entries", "Reise & Einstellungen": "Trip & settings",
    "Alle Reisen": "All trips", "Deine Reisen": "Your trips", "Deine Reisekosten im Griff": "Your travel costs, sorted",
    "deine Reisekosten, offline": "your travel costs, offline", "Hi": "Hi",
    "Ausgegeben": "Spent", "Heute": "Today", "Ø pro Tag": "Avg per day", "⌀ pro Tag": "Avg per day",
    "Reisetag": "Trip day", "Tage": "days", "Tag": "day",
    "noch": "left", "drüber": "over", "Pro Tag bis": "Per day until",
    "+ Budget festlegen": "+ Set budget", "% von": "% of",

    // ---- Startseite
    "Noch keine Reise": "No trips yet", "Leg eine an — oder übernimm deine Excel-Tabelle.": "Create one — or import your Excel sheet.",
    "Neue Reise": "New trip", "Reise aus Excel übernehmen": "Import trip from Excel",
    "Währungsrechner": "Currency converter", "Profil, Darstellung & Sicherung": "Profile, appearance & backup",
    "Zeit für eine Sicherung": "Time for a backup", ". Deine Daten liegen nur auf diesem Handy.": ". Your data only lives on this phone.",
    "Jetzt sichern": "Back up now", "Reisen im Vergleich": "Trips compared",
    "Achtung: Die Reisen haben unterschiedliche Hauswährungen.": "Note: these trips use different home currencies.",
    "Eintrag": "entry", "Einträge": "entries", "% vom Budget": "% of budget",

    // ---- Übersicht
    "Bon scannen": "Scan receipt", "Bargeld": "Cash", "Umrechner": "Converter", "Karte": "Map",
    "Im Geldbeutel": "In your wallet", "+ Abhebung": "+ Withdrawal", "von": "of",
    "Heute noch nichts eingetragen. Tipp unten auf das gelbe +.": "Nothing logged today. Tap the yellow + below.",
    "Wofür": "Spent on", "Zuletzt": "Recent", "Alle anzeigen": "Show all",
    "Letzte 7 Tage": "Last 7 days", "Als Bild teilen": "Share as image",
    "% zur Woche davor": "% vs. previous week", "pro Tag · am meisten für": "per day · most on",
    "Offen mit anderen": "Open balances", "schuldet dir": "owes you", "Du schuldest": "You owe", "Ausgeglichen": "Settled",
    "Los geht’s": "Let’s go",
    "Trag deine erste Ausgabe ein — Betrag tippen, Kategorie antippen, fertig.": "Log your first expense — type the amount, tap a category, done.",
    "Erste Ausgabe eintragen": "Log first expense", "Kassenbon scannen": "Scan receipt",
    "Aus Excel importieren": "Import from Excel", "Karte ansehen": "View map",
    "(Restbudget ÷ Resttage)": "(budget left ÷ days left)", "Tageslimit": "daily limit",
    "in den Geldbeutel": "into your wallet", "Bargeld abgehoben": "Cash withdrawn",
    "dein Teil": "your share", "bar": "cash", "erstattet": "refunded", "vorab": "prepaid", "mit": "with",
    "Nacht": "Night",

    // ---- Kategorien & Unterkategorien
    "Essen": "Food", "Transport": "Transport", "Freizeit": "Activities", "Unterkunft": "Stay",
    "Einkauf": "Shopping", "Sonstiges": "Other",
    "Supermarkt": "Groceries", "Café": "Café", "Restaurant": "Restaurant", "Takeaway": "Takeaway",
    "Getränke": "Drinks", "Snacks": "Snacks", "Sprit": "Fuel", "Mietwagen/Camper": "Car/camper rental",
    "Bus": "Bus", "Fähre": "Ferry", "Flug": "Flight", "Parken/Maut": "Parking/tolls", "Taxi/Uber": "Taxi/Uber",
    "Tour": "Tour", "Eintritt": "Admission", "Aktivität": "Activity", "Ausgehen": "Going out",
    "Hostel": "Hostel", "Camping": "Camping", "Motel/Hotel": "Motel/hotel", "Airbnb": "Airbnb",
    "Kleidung": "Clothing", "Ausrüstung": "Gear", "Apotheke": "Pharmacy", "SIM/Handy": "SIM/phone",
    "Souvenirs": "Souvenirs", "Gebühren": "Fees", "Wäsche": "Laundry", "Versicherung": "Insurance",
    "Visum": "Visa", "Trinkgeld": "Tips",

    // ---- Liste
    "Suchen — Ort, Beschreibung, Betrag": "Search — place, description, amount",
    "Alle": "All", "Bar bezahlt": "Paid in cash", "Treffer": "results",
    "Nichts gefunden": "Nothing found", "Noch leer": "Nothing yet", "Keine Einträge mit „": "No entries matching “", "“.": "”.",
    "In dieser Kategorie gibt es noch keine Einträge.": "No entries in this category yet.",
    "Tipp auf das gelbe + und trag die erste Ausgabe ein.": "Tap the yellow + and log your first expense.",
    "▲ über / ▼ unter deinem Schnitt von": "▲ above / ▼ below your average of", "pro Tag": "per day",
    "über dem Tagesschnitt": "above daily average", "unter dem Tagesschnitt": "below daily average", "dem Tagesschnitt": "daily average",
    "Montag": "Monday", "Dienstag": "Tuesday", "Mittwoch": "Wednesday", "Donnerstag": "Thursday",
    "Freitag": "Friday", "Samstag": "Saturday", "Sonntag": "Sunday",

    // ---- Schnell-Eintrag
    "Neue Ausgabe": "New expense", "Eintrag bearbeiten": "Edit entry", "Abhebung bearbeiten": "Edit withdrawal",
    "Speichern": "Save", "Änderungen speichern": "Save changes", "Abhebung speichern": "Save withdrawal",
    "Details": "Details", "Bar": "Cash", "Andere …": "Other …", "Löschen": "Delete", "Wirklich löschen?": "Really delete?",
    "Beschreibung": "Description", "Notiz": "Note", "Datum": "Date", "Ort": "Place", "Anreise": "Check-in", "Abreise": "Check-out",
    "z. B. Pad Thai am Nachtmarkt": "e.g. fish & chips at the harbour", "z. B. Automat Flughafen": "e.g. airport ATM",
    "z. B. Queenstown": "e.g. Queenstown",
    "Über mehrere Tage verteilen": "Spread over several days", "(z. B. Mietwagen, Camper, SIM)": "(e.g. rental car, camper, SIM)",
    "Leer lassen = einmalige Ausgabe am Datum oben.": "Leave empty = one-off expense on the date above.",
    "Abreise eintragen, dann wird der Betrag auf die Nächte verteilt.": "Enter check-out and the amount is split across the nights.",
    "Nächte": "nights", "pro Nacht": "per night",
    "Laut Bank abgebucht (": "Charged by your bank (", ", optional)": ", optional)", "z. B. 32,17": "e.g. 32.17",
    "Wer zahlt am Ende?": "Who pays in the end?", "Ich selbst": "Me", "Wird erstattet": "Gets refunded",
    "Geteilt mit (optional)": "Shared with (optional)", "Name, z. B. Tom": "Name, e.g. Tom",
    "Halbe-halbe": "50/50", "Mein Teil ⅓": "My share ⅓", "Mein Teil ¼": "My share ¼",
    "Ich habe bezahlt": "I paid", "Die andere Person": "They paid",
    "Fixkosten vor der Reise?": "Paid before the trip?", "Unterwegs": "During the trip", "Vorab (Flug, Versicherung)": "Before (flight, insurance)",
    "Vorab-Kosten zählen zur Summe, verfälschen aber nicht deinen Tagesschnitt.": "Prepaid costs count towards the total but don’t skew your daily average.",
    "Als Favorit merken?": "Save as favourite?", "Nein": "No", "Ja — beim nächsten Mal 1 Tipp": "Yes — one tap next time",
    "Fotos & Belege": "Photos & receipts", "Foto hinzufügen": "Add photo",
    "Tipp aufs Pin-Symbol, um den Ort auf der Karte zu setzen.": "Tap the pin to set the place on the map.",
    "Auf der Karte gesetzt ✓": "Set on the map ✓",
    "laut Bank": "per bank", "inkl.": "incl.", "% Kartengebühr": "% card fee",
    "Kurs nie aktualisiert": "rate never updated", "Kurs": "Rate", "Tage alt": "days old",
    "Gespeichert:": "Saved:", "Geändert:": "Changed:", "Gespeichert": "Saved", "Gelöscht": "Deleted", "Rückgängig": "Undo",

    // ---- Scanner
    "Scanner wird vorbereitet …": "Preparing scanner …",
    "Beim ersten Mal werden ca. 7 MB geladen, danach geht’s offline.": "The first time it downloads about 7 MB, then it works offline.",
    "Bon wird gelesen …": "Reading receipt …", "Erkannt:": "Found:", "Summe": "Total",
    "Kurz prüfen, dann speichern. Der Bon hängt als Foto am Eintrag.": "Quick check, then save. The receipt is attached as a photo.",
    "Summe nicht gefunden — bitte Betrag eintippen. Das Foto ist trotzdem angehängt.": "Total not found — please type the amount. The photo is still attached.",
    "Der Scanner muss einmal mit Internet geladen werden (Mehr → Bon-Scanner). Betrag bitte eintippen.": "The scanner needs to be downloaded once with internet (More → Receipt scanner). Please type the amount.",
    "Bon konnte nicht gelesen werden. Betrag bitte eintippen.": "Couldn’t read the receipt. Please type the amount.",
    "Scanner nicht verfügbar.": "Scanner not available.",
    "Bon-Scanner": "Receipt scanner", "Bereit — funktioniert offline": "Ready — works offline",
    "Englische Bons (Neuseeland) · einmalig ca. 7 MB laden, dann offline": "English receipts (New Zealand) · one-time ~7 MB download, then offline",
    "Wird geladen …": "Downloading …", "Laden fehlgeschlagen — bitte mit Internet nochmal": "Download failed — try again with internet",
    "Diese Reise kennt": "This trip doesn’t know",
    "noch nicht. Bitte Währung wählen (oder unter Mehr → Wechselkurse anlegen) und speichern.": "yet. Pick a currency (or add it under More → Exchange rates) and save.",

    // ---- Statistik
    "Mein Geld": "My money", "Inkl. Erstattetem": "Incl. refunded",
    "Gesamt": "Total", "Ausgabe": "expense", "Ausgaben": "expenses", "Median": "median",
    "Teuerster Tag": "Most expensive day", "Günstigster Tag": "Cheapest day", "Größte Ausgabe": "Biggest expense",
    "Ø pro Ausgabe": "Avg per expense", "Tage ohne Ausgaben": "days without spending",
    "Vorab-Fixkosten": "Prepaid costs", "Flug, Versicherung … — nicht im Tagesschnitt": "Flights, insurance … — not in daily average",
    "Unterwegs ausgegeben": "Spent during the trip", "ohne Vorab-Kosten": "excluding prepaid costs",
    "Budget": "Budget", "Noch übrig": "Left", "Über Budget": "Over budget", "Pro Tag möglich": "Available per day",
    "Budget pro Tag": "Budget per day", "Reisetage": "trip days", "Zeitraum fehlt": "No dates set",
    "Trag Start und Ende der Reise ein, dann siehst du hier deinen Budget-Verlauf.": "Add your trip’s start and end dates to see your budget over time.",
    "ausgegeben": "spent", "┅ Plan, um genau im Budget zu landen": "┅ plan to finish exactly on budget",
    "Nach Kategorie": "By category", "Antippen zeigt alle Einträge der Kategorie.": "Tap to see all entries in a category.",
    "Genauer hingeschaut": "A closer look",
    "Unterkategorien wie Sprit, Supermarkt oder Café — beim Eintragen unter der Kategorie wählbar.": "Subcategories like fuel, groceries or café — pick them below the category when logging.",
    "Verlauf pro Tag": "Spending per day",
    "Gelb = teuerster Tag, gestrichelt = dein Schnitt. Balken antippen für Details.": "Yellow = most expensive day, dashed = your average. Tap a bar for details.",
    "Als Tabelle zeigen": "Show as table", "Tabelle ausblenden": "Hide table",
    "Pro Woche": "Per week", "ab": "from", "Nach Wochentag": "By weekday", "Durchschnitt pro Wochentag.": "Average per weekday.",
    "Bar oder Karte": "Cash or card", "% bar": "% cash", "% Karte": "% card",
    "Währungen": "Currencies", "Nach Ort": "By place", "Die größten Ausgaben": "Biggest expenses",
    "Groß öffnen": "Open full screen", "Noch keine Orte": "No places yet", "Einträge mit Ort": "entries with a place",
    "Alle Ausgaben haben einen Ort.": "All expenses have a place.",
    "Ausgaben ohne Ort. Standort automatisch speichern: Mehr → Standort mitspeichern. Nachträglich: Eintrag öffnen → Details → Ort auf Karte wählen.":
      "expenses without a place. Save location automatically: More → Save location. Afterwards: open an entry → Details → pick place on map.",
    "Noch keine Zahlen": "No numbers yet",
    "Sobald du Ausgaben einträgst, siehst du hier, wohin dein Geld geht — pro Tag, Kategorie und Wochentag.": "Once you log expenses, you’ll see where your money goes — per day, category and weekday.",
    "Ausgabe eintragen": "Log expense", "Vorab-Ausgaben": "prepaid expenses", "Flug, Versicherung …": "Flights, insurance …",
    "Noch keine Ausgaben unterwegs": "No expenses during the trip yet",
    "Sobald du unterwegs etwas einträgst, erscheinen hier Tagesverlauf, Wochentage und mehr.": "Once you log something during the trip, daily trends, weekdays and more appear here.",

    // ---- Karte
    "Ort wählen": "Pick place", "Tipp auf die Karte, wo die Ausgabe war": "Tap the map where the expense was",
    "· zum Vergrößern zoomen": "· zoom in for detail", "Ort entfernen": "Remove place", "Übernehmen": "Apply",

    // ---- Mehr
    "Reise bearbeiten": "Edit trip", "kein Zeitraum": "no dates", "ohne Budget": "no budget",
    "Excel & Bericht": "Excel & report", "Als Excel-Datei exportieren": "Export as Excel file",
    "Ausgaben, Kategorien, pro Tag — fertig formatiert": "Expenses, categories, per day — nicely formatted",
    ".xlsx, .xls oder .csv in diese Reise": ".xlsx, .xls or .csv into this trip",
    "Bericht ansehen / als PDF": "View report / save as PDF", "Zum Ausdrucken oder Teilen": "For printing or sharing",
    "Ausgaben auf der Karte — auch zum Vorladen für offline": "Expenses on the map — also to preload for offline",
    "Belege & Fotos": "Receipts & photos", "Foto": "photo", "Fotos": "photos",
    "Geld & Kurse": "Money & rates", "Kurse ansehen & anpassen": "View & edit exchange rates",
    "Kartengebühr im Ausland": "Foreign card fee", "Wird bei Kartenzahlungen in Fremdwährung aufgeschlagen": "Added to card payments in a foreign currency",
    "Schneller eintragen": "Faster logging", "Favoriten": "Favourites",
    "gespeichert — 1 Tipp im Eintragen-Fenster": "saved — one tap in the entry screen",
    "Noch keine — beim Eintragen unter Details merken": "None yet — save one under Details when logging",
    "Standort mitspeichern": "Save location", "Zeigt deine Ausgaben auf der Karte": "Shows your expenses on the map",
    "Teilen": "Share", "Reise in Zahlen als Bild": "Trip in numbers as an image", "Für Instagram, WhatsApp oder die Familie": "For Instagram, WhatsApp or the family",
    "Sicherung": "Backup", "Sicherung wiederherstellen": "Restore backup", "Ersetzt alles auf diesem Gerät": "Replaces everything on this device",
    "Alles liegt nur auf diesem Handy. Sichere ab und zu eine Datei — z. B. in iCloud/Google Drive oder per Mail an dich.": "Everything lives only on this phone. Save a backup file now and then — e.g. to Google Drive or email it to yourself.",
    "Noch nie gesichert": "Never backed up", "Zuletzt gesichert: heute": "Last backup: today", "Zuletzt gesichert: gestern": "Last backup: yesterday",
    "Zuletzt gesichert vor": "Last backup", "Tagen": "days ago",
    "App": "App", "Profil": "Profile", "Name festlegen": "Set name", "PIN-Sperre": "PIN lock",
    "An — App fragt beim Öffnen nach der PIN": "On — the app asks for your PIN when opened", "Aus": "Off",
    "Reise": "trip", "Reisen": "trips", "Diese Reise löschen": "Delete this trip",
    "Nochmal tippen: Reise & alle Einträge löschen": "Tap again: delete trip & all entries",
    "· alles bleibt auf diesem Gerät": "· everything stays on this device",
    "Automatisch": "Automatic", "Hell": "Light", "Dunkel": "Dark",
    "Sprache": "Language",

    // ---- Sheets
    "Name": "Name", "Start": "Start", "Ende": "End", "z. B. Thailand 2027": "e.g. New Zealand 2027",
    "Budget (optional)": "Budget (optional)", "Hauswährung": "Home currency", "z. B. 2.500": "e.g. 2,500",
    "Tageslimit (optional)": "Daily limit (optional)", "leer = Restbudget ÷ Resttage": "empty = budget left ÷ days left",
    "Mit Zeitraum und Budget zeigt dir die Übersicht jeden Tag mit Ampel, wie viel heute noch drin ist.": "With dates and a budget, the overview shows every day — traffic-light style — how much is left for today.",
    "Reise anlegen": "Create trip",
    "Wechselkurse": "Exchange rates", "Aktualisieren": "Update",
    "Mit Internet werden die Kurse automatisch geholt. Offline gelten die zuletzt geladenen.": "Rates update automatically with internet. Offline, the last loaded rates apply.",
    "1 Einheit = X": "1 unit = X", "Neue Währung, z. B. LKR": "New currency, e.g. FJD",
    "Geänderte Kurse gelten für neue Einträge. Bereits gespeicherte Ausgaben behalten ihren Kurs.": "Changed rates apply to new entries. Saved expenses keep their rate.",
    "Kurse noch nie aktualisiert": "Rates never updated", "Kurse heute aktualisiert": "Rates updated today",
    "Kurse konnten nicht geladen werden": "Couldn’t load rates", "Kurse zuletzt am": "Rates last updated", "Offline · alte Kurse aktiv": "Offline · using older rates",
    "Kurse gespeichert": "Rates saved",
    "Betrag": "Amount", "Von": "From", "Nach": "To",
    "Dein Name": "Your name", "z. B. Max": "e.g. Sam", "Darstellung": "Appearance",
    "Profil & App": "Profile & app", "· offline": "· offline",
    "Beim Eintragen unter „Details“ → „Als Favorit merken“. Danach reicht ein Tipp — z. B. für den täglichen Flat White.": "When logging, go to “Details” → “Save as favourite”. After that one tap is enough — e.g. for your daily flat white.",
    "Noch keine Favoriten": "No favourites yet", "Entfernen": "Remove",
    "Noch keine Fotos": "No photos yet", "Scanne einen Bon oder häng beim Eintragen ein Foto an.": "Scan a receipt or attach a photo when logging.",
    "Deine Einträge liegen nur auf diesem Handy. Eine Sicherungsdatei dauert 10 Sekunden — schick sie dir per Mail oder leg sie in iCloud/Google Drive.": "Your entries only live on this phone. A backup takes 10 seconds — email it to yourself or put it in Google Drive.",
    "Später": "Later", "Sicherung erstellt": "Backup created", "Sicherung fehlgeschlagen — bitte nochmal": "Backup failed — please try again",
    "PIN festlegen": "Set PIN", "PIN wiederholen": "Repeat PIN", "PIN ändern oder ausschalten": "Change or turn off PIN",
    "Wähle eine 4-stellige PIN.": "Choose a 4-digit PIN.", "Zur Sicherheit nochmal eingeben.": "Enter it again to confirm.",
    "PIN-Sperre ausschalten": "Turn off PIN lock", "PIN-Sperre ist an": "PIN lock is on", "PIN-Sperre ist aus": "PIN lock is off",
    "Die PINs waren unterschiedlich — nochmal.": "The PINs didn’t match — try again.", "Falsche PIN": "Wrong PIN", "PIN eingeben": "Enter PIN",
    "Schützt vor neugierigen Blicken. Die Daten selbst sind damit nicht verschlüsselt. PIN vergessen? Dann hilft nur App-Daten löschen und eine Sicherung wiederherstellen.":
      "Keeps prying eyes out. Your data itself isn’t encrypted. Forgot your PIN? Then the only way is to clear the app data and restore a backup.",
    "Kartengebühr": "Card fee", "— gilt für neue Einträge": "— applies to new entries", "Keine Kartengebühr": "No card fee",
    "Excel-Datei wird erstellt …": "Creating Excel file …", "Excel-Datei erstellt": "Excel file created", "Export fehlgeschlagen — bitte nochmal": "Export failed — please try again",
    "Bild konnte nicht erstellt werden": "Couldn’t create image", "Reise gelöscht": "Trip deleted", "Mit": "With", "ausgeglichen": "settled",
    "Kurse": "Rates",

    // ---- Import
    "Excel-Import": "Excel import", "Tabelle wird gelesen …": "Reading spreadsheet …",
    "Die Datei konnte nicht gelesen werden.": "Couldn’t read the file.",
    "Die Datei konnte nicht gelesen werden. Ist es eine Excel- oder CSV-Datei?": "Couldn’t read the file. Is it an Excel or CSV file?",
    "Die Tabelle braucht eine Spalte mit dem": "The sheet needs a column with the", "und am besten eine mit dem": "and ideally one with the",
    ". Eine Überschriften-Zeile wie „Datum | Was | Betrag | Währung“ hilft.": ". A header row like “Date | What | Amount | Currency” helps.",
    "Schließen": "Close", "erkannt": "found", "Summe ≈": "Total ≈",
    "übersprungen (Summen, leere Beträge)": "skipped (totals, empty amounts)", "Zeile": "row", "Zeilen": "rows",
    "schon vorhanden — werden nicht doppelt angelegt": "already there — won’t be added twice",
    "Erkannte Spalten": "Detected columns", "Vorschau": "Preview", "… und": "… and", "weitere": "more",
    "Neue Währung:": "New currency:", "— Kurs danach unter Mehr → Wechselkurse prüfen.": "— check its rate under More → Exchange rates afterwards.",
    "Kategorien werden aus der Beschreibung geraten (Hotel → Unterkunft, Taxi → Transport). Jeden Eintrag kannst du danach antippen und ändern.": "Categories are guessed from the description (hotel → stay, taxi → transport). You can tap any entry afterwards to change it.",
    "Name der Reise": "Trip name", "Wird in": "Will be imported into", "übernommen.": ".", "übernehmen": "import",
    "Nichts Neues — schließen": "Nothing new — close", "Ausgaben übernommen": "expenses imported", "— Kurs für": "— check rate for",
    "prüfen": "",
    "Keine Spalte mit Beträgen gefunden.": "No column with amounts found.", "Keine Zeilen mit Datum und Betrag gefunden.": "No rows with date and amount found.",
    "Die Datei ist leer.": "The file is empty.",
    "Das ist keine TripCash-Sicherung.": "This isn’t a TripCash backup.",

    // ---- Onboarding
    "Jede Ausgabe in": "Log every expense in", "drei Sekunden": "three seconds.", "eingetragen.": "",
    "TripCash behält deine Reisekosten im Blick — ohne Internet, ohne Excel-Gefummel.": "TripCash keeps an eye on your travel costs — no internet, no spreadsheet fiddling.",
    "Betrag tippen, Kategorie wählen, fertig": "Type the amount, pick a category, done",
    "Kassenbon abfotografieren — Summe wird erkannt": "Snap a receipt — the total is detected",
    "Statistik pro Tag, Kategorie und Budget": "Stats per day, category and budget",
    "Excel-Tabelle übernehmen und exportieren": "Import and export Excel sheets",
    "Wie heißt du?": "What’s your name?", "Damit dich die App begrüßen kann. Bleibt auf deinem Handy.": "So the app can greet you. Stays on your phone.",
    "Dein Vorname": "Your first name", "Weiter": "Next", "Wohin geht’s?": "Where are you going?",
    "Leg deine erste Reise an. Budget und Zeitraum kannst du später ergänzen.": "Create your first trip. You can add a budget and dates later.",
    "Ich habe eine Excel-Tabelle": "I have an Excel sheet", "Erst mal umschauen": "Just look around first",
    "Meine Reise": "My trip",

    // ---- Bericht & Bild
    "Zurück": "Back", "Als PDF sichern / Drucken": "Save as PDF / print", "Basis": "base",
    "Reisekosten gesamt": "Total travel costs", "Nach Kategorien": "By category", "Alle Einträge ": "All entries ",
    "Noch keine Einträge.": "No entries yet.", "Erstellt mit TripCash ·": "Made with TripCash ·", "bis": "to",
    "überschritten": "exceeded", "Meine Reise in Zahlen": "My trip in numbers", "Ausgabe ": "expense ",
    "· bar": "· cash", "· wird erstattet": "· refunded", "↩ Wird erstattet": "↩ Refunded",
    "Excel-Export": "Excel export",

    // ---- Excel-Datei
    "Kategorie": "Category", "Unterkategorie": "Subcategory", "Währung": "Currency", "Betrag in": "Amount in",
    "Bezahlt mit": "Paid with", "Erstattet": "Refunded", "Vorab": "Prepaid", "Geteilt mit": "Shared with",
    "Mein Anteil in": "My share in", "Kategorien": "Categories", "Anteil": "Share", "Pro Tag": "Per day",
    "Abgehoben": "Withdrawn", "Übrig": "Left", "Ausgaben in": "Expenses in", "ja": "yes",

    // ---- Dialoge
    "Sicherung vom": "Restore backup from", "mit": "with",
    "wiederherstellen?\n\nAlles, was gerade in der App ist, wird ersetzt.": "?\n\nEverything currently in the app will be replaced.",
    "Wiederherstellen fehlgeschlagen — Speicher voll?": "Restore failed — storage full?",

    // ---- Kartenzahlung & Bedienhilfen (Screenreader)
    "Kartenzahlung": "Card", "% Kartenzahlung": "% card",
    "Verteilung nach Kategorien": "Breakdown by category", "Ort auf Karte wählen": "Pick place on map",
    "Ausgaben aufsummiert im Vergleich zum Budget-Plan": "Cumulative spending vs. budget plan",
    "Ausgaben pro Tag": "Spending per day", "Karte groß öffnen": "Open map full screen",
    "Alle Orte zeigen": "Show all places", "Andere Währung": "Other currency", "Foto entfernen": "Remove photo",
    "Herauszoomen": "Zoom out", "Hineinzoomen": "Zoom in", "Kartengebühr in Prozent": "Card fee in percent",
    "Mein Standort": "My location", "Tauschen": "Swap", "Prozent vom Budget verbraucht": "percent of budget used",
    "Prozent bar bezahlt": "percent paid in cash",
    "Was übernehmen?": "What to import?", "Beträge in der Tabelle sind in": "Amounts in the sheet are in",
    "Reisen anlegen": "Create trips", "Eine Reise": "One trip", "Je Land eine": "One per country",
    "Nicht übernommen: Summen, Tagesbilanzen, Einnahmen und leere Tage.": "Not imported: totals, daily balances, income and empty days.",
    "Jede Tageszeile wird je Kategorie zu einer Ausgabe (Tank → Transport/Sprit). Die Anmerkung des Tages hängt an der größten Ausgabe, der Ort kommt aus der Spalte „Ort“.":
      "Each day row becomes one expense per category (Tank → Transport/Fuel). The day’s note goes on the biggest expense, the place comes from the “Ort” column.",
    "Nichts ausgewählt — schließen": "Nothing selected — close", "Reisen angelegt": "trips created", "Weitere Ausgaben": "Other expenses",
    "Tagesausgaben": "Daily expenses", "Extra Ausgaben": "Extra expenses", "Geteilte Ausgaben": "Shared expenses",
    "Besondere Anschaffungen": "Special purchases",
    "Pro Monat": "Per month",
    "Mitteilungen": "Notifications",
    "Extras": "Extras",
    "Kilometerstand (Auto)": "Odometer (car)",
    "Täglich den Tacho eintragen — gefahrene km, Ø pro Tag, Sprit pro km": "Log your odometer daily — km driven, Ø per day, fuel per km",
    "Kilometer": "Kilometres",
    "Noch keine Einträge": "No entries yet",
    "Kilometerstand fehlt": "Odometer reading missing",
    "Umrechner": "Converter",
    "Gefahren": "Driven",
    "Sprit pro km": "Fuel per km",
    "Sprit pro 100 km": "Fuel per 100 km",
    "Tanken als Sprit eintragen": "Log fuel as Fuel",
    "Kilometer öffnen ›": "Open kilometres ›",
    "Ohne Vorab-Kosten.": "Without prepaid costs.",
    "Monat antippen": "Tap a month",
    "Woche antippen": "Tap a week",
    "für Details.": "for details.",
    "Gelber Punkt = teuerster Tag, gestrichelt = dein Schnitt.": "Yellow dot = most expensive day, dashed = your average.",
    "Tag antippen": "Tap a day",
    "zeigt, wofür du das Geld ausgegeben hast.": "to see what you spent the money on.",
    "Tank": "Fuel",
    "Als App installieren": "Install as an app",
    "Eigenes Icon, Vollbild, Daten sicherer": "Own icon, full screen, safer data",
    "Sicherung an mich schicken": "Send backup to me",
    "Tagestabelle wie gewohnt + alle Ausgaben, Kategorien": "Daily sheet as usual + all expenses, categories",
    "Umfrage": "Survey",
    "Danke! Du kannst sie jederzeit nochmal schicken": "Thanks! You can send it again any time",
    "3 Minuten — hilft, TripCash besser zu machen": "3 minutes — helps make TripCash better",
    "Alles ruhig": "All quiet",
    "Hier erscheinen Hinweise zu Budget, Tageslimit und Sicherung — und Nachrichten zu neuen Funktionen.": "Hints about your budget, daily limit and backup show up here — plus news about new features.",
    "Welche Hinweise? Einstellen": "Which hints? Settings",
    "Tageslimit überschritten": "Daily limit exceeded",
    "Budget-Stand (50 / 80 / 100 %)": "Budget used (50 / 80 / 100 %)",
    "Tag ohne Eintrag": "Day without entries",
    "Wochenrückblick": "Weekly review",
    "Erfolge (günstigste Woche)": "Wins (cheapest week)",
    "Alte Wechselkurse": "Old exchange rates",
    "Sicherung fällig": "Backup due",
    "Nachrichten & Tipps": "News & tips",
    "Was ist neu?": "What's new?",
    "Alles klar": "Got it",
    "— alle Neuerungen": "— all changes",
    "Andere Währung …": "Other currency …",
    "Die Zellen sind als": "The cells are formatted as",
    "formatiert, die Reise war aber in": ", but the trip was in",
    ". Bitte prüfen, welche Währung du eingetippt hast.": ". Please check which currency you typed in.",
    "Aufteilen nach Artikeln": "Split by item",
    "Eine Summe": "One total",
    "+ Posten": "+ Item",
    "Artikel": "Item",
    "In mehrere Posten aufteilen": "Split into several items",
    "Oben die Gesamtsumme eintippen.": "Type the total above first.",
    "✓ Posten ergeben genau die Summe": "✓ Items add up to the total",
    "Noch offen:": "Still open:",
    "— wird als eigener Posten in der gewählten Kategorie gespeichert.": "— saved as its own item in the selected category.",
    "Posten sind": "Items are",
    "mehr als die Summe": "more than the total",
    "Posten": "items",
    "Tag über": "day above",
    "Ohne Vorab-Kosten. Angefangene Monate zählen nur bis heute.": "Without prepaid costs. The current month counts up to today.",
    "(Balken gekappt, damit der Rest lesbar bleibt)": "(bar cut off so the rest stays readable)",
    "← Wischen für frühere Tage": "← Swipe for earlier days",
    "Anschaffungen vor Reisebeginn → als Vorab-Kosten (nicht im Tagesschnitt)": "purchases before the trip → prepaid costs (not in daily average)",
    "Mehrere Blätter gefunden — vorausgewählt ist das mit den neuesten Daten. Andere Blätter (z. B. eine frühere Reise) bei Bedarf antippen.": "Several sheets found — the one with the newest data is preselected. Tap other sheets (e.g. an earlier trip) if needed.", "Flüge": "Flights", "Rückerstattung": "Refund", "Ausgaben erkannt": "expenses found", "von 4 Ziffern": "of 4 digits", "Ausgabe eintragen ": "Log expense "
  };

  // Wochentage kurz (nur als ganzer Text-Baustein, z. B. "Mo 28.11.")
  var WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var WDL_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var WD_DE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var WDL_DE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

  var keys = Object.keys(EN).filter(function (k) { return k.trim(); }).sort(function (a, b) { return b.length - a.length; });
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  var RE = null;
  try {
    RE = new RegExp("(?<![\\p{L}\\p{N}])(" + keys.map(escRe).join("|") + ")(?![\\p{L}])", "gu");
  } catch (e) {
    RE = new RegExp("(" + keys.map(escRe).join("|") + ")", "g"); // ältere Browser ohne Lookbehind
  }

  var lang = "de";
  function detect(pref) {
    if (pref === "de" || pref === "en") return pref;
    var nav = (navigator.languages && navigator.languages[0]) || navigator.language || "de";
    return /^de\b/i.test(nav) ? "de" : "en";
  }

  function t(str) {
    if (lang !== "en" || str == null) return str;
    var s = String(str);
    var trimmed = s.trim();
    if (EN.hasOwnProperty(trimmed)) return s.replace(trimmed, EN[trimmed]);
    return s.replace(RE, function (m) { return EN.hasOwnProperty(m) ? EN[m] : m; });
  }

  var ATTRS = ["placeholder", "aria-label", "title", "alt"];
  function skip(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    return !el || !!el.closest("[translate=no], script, style, svg text.raw");
  }
  function translateNode(root) {
    if (lang !== "en" || !root) return;
    if (root.nodeType === 3) {
      if (!skip(root)) { var v = t(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; }
      return;
    }
    if (root.nodeType !== 1 || skip(root)) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue.trim() || skip(n)) continue;
      var nv = t(n.nodeValue);
      if (nv !== n.nodeValue) n.nodeValue = nv;
    }
    var els = [root].concat(Array.prototype.slice.call(root.querySelectorAll("[placeholder],[aria-label],[title],[alt]")));
    els.forEach(function (el) {
      if (skip(el)) return;
      ATTRS.forEach(function (a) {
        if (!el.hasAttribute(a)) return;
        var old = el.getAttribute(a), nw = t(old);
        if (nw !== old) el.setAttribute(a, nw);
      });
    });
  }

  var observer = null;
  function observe() {
    if (observer || !window.MutationObserver) return;
    observer = new MutationObserver(function (recs) {
      if (lang !== "en") return;
      recs.forEach(function (r) {
        if (r.type === "characterData") translateNode(r.target);
        else r.addedNodes.forEach(function (nd) { translateNode(nd); });
      });
      observer.takeRecords(); // eigene Änderungen nicht erneut verarbeiten
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function apply(pref) {
    lang = detect(pref);
    document.documentElement.setAttribute("lang", lang);
    if (window.TripCashKit) {
      var k = window.TripCashKit;
      var src = lang === "en" ? [WD_EN, WDL_EN] : [WD_DE, WDL_DE];
      for (var i = 0; i < 7; i++) { k.WD[i] = src[0][i]; k.WD_LONG[i] = src[1][i]; }
    }
    if (lang === "en") { observe(); translateNode(document.body); }
  }

  window.TripCashI18n = {
    t: t,
    apply: apply,
    lang: function () { return lang; },
    detect: detect,
    locale: function () { return lang === "en" ? "en-NZ" : "de-DE"; },
    LANGS: [{ id: "auto", label: "Automatisch" }, { id: "de", label: "Deutsch" }, { id: "en", label: "English" }]
  };
})();
