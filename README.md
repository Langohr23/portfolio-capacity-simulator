# Portfolio Capacity Simulator

Reine Frontend-Web-Applikation für die lokale IT-Portfolio-Kapazitätsplanung auf Basis von **Jira-Structure-CSV-Exporten**. Alle Daten werden ausschließlich lokal im Browser verarbeitet und im `localStorage` gespeichert – ohne Backend, ohne Login und Read-Only gegenüber Jira.

## Screenshots

*(Alle Abbildungen zeigen das integrierte Beispiel-Portfolio mit fiktiven Demo-Daten.)*

### 1. Projekte-Übersicht (KPIs, kompakte Steuerungstabelle & Timeline)
![Projekte-Übersicht mit KPIs und Projekt-Steuerungstabelle](docs/screenshots/01-projekte-uebersicht.png)

### 2. Monatliche Kapazitätsauslastung & Abteilungs-Heatmap
![Kapazitäts-Chart mit integriertem Layer-Mix und Abteilungs-Auslastung](docs/screenshots/02-kapazitaet-und-abteilungen.png)

### 3. Einheitliches Projekt-Detail-Panel (Drawer)
![Projekt-Detail-Panel mit Tabs für Ressourcen, Governance/CAB und Termine](docs/screenshots/03-projekt-detail-drawer.png)

### 4. Präsentation (Executive-Gantt mit synchronisierter Kapazitätsachse)
![Präsentations-Ansicht mit synchronisierter Monatsachse und Gantt-Roadmap](docs/screenshots/04-praesentation-gantt.png)

### 5. Änderungen (Jira-Checkliste mit Vorher/Nachher-Diff)
![Änderungs-Checkliste mit Vorher/Nachher-Vergleich für die manuelle Jira-Pflege](docs/screenshots/06-aenderungen-checkliste.png)

### 6. Organisation & Kapazitäten (Abteilungen, Teams, Personen & Layer)
![Organisation und Kapazitäten mit Personen-Tabelle und Run/Project-Aufteilung](docs/screenshots/05-organisation-kapazitaeten.png)

## Kernfunktionen

- **Intelligenter Jira-Structure-CSV-Importer**
  - Drag-and-Drop-Upload mit automatischer Erkennung von Trennzeichen (`;` / `,`) sowie deutschen (`DD.MM.YYYY`) und englischen (`YYYY-MM-DD`) Datumsformaten.
  - 5-Zeilen-Vorschau und automatisches Fuzzy-Spalten-Mapping (16 Felder: `Key`, `Title` inkl. Einrückungs-Bereinigung, `IssueType`, `Status`, `Layer`, `Department`, `Team`, `Assignee`, `ProjectLead`, `RequiredSkills`, `StartDate`, `EndDate`, `HardDeadline`, `Effort`, `Score`, `Dependencies`) mit manueller Korrektur.
  - **Delta-Re-Import (Merge):** Aktualisiert bestehende Portfolios anhand des Ticket-Keys, erhält IDs, Szenario-Overrides, Governance-Metadaten und manuelle Personenzuweisungen.
  - `IssueType`-Filter gegen Doppelzählungen durch Sub-Tasks sowie Einheiten-Umrechnung (`Personentage (PT)`, `Stunden ÷ 8`, `Jira Sekunden ÷ 28.800`).
  - Automatische Umrechnung klassischer **Jira-Prioritäten** (`Highest` / `High` / `Medium` / `Low` / `Lowest`, `Höchste` / `Hoch` / `Mittel` / `Niedrig` / `Niedrigste`, `Blocker/Critical/Major/Minor/Trivial`, `P1–P5`) sowie numerischer `1–100`-Scores.
  - Integriertes **Beispiel-Portfolio** (15 IT- & Security-Projekte) sowie Download einer Beispiel-CSV.
- **Kapazitäts-Konfiguration, Projekt-Layer & Personenplanung**
  - Planung auf **Abteilungs-, Team- und Personenebene**: Oberhalb der Teams lassen sich **Abteilungen** pflegen (Standard: *Portfolio & PM*, *Applications*, *Netzwerk*, *Service & Lizenzen*). Teams (und optional einzelne Personen per Override) werden einer Abteilung zugeordnet; Kapazität und Bedarf werden automatisch pro Bereich aggregiert.
  - **Konfigurierbare Projekt-Layer:** Standardmäßig stehen *Mandatory / Compliance*, *TechDebt*, *Grow*, *Transform* und *Run* zur Verfügung. Im Reiter **Organisation & Kapazitäten → Projekt-Layer** lassen sich Layer frei anlegen, umbenennen, farblich anpassen, umsortieren (steuert Stapelreihenfolge im Chart & Gruppierung im Gantt) oder auf die Standardwerte zurücksetzen. Unbekannte Layer-Werte aus CSV-Importen werden automatisch übernommen. Einzelne Projekte können zudem direkt in der Tabelle oder im rechten **Projekt-Detail-Panel (Drawer)** einem anderen Layer zugeordnet werden (inkl. Vorher/Nachher-Diff im Reiter *Änderungen*).
  - Einzelpersonen mit individueller Monats-Kapazität (Brutto-PT sowie Aufteilung in **Run %** und **Projekt %**), Spezialthemen/Skills, **Ressourcentyp (`Intern` / `Extern`)** inkl. optionaler Metadaten für **Dienstleister**, **Eintrittsdatum**, **Vertragsende**, **Monats-Overrides** und lokalem **Tagessatz (`€/PT`)** sowie **Urlauben / planbaren Abwesenheiten** pflegen; Team- und Abteilungskapazitäten berechnen sich automatisch aus den zugeordneten Personen.
  - **Urlaube / planbare Abwesenheiten & Feiertage:** Monatsgenaue Pflege pro Person als **Person × Monat-Matrix** unter *Organisation & Kapazitäten → Urlaube* oder per **Schnellzugriff direkt in der Personen-Heatmap**. Ein integrierter **Zeitraum-Assistent** verteilt `von–bis`-Urlaube automatisch nach Werktagen (Mo–Fr abzgl. konfigurierter Feiertage inkl. DE-Feiertags-Loader) auf die betroffenen Monate. Verfügbare Monatskapazitäten werden auf mindestens `0 PT` begrenzt und wirken automatisch auf Team-/Bereichskapazität, Projektkapazitäts-Linie, Überlastungs-Warnungen (`>100%`) und den Szenario-Vergleich; die Speicherung erfolgt in `localStorage`, der Kapazitäten-Vorlage (JSON) und im Szenario-JSON.
  - Globale Filter für **Abteilung**, **Team**, **Person**, **Layer** und **`Alle / Intern / Extern`** wirken synchron auf KPIs, Chart, Abteilungs-Heatmap, Personen-Heatmap, Präsentations-Gantt und Projekttabelle.
  - Multi-Personen-Zuweisung pro Projekt mit individuellen PT-Anteilen (auch teamübergreifend) sowie CSV-Import von `Bearbeiter`/`Assignee`-Spalten.
  - **Projektleiter-Zuordnung (teamübergreifend):** Jede Person aus allen Teams kann zusätzlich als **Projektleiter (`PL`)** hinterlegt werden (ohne doppelte PT-Anrechnung; optional per CSV-Spalte `Projektleiter` / `Project Lead` importierbar, sichtbar in Tabelle & Backlog, inkl. Vorher/Nachher-Diff im Reiter *Änderungen* und CSV-Export). Im CSV-Import-Dialog lässt sich zudem die **Standard-Zuweisung für Jira-`Assignee`/`Bearbeiter`-Spalten** dauerhaft festlegen (`Projektleiter` als Standard, `Projektleiter + Bearbeiter` oder `Nur Bearbeiter`, gespeichert im `localStorage`).
  - Monatliche **Personen-Auslastungs-Heatmap** zum sofortigen Erkennen von Spezialisten-Engpässen (`> 100 %`) sowie **Vertragsende-Warnungen** bei Einsätzen externer Personen nach Ablauf ihres Vertrags.
  - Werktags-Verteilung (Mo–Fr inkl. Feiertage) aktiver Projekte auf überlappende Monate (12, 15 oder 18 Monate Horizont ab wählbarem Startmonat, Monats- oder Quartalsansicht) mit 4 Aufwandsprofilen (`linear`, `frontloaded`, `backloaded`, `bell`) sowie individueller Personen-Feinplanung (Teilzeitraum, Profil, manuelle Monats-PT); ungeplante Themen landen im **Backlog** und lassen sich per Klick einplanen.
- **Fünf spezialisierte Ansichten (Reiter)**
  - **Projekte:** Filter nach Abteilung, Team/Rolle, Person, Ressourcentyp (`Alle / Intern / Extern`) und Portfolio-Layer, Szenario-Vergleich (**Original** vs. **Simuliert**), globales **Undo/Redo** (`Strg+Z`/`Strg+Y`), **What-If-Projekte**, KPI-Karten (inkl. optionalem externem Budget), gestapeltes Balkendiagramm (Recharts) mit Projekt-Kapazitätslinie, **Engpass-Assistent (Auto-Entzerrung)** und **Engpass-Drilldown-Modal**, Analyse-Tabs (*Abteilungen*, *Teams*, *Personen*, *Skills & SPOF*, *Szenario-Vergleich*), Backlog (inkl. taggenauer Einplanung per Datumswähler) sowie sortierbare Steuerungstabelle mit Status-Auswahl (**Aktiv/Pausiert/Gestoppt/Abgeschlossen**), monatlicher Verschiebung (`-1M` / `+1M`), **exakter Start-/Enddatum-Anpassung** per Inline-Datumswähler und Abhängigkeitskonflikt-Warnungen.
  - **Präsentation (Gantt):** Aufgeräumte Executive-Ansicht für Management- & Steuerungskreis-Meetings mit **synchronisierter Monats-/Quartalsachse** über Kapazitäts-Header und Gantt-Roadmap (gruppierbar nach *Layer*, *Abteilung*, *Team* oder *Priorität*), **Heute-Linie**, optionalen **SVG-Abhängigkeitspfeilen**, durchgehenden roten Überlastungsspalten, optionalen Original-Geisterbalken, zuschaltbarer **Live-Simulation** (inkl. **Drag-&-Drop-Verschiebung**), **Fokus-Modus** (ohne Navigationsleiste) sowie Querformat-**Druck-/PDF-Export**.
  - **Änderungen (Jira-Checkliste):** Kompakte Vorher/Nachher-Übersicht aller simulierten Anpassungen im gesamten Portfolio (Termine, Status, Personen-Zuweisungen, Team-Fokus) inkl. Abhängigkeits-Hinweisen. Mit **Abhakliste („In Jira eingetragen“)** und Fortschrittsanzeige (im `localStorage` & Szenario-JSON gespeichert), Filtern (*Alle / Offen / Erledigt / Konflikte*), **1-Klick-Kopieren** für Ticket-Key und Jira-Kommentar, optionaler **Jira-Basis-URL** für direkte Ticket-Links sowie einzelnem Verwerfen.
  - **Organisation & Kapazitäten:** Reine Stammdaten-Pflege im Entwurfsmodus (*Speichern / Verwerfen*) für Abteilungen, Teams, Personen, Skills (Brutto-PT/Monat sowie **Run % / Project %**-Aufteilung) und **Projekt-Layer**.
  - **Import / Export & Datenverwaltung** (eigenständige Ansicht über den Button *Import / Export* oben rechts): Zentrale Bündelung aller Sofort-Aktionen — Jira-CSV, komplettes Szenario-JSON, Stammdaten-/Kapazitäts-Vorlage, Entscheidungsliste-CSV, Jira-Basis-URL, Simulations-Reset und lokaler Browser-Speicher.
- **Export & Szenario-Speicherung**
  - **CSV-Export der Entscheidungsliste** zur Ablage oder Weiterbearbeitung in Excel.
  - **Kapazitäten-Vorlage (JSON):** Exportiert/importiert Stammdaten (Abteilungen, Projekt-Layer, Teams, Personen, Skills, Run/Projekt-Aufteilung, Urlaube, Feiertage sowie Externen-Metadaten) – unabhängig von Projekten. Beim Import lassen sich bestehende Einträge *zusammenführen & aktualisieren* (inkl. Erhalt bestehender Projekt-Zuweisungen per Namens-Abgleich) oder *ungenutzte ersetzen*; auch komplette Szenario-JSON-Dateien werden als Quelle akzeptiert.
  - Vollständiger **Szenario-Export und -Import als JSON-Datei** (inkl. aller Simulationseinstellungen, Personen-/Team-Kapazitäten, Jira-Basis-URL und Abhak-Status) zum dauerhaften Archivieren oder Teilen verschiedener Planungsstände.
  - **KI-Export & Round-Trip (ohne Personenbezug):** Erzeugt unter *Import / Export & Datenverwaltung* ein kompaktes, aggregiertes JSON (`portfolio-plan-anonymized-YYYY-MM-DD.json`) sowie optional eine reduzierte Projektliste (`.csv`) — inklusive **Pflicht-Flags (`isMandatory`), harter Fristen (`hardDeadline`), Entweder-oder-Gruppen (`exclusiveGroup`) und monatlicher Urlaube (`vacationPT`)**, jedoch ohne Personennamen, Personen-IDs, Projektleiter, Dienstleisternamen, lokale Tagessätze, Freitextnotizen oder Jira-URLs. Mit *In die Zwischenablage kopieren*, **„Mit Analyse-Prompt kopieren“** (fertiger Optimierungs-Prompt vor dem JSON), **KI-Vorschlag-Import** (validierter Round-Trip-Import zurück in aktive oder neue Variante), JSON-Vorschau, Umschalter (*Simuliert* / *Original*) und Option *Projekttitel auslassen (nur Ticket-Key verwenden)*.
- **Multi-Szenario-Vergleich (What-If-Varianten)**
  - Bis zu 5 parallele Szenario-Varianten (z. B. *Base Case*, *Constrained*, *Accelerated*) klonen, umbenennen und löschen.
  - Vergleichs-Overlay im Kapazitäts-Chart (gestrichelte Vergleichslinie) sowie KPI-Vergleichstabelle (*Überlast/Peak*, *Freie Kapazität Q+1*, *Pausiert/Gestoppt*, *Konflikte/Governance*, *Änderungen*) im Analyse-Tab *Szenario-Vergleich*.
  - Alle Varianten werden in `localStorage` und im Szenario-JSON persistiert.
- **CAB-Governance & Schutzmechanismen**
  - **Pflichtschutz (`Mandatory`):** Schützt Compliance-/Pflichtprojekte (über Layer oder Projekt-Override) vor versehentlichem Pausieren, Stoppen oder Verschieben — Änderungen erfordern eine Begründung über den Pflicht-Schutz-Guard (`CabDecisionModal`).
  - **Harte Fristen (`hardDeadline`):** Markiert Terminüberschreitungen und warnt bei Verschiebungen über Fristen (z. B. Audit- oder Support-Ende).
  - **Entweder-oder-Gruppen (`exclusiveGroup`):** Erkennt parallel aktive Konkurrenzprojekte derselben Gruppe und bietet das direkte Pausieren der Gegenoption an.
  - **CAB-Protokoll (Markdown):** Exportiert im Reiter *Änderungen* eine kopierbare Zusammenfassung aller beschlossenen Änderungen inkl. Override-Begründungen, KPI-Vergleich und offener Risiken.
- **Abhängigkeits-Kaskaden & Konfliktlösung**
  - Automatische Erkennung von Termin- und Statuskonflikten sowie **Zyklenerkennung** im Abhängigkeitsgraphen.
  - Vorschau-Modal (`CascadePreviewModal`) vor dem Verschieben von Blockern oder beim Auslösen von *Konflikte auflösen* — wahlweise im **Monats-** oder **Tages-Modus** inkl. Hinweis auf betroffene Pflichtprojekte und harte Fristen.

## Tech-Stack

- React 18 & TypeScript
- Tailwind CSS
- Recharts
- Lucide Icons
- PapaParse
- Vitest (Unit-Tests)

## Lokal starten

```powershell
npm install
npm run dev
```

Für einen Produktions-Build:

```powershell
npm run build
```

Für automatisierte Unit-Tests (Vitest, inkl. PII-Leak-Guard für den KI-Export):

```powershell
npm test
```

## Einzelne Offline-HTML-Datei bauen (Single-File)

Um die komplette App ohne Webserver als eigenständige, per Doppelklick startbare HTML-Datei zu erzeugen:

```powershell
npm run build:singlefile
```

Das Ergebnis liegt anschließend unter `dist/portfolio-capacity-simulator.html` (CSS und JS vollständig eingebettet, 100 % offline nutzbar). Der Build führt `tsc --noEmit` (inkrementell gecacht), `esbuild` (JS-Bundling) und Tailwind/PostCSS parallel aus.

## Automatische GitHub Releases

Der Workflow [release.yml](.github/workflows/release.yml) baut `dist/portfolio-capacity-simulator.html` automatisch auf GitHub Actions und hängt die Datei direkt an ein GitHub Release an:

- **Per Git-Tag:**

  ```powershell
  git tag v1.0.0
  git push origin v1.0.0
  ```

- **Manuell:** In GitHub unter **Actions → Release Single-File HTML → Run workflow** auslösen.

> **Hinweis zur Node-Kompatibilität:** Die Dev-Dependencies (`vite@8`, `typescript@5.9`, `tailwindcss@3.4`, `@types/node@26`, `esbuild@0.28`) setzen **Node.js `22.12+` / `26 LTS`** voraus.
