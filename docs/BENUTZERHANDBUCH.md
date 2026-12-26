# Benutzerhandbuch — Portfolio Capacity Simulator

Dieses Handbuch beschreibt Aufbau, optimalen Einsatz im Arbeitsalltag sowie alle Funktionen des **Portfolio Capacity Simulators**.

> **Grundprinzip:** 100% lokal im Browser, ohne Backend und **Read-Only gegenüber Jira**. Alle Daten werden ausschließlich im `localStorage` Ihres Browsers sowie in Ihren eigenen JSON-/CSV-Dateien gespeichert.

## Inhaltsverzeichnis

1. [Überblick & Kapazitätsmodell](#1-überblick--kapazitätsmodell)
2. [Best Practice: Empfohlener Arbeitsablauf in 6 Schritten](#2-best-practice-empfohlener-arbeitsablauf-in-6-schritten)
3. [Die 5 Ansichten & Werkzeuge im Detail](#3-die-5-ansichten--werkzeuge-im-detail)
4. [Jira-Structure-CSV: Spaltenreferenz (16 Felder)](#4-jira-structure-csv-spaltenreferenz-16-felder)
5. [Praxis-Rezepte & Profi-Tipps](#5-praxis-rezepte--profi-tipps)
6. [Häufige Fragen & Fehlerbehebung (FAQ)](#6-häufige-fragen--fehlerbehebung-faq)

---

## 1. Überblick & Kapazitätsmodell

Der **Portfolio Capacity Simulator** beantwortet drei Kernfragen der IT-Portfoliosteuerung:

1. **Reicht unsere Kapazität?** Über 12, 15 oder 18 Monate (Monats- oder Quartalssicht), aggregiert nach **Abteilung**, **Team**, **Einzelperson** und **Skill**.
2. **Wo liegen die Engpässe und Risiken?** Monatliche Überlastungen (`>100%`), Single Points of Failure (`SPOF`), Vertragsenden Externer, verletzte harte Fristen und blockierende Abhängigkeiten.
3. **Welche Änderungen lösen den Engpass am besten auf?** Sichere *What-If*-Simulationen in bis zu 5 parallelen Szenario-Varianten — inklusive nachvollziehbarer Übertragung zurück nach Jira.

### Wie Kapazität und Bedarf berechnet werden

| Ebene | Berechnung |
|---|---|
| **Monatliche Projekt-Kapazität (Netto)** | `Brutto-PT × (Projekt % / 100)` — abzüglich geplanter **Urlaube/Abwesenheiten** (Minimum `0 PT`). |
| **Anteilige Monate** | Bei **Eintrittsdatum** (intern/extern) oder **Vertragsende** (extern) wird die Kapazität anteilig nach Werktagen (Mo–Fr inkl. konfigurierter Feiertage) skaliert. |
| **Monats-Overrides** | Abweichende `Brutto-PT` oder `Run %` für einzelne Monate (z. B. Elternzeit, Teilzeit, Einarbeitung) lassen sich direkt im Urlaubs-Dialog einer Person hinterlegen. |
| **Team- & Abteilungskapazität** | Sobald Personen einem Team zugeordnet sind, summieren sich Team- und Abteilungskapazitäten automatisch aus den Personen (keine Doppelpflege nötig). |
| **Aufwandsverteilung** | Der Projektaufwand wird werktagsgenau (Mo–Fr abzgl. Feiertage) über die Projektlaufzeit verteilt. Pro Projekt und sogar pro Person sind 4 Profile wählbar: **Linear**, **Frontloaded**, **Backloaded** und **Glockenkurve** — zusätzlich Teilzeiträume oder feste Monats-PT. |
| **Projektleiter (`PL`)** | Reine Koordinationsrolle (teamübergreifend). Zählt **nicht** doppelt auf den PT-Aufwand, sofern die Person nicht zusätzlich als Bearbeiter eingetragen ist. |

---

## 2. Best Practice: Empfohlener Arbeitsablauf in 6 Schritten

Um aus dem Tool den größten Nutzen zu ziehen (z. B. in einem monatlichen oder quartalsweisen Portfolio-/CAB-Zyklus), hat sich folgender Ablauf bewährt:

### Schritt 1: Jira-Structure-CSV sauber exportieren & einlesen
- Exportieren Sie aus **Jira Structure** nur die relevante Planungsebene (z. B. *Initiatives* und *Epics*).
- Nutzen Sie beim Import den **`IssueType`-Filter** und schließen Sie *Sub-Tasks / Unteraufgaben* aus, um **Doppelzählungen** zu vermeiden.
- Prüfen Sie die **Standard-Rolle für Jira-`Assignee`/`Bearbeiter`-Spalten**:
  - `Projektleiter (PL)` — sinnvoll, wenn im Jira-Feld meist der verantwortliche Lead steht (PT bleiben dann im Team-Pool).
  - `Nur Bearbeiter` — sinnvoll, wenn der Assignee den Aufwand operativ umsetzt.
  - `Projektleiter + Bearbeiter` — setzt beide Rollen.
- **Wiederkehrende Updates (ab Zyklus 2):** Nutzen Sie unbedingt den Modus **Delta-Re-Import (Merge)**. Das Tool gleicht Tickets über den `Key` ab, behält bestehende IDs, Szenario-Varianten, CAB-Metadaten (Fristen, Pflicht-Overrides, Entweder-oder-Gruppen) und manuelle Personenzuweisungen bei und zeigt genau an, was neu, geändert oder entfallen ist.

### Schritt 2: Stammdaten & Kapazitäten einmalig aufsetzen & sichern
- Wechseln Sie in **Organisation & Kapazitäten** und pflegen Sie in dieser Reihenfolge:
  1. **Abteilungen** (z. B. *Portfolio & PM*, *Applications*, *Netzwerk*, *Service & Lizenzen*)
  2. **Teams** (und deren Zuordnung zu einer Abteilung)
  3. **Personen** (Typ `Intern`/`Extern`, Eintrittsdatum, ggf. Dienstleister, Vertragsende, lokaler Tagessatz `€/PT`, Brutto-PT, `Run %` / `Projekt %`, Skills)
  4. **Urlaube & Feiertage** (Zeitraum-Assistent für `von–bis`-Urlaube + **DE-Feiertage laden**)
  5. **Projekt-Layer** (Reihenfolge = Stapelreihenfolge im Chart; Pflichtschutz-Flag für Compliance/Mandatory)
- **Wichtig:** Klicken Sie auf **Änderungen speichern** (alle 5 Tabs inklusive Feiertage arbeiten im Entwurfsmodus — ungespeicherte Änderungen werden nicht versehentlich live).
- Exportieren Sie den Stand anschließend unter **Import / Export → Kapazitäten exportieren (.json)**. So können Sie Ihre Stammdaten bei jedem neuen CSV-Import oder auf einem anderen Rechner in Sekunden wiederherstellen.

### Schritt 3: Engpässe top-down analysieren
Gehen Sie in der Ansicht **Projekte** systematisch von grob nach fein vor:

1. **KPI-Leiste:** Prüfen Sie zuerst *Überlastete Monate*, *Freie Kapazität Q+1*, *Pausiert/Gestoppt*, *Änderungen & Konflikte* sowie (bei gepflegten Tagessätzen) *Ext. Budget (Horizont)*.
2. **Kapazitäts-Chart:** Erkennen Sie Spitzenmonate (`>100%`) auf einen Blick. Ein **Klick auf einen Balken** oder einen roten Monats-Chip öffnet das Engpass-Drilldown-Modal mit den größten Kostentreibern dieses Monats.
3. **Analyse-Tabs:** Arbeiten Sie die 5 Tabs von links nach rechts durch:
   - *Abteilungen* → Welcher Bereich ist überlastet? (Klick auf Zeile filtert die gesamte App.)
   - *Teams* → Welches Team verursacht die Spitze?
   - *Personen* → Welche Einzelperson ist überlastet, hat Urlaub oder einen Einsatz nach Vertragsende?
   - *Skills & SPOF* → Wo fehlt Kompetenz (`0 Pers.`) oder hängt alles an genau einer Person (`SPOF`)?
   - *Quartale*-Umschalter für langfristige Glättung; *Monate*-Ansicht für konkrete Konfliktlösung. Ein Klick auf eine Quartalszelle öffnet automatisch den **höchstbelasteten Monat** im Quartal.

### Schritt 4: Szenarien simulieren & Varianten vergleichen
- **Profi-Tipp:** Lassen Sie **Base Case** möglichst unverändert als saubere Arbeitskopie und legen Sie über **`+ Variante`** gezielt 1–3 Entscheidungsalternativen an (z. B. *„Constrained (ohne neue Externe)“*, *„Accelerated (+2 Externe)“*, *„Compliance-Fokus“*).
- Aktivieren Sie den **Vergleich** im Tab *Szenario-Vergleich*, um die Bedarfslinie einer anderen Variante als gestrichelte Overlay-Linie im Kapazitäts-Chart einzublenden.
- Nutzen Sie je nach Hebel:
  - **Verschieben (`< 1M` / `1M >` oder Inline-Datum):** Bei Abhängigkeiten erscheint automatisch die **Kaskaden-Vorschau** (Monats- oder Tages-Modus).
  - **Pausieren / Stoppen / Ins Backlog:** Gibt Kapazität sofort frei und wird im Chart als Differenz zur *Original-Linie* sichtbar.
  - **`+ What-If-Projekt`:** Testen Sie neue Ad-hoc-Initiativen isoliert in der aktiven Variante (ohne andere Varianten zu beeinflussen).
  - **Engpass-Assistent:** Lassen Sie sich deterministische Entlastungsvorschläge nach niedrigstem Priority-Score berechnen und als **neue Variante** anlegen.
  - **Feinplanung im Detail-Panel:** Nutzen Sie *Frontloaded/Backloaded/Glockenkurve* oder manuelle Monats-PT pro Person, um realistische Projektphasen (z. B. Konzept → Umsetzung → Test) abzubilden.
  - **`Strg+Z` / `Strg+Y`:** Jede Simulationsänderung lässt sich sofort rückgängig machen oder wiederholen.

### Schritt 5: Im Steuerungskreis / CAB präsentieren & entscheiden
- Wechseln Sie auf **Präsentation** (Executive-Gantt).
- Gruppieren Sie nach **Layer**, **Abteilung**, **Team** oder **Priorität** und schalten Sie bei Bedarf **Abhängigkeitspfeile**, **Pausierte / Gestoppte** oder die **Quartalsansicht** hinzu.
- Nutzen Sie den **Fokus-Modus** für Beamer-/Teams-Präsentationen ohne Navigationsleiste.
- Aktivieren Sie **Live-Simulation**, um im Meeting direkt Balken per **Drag & Drop** zu verschieben, zu pausieren oder Termine anzupassen.
  - **Pflicht- & Fristschutz:** Wird ein Pflichtprojekt (*Mandatory*) pausiert/verschoben oder eine harte Frist (`hardDeadline`) gerissen, erzwingt das Tool eine **CAB-Override-Begründung**, die automatisch protokolliert wird.
- Exportieren Sie den Beschlussstand über **Drucken / PDF** direkt im Querformat.

### Schritt 6: Ergebnisse nach Jira übertragen & archivieren
- Öffnen Sie den Reiter **Änderungen**. Hier finden Sie alle Anpassungen der aktiven Variante als Vorher/Nachher-Checkliste — **unabhängig von aktiven Filtern** in der Projektansicht.
- Hinterlegen Sie optional Ihre **Jira-Basis-URL** (z. B. `https://ihre-firma.atlassian.net/browse/`), um jeden Key direkt anklickbar zu machen.
- Arbeiten Sie Ticket für Ticket ab:
  - **Key kopieren** / **Kommentar kopieren** (inkl. altem/neuem Zeitraum, Status, Personen, Layer, Begründung — bei What-If-Projekten mit allen Angaben zur Neuanlage)
  - Abhaken (*„In Jira eingetragen“*) — der Fortschrittsbalken wird lokal mitgespeichert.
- Exportieren Sie abschließend:
  - **CAB-Protokoll (MD)** für Confluence/E-Mail/Protokoll
  - **Entscheidungsliste (CSV)** für Excel/Controlling
  - **Komplettes Szenario (.json)** unter *Import / Export* als dauerhaftes Archiv für den nächsten Planungszyklus.

---

## 3. Die 5 Ansichten & Werkzeuge im Detail

### 3.1 Projekte — Steuerungstabelle, KPIs & Backlog
![Projekte-Übersicht mit 5 KPI-Karten, Backlog-Tab und Projekt-Steuerungstabelle](screenshots/01-projekte-uebersicht.png)

- **Kopfzeile & Filter-Popover:** Filtern Sie synchron nach Abteilung, Team, Person (`Alle`, `Nicht / teilweise zugewiesen` oder Einzelperson), Layer, Ressourcentyp (`Alle / Intern / Extern`) sowie Planungshorizont (12/15/18 Monate und Startmonat).
- **KPI-Karten:** Zeigen den aktuellen Zustand im gewählten Modus (*Original* vs. aktive Variante). Die 5. Karte **Ext. Budget (Horizont)** erscheint automatisch, sobald mindestens eine externe Person einen Tagessatz (`€/PT`) besitzt.
- **Tabs *Geplante Projekte* & *Backlog*:** Eingeplante Initiativen werden in der Steuerungstabelle mit Status, Inline-Layer-Wechsel, Pflicht-/Frist-Badges, Mini-Timeline (inkl. gestricheltem Original-Balken & roter Frist-Linie) und Zeit-Shift verwaltet. Über **Kompakt / Details** wechseln Sie zwischen dichter Übersicht und vollständiger Personenanzeige.

### 3.2 Kapazitäts-Chart & Analyse-Tabs
![Monatliche Kapazitätsauslastung mit variabler Projekt-Kapazitätslinie und Abteilungs-Heatmap](screenshots/02-kapazitaet-und-abteilungen.png)

- **Gestapelter Kapazitäts-Chart:** Zeigt den monatlichen Bedarf pro Layer gegenüber der gestrichelten roten **Projekt-Kapazitätslinie**. Bei Urlauben, Eintrittsdaten, Vertragsenden oder Monats-Overrides passt sich die Linie automatisch monatlich an (Stufenlinie).
- **Überlast-Banner:** Listet die überlasteten Monate als klickbare Chips (öffnen das Engpass-Drilldown) sowie den Einstieg in den **Engpass-Assistenten**.
- **Analyse-Container mit 5 Tabs:** *Abteilungen*, *Teams*, *Personen*, *Skills & SPOF* und *Szenario-Vergleich*. Ein gemeinsamer **Monate / Quartale**-Umschalter schaltet alle Heatmaps synchron um. In den Zellen werden sowohl **Urlaube** (hellblaue Umrandung + `−X`) als auch **Einsätze nach Vertragsende** (gestrichelter roter Rahmen) hervorgehoben.

### 3.3 Skills & SPOF-Analyse
![Skill-Pools und SPOF-Analyse mit Auslastungs-Heatmap](screenshots/07-skills-spof-analyse.png)

- Stellt den monatlichen Skill-Bedarf aus den Projekten der verfügbaren Projekt-Kapazität der Mitarbeitenden mit diesem Skill gegenüber.
- **Fehlt (0 Pers.):** Ein Projekt benötigt einen Skill, den keine Person im gefilterten Bereich besitzt.
- **SPOF (1 Pers.):** Ein Skill hängt an genau einer Person — fällt diese aus oder ist überlastet, ist das Projekt unmittelbar gefährdet.
- Mit **Nur Risiken / SPOF** blenden Sie unkritische Skill-Pools sofort aus.

### 3.4 Regelbasierter Engpass-Assistent
![Engpass-Assistent mit KPI-Vorschau und auswählbaren Maßnahmen](screenshots/08-engpass-assistent.png)

- Ermittelt deterministisch und regelbasiert Maßnahmen (Verschieben um `X` Monate, optional *Pausieren als Fallback*), um Überlastungen unter die gewählte Ziel-Auslastung (`≤ 100%` oder `≤ 90%`) zu senken.
- **Schutzregeln:** Pflichtprojekte, harte Fristen und Blocker-Abhängigkeiten werden respektiert; Kaskaden werden automatisch mitberechnet und ausgewiesen.
- **Sichere Anwendung:** Jede Maßnahme ist einzeln an-/abwählbar; die KPI-Vorschau und die Rest-Überlast-Warnung aktualisieren sich sofort. Empfehlung: Über **Als neue Variante anlegen** erst testen, statt das aktive Szenario direkt zu überschreiben.

### 3.5 Projekt-Detail-Panel (Drawer)
![Projekt-Detail-Panel im Tab Ressourcen mit Personen-Feinplanung](screenshots/03-projekt-detail-drawer.png)

Das rechte Seitenpanel öffnet sich per Klick auf einen Projekttitel oder auf *Personen / Zuweisen* und bündelt drei Tabs:

- **Ressourcen:** Zuweisung einzelner Personen (inkl. Skill-Match-Badge, Peak-Auslastung und *+ Neue Person*), **Projektleiter-Auswahl**, Team-Zuordnung, **benötigte Skills**, Quick-Buttons (*Gleichmäßig*, *Original*, *Leeren*) sowie **Feinplanung pro Person** (eigenes Profil, Teilzeitraum oder manuelle Monats-PT).
- **Governance & CAB:** Portfolio-Layer, Pflichtschutz-Override (*Vom Layer erben / Pflicht / Frei*), harte Frist & Frist-Label, Entweder-oder-Gruppe und CAB-Begründung.
- **Termine & Status:** Status-Umschalter (wirkt sofort), Start-/Enddatum, `-1M`/`+1M`, Projekt-Aufwandsprofil (`Linear`, `Frontloaded`, `Backloaded`, `Glockenkurve`), Abhängigkeitskonflikte inkl. *Nachziehen*, *Ins Backlog verschieben* und *Auf Original zurücksetzen*.

> **Hinweis im Original-Modus:** Wenn oben *Original* gewählt ist, öffnet sich das Panel schreibgeschützt und zeigt ausschließlich die unveränderten Ausgangsdaten.

### 3.6 Präsentation (Executive-Gantt)
![Präsentations-Ansicht mit synchronisierter Monatsachse und Gantt-Roadmap](screenshots/04-praesentation-gantt.png)

- Synchronisierte Kapazitäts- & Zeitachse über alle Initiativen, wahlweise in **Monaten** oder **Quartalen** (Überlastungsbänder folgen exakt der gewählten Zeitskala).
- Blaue **Heute-Linie**, rote Rauten für **harte Fristen**, Schloss-Icons für **Pflichtprojekte**, optionale **SVG-Abhängigkeitspfeile** (rot bei Konflikt oder pausiertem Blocker).
- **Live-Simulation:** Drag & Drop zum Verschieben von Balken, Inline-Datumswähler, `-1M`/`+1M` und Pause/Play.
- **Fokus-Modus** & **Drucken / PDF** (Querformat-Stylesheet integriert).

### 3.7 Organisation & Kapazitäten
![Organisation und Kapazitäten mit 5 Konfigurations-Tabs](screenshots/05-organisation-kapazitaeten.png)

Zentrale Stammdatenpflege im Entwurfsmodus (*Änderungen speichern / verwerfen*) mit 5 Tabs:

- **Abteilungen:** Namen, Farben und Aggregatskapazität.
- **Teams:** Abteilung, Brutto-PT und Run/Projekt-Split (bei Teams mit Personen automatisch als Summe/Ø berechnet).
- **Personen:** Intern/Extern, Eintrittsdatum, Dienstleister, Vertragsende, lokaler Tagessatz (`€/PT`), Skills, Brutto-PT, Run % / Projekt % sowie Urlaubs-Quicklink.
- **Urlaube:** Person × Monat-Matrix (inkl. `Ovr.`-Hinweis bei aktiven Monats-Overrides), Zeitraum-Assistent (Mo–Fr abzgl. Feiertage) und aufklappbare **Feiertags-Konfiguration** mit DE-Feiertags-Loader.
- **Projekt-Layer:** Reihenfolge, Name, Kurzname, Farbe und Pflichtschutz-Standard.

### 3.8 Änderungen (Jira-Checkliste)
![Änderungen-Checkliste mit Vorher/Nachher-Diffs und Jira-Übergabe](screenshots/06-aenderungen-checkliste.png)

- Vollständige Vorher/Nachher-Übersicht (Zeitraum, Status, Personen, Projektleiter, Aufwand, Teams, Layer, Team-Fokus; für What-If-Projekte vollständige Neuanlage-Zusammenfassung).
- Filterbar nach *Alle*, *Offen*, *Erledigt* und *Konflikte*, inklusive Suchfeld.
- **1-Klick-Kopieren** für Ticket-Key und formatierten Jira-Kommentar, **CAB-Protokoll (MD)** und **Entscheidungsliste (CSV)**.
- Einzelne Änderungen lassen sich direkt über **Verwerfen** zurücksetzen (bzw. What-If-Projekte über **Entfernen**).

### 3.9 Import / Export, Datenverwaltung & KI-Round-Trip
![Import/Export und Datenverwaltung inklusive anonymisiertem KI-Export](screenshots/09-import-export-ki.png)

- **Jira-Structure-CSV:** Neu-Import, Delta-Merge, Beispiel-CSV und Demo-Portfolio.
- **Komplettes Szenario (.json):** Vollständige Sicherung/Weitergabe (Projekte, Varianten, Kapazitäten, Urlaube, Feiertage, Layer, Jira-URL, aktive Filter).
- **Stammdaten- & Kapazitäts-Vorlage (.json):** Unabhängig von Projekten wiederverwendbar (akzeptiert auch Szenario-JSON als Quelle).
- **KI-Export (ohne Personenbezug) & KI-Vorschlag-Import:** Aggregierter Export ohne PII (keine Personennamen, Personen-IDs, PL, Dienstleister, Tagessätze, Freitextnotizen oder Jira-URLs) inklusive fertigem Analyse-Prompt und sicherem Round-Trip-Import direkt zurück in die aktive oder eine neue Variante.

---

## 4. Jira-Structure-CSV: Spaltenreferenz (16 Felder)

Das Fuzzy-Mapping erkennt die meisten deutschen und englischen Spaltennamen automatisch. Alle nicht zwingend nötigen Felder können leer bleiben oder manuell zugeordnet/deaktiviert werden.

| Feld | Typische CSV-Header | Format / Hinweise | Pflicht | Auswirkung |
|---|---|---|---|---|
| **Key** | `Key`, `Schlüssel`, `Issue Key` | z. B. `SEC-101` | Empfohlen | Eindeutige Ticket-ID für Delta-Merge, Jira-Links & Abhängigkeiten |
| **Title / Summary** | `Summary`, `Titel`, `Name` | Text (Structure-Einrückungen werden bereinigt) | **Ja** | Anzeigename des Projekts |
| **IssueType** | `Issue Type`, `Vorgangstyp`, `Typ` | z. B. `Initiative`, `Epic`, `Sub-task` | Optional | Filter gegen Doppelzählungen |
| **Status** | `Status`, `Zustand` | `active`/`In Arbeit`, `paused`, `stopped`, `completed`/`Done` | Optional | Startstatus im Original-Stand |
| **Layer** | `Layer`, `Portfolio-Layer`, `Kategorie`, `Labels` | z. B. `Mandatory/Compliance`, `Grow`, `Transform`, `Run`, `TechDebt` | Optional | Farbe, Chart-Stapelung, Pflichtschutz-Standard |
| **Abteilung** | `Department`, `Abteilung`, `Bereich` | Text (wird bei Bedarf automatisch angelegt) | Optional | Gruppierung oberhalb der Teams |
| **Team** | `Team`, `Teams`, `Komponente` | Komma-/Semikolon-getrennt möglich | Empfohlen | Kapazitäts-Pool (bei mehreren Teams: Split oder erstes Team) |
| **Bearbeiter / Assignee** | `Assignee`, `Bearbeiter`, `Zugewiesen` | Namen (komma-/semikolon-getrennt) | Optional | Je nach Import-Einstellung PL, Bearbeiter oder beides |
| **Projektleiter** | `Project Lead`, `Projektleiter`, `PL` | Name | Optional | Setzt teamübergreifenden PL (ohne PT-Doppelzählung) |
| **Benötigte Skills** | `Required Skills`, `Skills`, `Kompetenzen` | Komma-/Semikolon-getrennt | Optional | Speist *Skills & SPOF*-Analyse & Skill-Match im Drawer |
| **StartDate** | `Start Date`, `Start`, `Beginn` | `DD.MM.YYYY` oder `YYYY-MM-DD` | Optional | Ohne gültiges Start-/Enddatum landet das Projekt im *Backlog* |
| **EndDate** | `End Date`, `Ende`, `Due Date` | `DD.MM.YYYY` oder `YYYY-MM-DD` (`>= Start`) | Optional | Ende der Aufwandsverteilung & Timeline |
| **Harte Frist** | `Hard Deadline`, `Frist`, `Deadline` | `DD.MM.YYYY` oder `YYYY-MM-DD` | Optional | Warnmarkierung & CAB-Override-Schutz |
| **Effort** | `Effort`, `Aufwand`, `Story Points`, `Original Estimate` | Zahl (DE/EN-Format inkl. Tausendertrennzeichen) | Empfohlen | Umrechnung über *Tage (PT)*, *Stunden ÷ 8* oder *Sekunden ÷ 28.800* |
| **Score** | `Score`, `Priority`, `Priorität` | `1–100` oder Jira-Prioritäten (`Highest`–`Lowest`, `Höchste`–`Niedrigste`, `P1–P5`) | Optional | Sortierung, Prioritäts-Badge & Reihenfolge im Engpass-Assistenten |
| **Dependencies** | `Dependencies`, `Blocks`, `Blocked by`, `Abhängigkeiten` | Vorgänger-Keys (z. B. `SEC-101, CLD-201`) | Optional | Konflikterkennung, Kaskaden & SVG-Pfeile |

---

## 5. Praxis-Rezepte & Profi-Tipps

### Vertragsende externer Mitarbeitender absichern
1. Tragen Sie unter *Organisation & Kapazitäten → Personen* den Typ **Extern**, den **Dienstleister**, das **Vertragsende** und optional den lokalen **Tagessatz (`€/PT`)** ein.
2. In der Personen-Heatmap sehen Sie sofort einen **gestrichelten roten Rahmen**, wenn ein Projekt nach dem Vertragsende Aufwand von dieser Person abruft.
3. Öffnen Sie den Projekt-Drawer (*Ressourcen*) und übergeben Sie die verbleibenden PT ab Vertragsende an eine interne Vertretung (z. B. per Teilzeitraum-Feinplanung) — die Budget-KPI aktualisiert sich live.

### Datenschutzgerechter KI-Round-Trip
1. Öffnen Sie **Import / Export → KI-Export (ohne Personenbezug)**.
2. Aktivieren Sie bei Bedarf **Projekttitel auslassen (nur Ticket-Key verwenden)** für maximale Anonymisierung.
3. Klicken Sie auf **Mit Analyse-Prompt kopieren** und fügen Sie den Inhalt in Ihr freigegebenes KI-Werkzeug ein.
4. Kopieren Sie den JSON-Vorschlag aus der KI-Antwort zurück in die Karte **KI-Vorschlag importieren** (darunter in *Import / Export*). Das Tool validiert Keys, Termine, Pflichtprojekte, Fristen und Abhängigkeiten, zeigt die KPI-Wirkung und legt die Änderungen auf Wunsch als **neue Szenario-Variante** an.

### Zusammenarbeit im Team ohne Server / Backend
- Ein Planungsverantwortlicher pflegt die **Kapazitäten-Vorlage (JSON)** und exportiert nach dem CSV-Import das **Szenario (JSON)**.
- Kolleginnen und Kollegen öffnen die **Offline-HTML-Datei** (`dist/portfolio-capacity-simulator.html`), laden das Szenario-JSON, erstellen ihre eigene Variante (`+ Variante`) und schicken die JSON-Datei zurück.
- Alle lokalen Daten bleiben dabei zu jedem Zeitpunkt im jeweiligen Browser.

### Offline-Weitergabe per Einzel-HTML
Mit `npm run build:singlefile` entsteht `dist/portfolio-capacity-simulator.html` — eine eigenständige HTML-Datei ohne externe Abhängigkeiten, die per Doppelklick im Browser (Edge/Chrome/Firefox) läuft.

---

## 6. Häufige Fragen & Fehlerbehebung (FAQ)

**Werden meine Daten in die Cloud oder an Jira gesendet?**  
Nein. Die Anwendung läuft vollständig lokal im Browser. Es gibt keinen Server, keine Telemetrie und keinen Schreibzugriff auf Jira.

**Warum sehe ich nach dem CSV-Import plötzlich andere Team-Kapazitäten?**  
Beim ersten Import (oder im Modus *Ersetzen*) werden Teams aus der CSV mit Standardwerten (`20 Brutto-PT`, `40% Run`) angelegt. Laden Sie danach einfach Ihre gespeicherte **Kapazitäten-Vorlage (.json)** im Modus *Zusammenführen & aktualisieren* — bestehende Projektzuweisungen bleiben per Namensabgleich erhalten.

**Wie unterscheide ich meinen Ausgangsstand von der Simulation?**  
Über den Umschalter **Original / [Aktive Variante]** oben rechts. Im Modus *Original* sind alle Ansichten (KPIs, Chart, Tabelle, Backlog, Drawer, Gantt) strikt schreibgeschützt und zeigen den unveränderten Ausgangsstand.

**Warum verlangt das Tool beim Verschieben oder Pausieren plötzlich eine Begründung?**  
Das betroffene Projekt ist als **Pflichtprojekt (*Mandatory*)** markiert (über seinen Layer oder per Override) oder würde eine hinterlegte **harte Frist** überschreiten. Die Begründung erscheint automatisch im CAB-Protokoll und im Jira-Kommentar.

**Warum bleiben Projekte im Tab *Änderungen*, obwohl ich in der Projekt-Ansicht filtere?**  
Das ist beabsichtigt: Die Checkliste zeigt immer **alle** geänderten Initiativen der aktiven Variante (und die ungefilterten Gesamt-KPIs), damit bei der Jira-Übertragung kein Ticket übersehen wird.

**Wie starte ich mit einem komplett leeren Browser-Speicher?**  
Unter **Import / Export → Lokale Daten leeren** werden alle gespeicherten Projekte, Szenarien, Einstellungen und die Jira-Basis-URL entfernt. Exportieren Sie bei Bedarf vorher Ihr Szenario-JSON!
