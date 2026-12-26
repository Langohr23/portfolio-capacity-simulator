# Portfolio Capacity Simulator

Reine Frontend-Web-Applikation für die lokale IT-Portfolio-Kapazitätsplanung auf Basis von **Jira-Structure-CSV-Exporten**. Alle Daten werden ausschließlich lokal im Browser verarbeitet und im `localStorage` gespeichert – ohne Backend, ohne Login und **Read-Only gegenüber Jira**.

## Dokumentation

Das vollständige **[Benutzerhandbuch](docs/BENUTZERHANDBUCH.md)** enthält detaillierte Anleitungen, Best Practices und Referenzen für die tägliche Arbeit mit dem Tool:

- **[1. Überblick & Kapazitätsmodell](docs/BENUTZERHANDBUCH.md#1-überblick--kapazitätsmodell)** — Berechnungslogik für Kapazitäten, Urlaube, Feiertage, Monats-Overrides und Verteilungsprofile
- **[2. Best Practice: Empfohlener Arbeitsablauf in 6 Schritten](docs/BENUTZERHANDBUCH.md#2-best-practice-empfohlener-arbeitsablauf-in-6-schritten)** — End-to-End-Prozess vom Jira-CSV-Import über Simulation bis zum Rücktransfer nach Jira
- **[3. Die 5 Ansichten & Werkzeuge im Detail](docs/BENUTZERHANDBUCH.md#3-die-5-ansichten--werkzeuge-im-detail)** — *Projekte*, *Präsentation (Gantt)*, *Änderungen*, *Organisation & Kapazitäten* und *Import / Export*
- **[4. Jira-Structure-CSV: Spaltenreferenz (16 Felder)](docs/BENUTZERHANDBUCH.md#4-jira-structure-csv-spaltenreferenz-16-felder)** — Alle gemappten Felder, Datums-/Einheitenformate und `IssueType`-Filterung
- **[5. Praxis-Rezepte & Profi-Tipps](docs/BENUTZERHANDBUCH.md#5-praxis-rezepte--profi-tipps)** — Konkrete Lösungsmuster für typische Engpass- und Planungsszenarien
- **[6. Häufige Fragen & Fehlerbehebung (FAQ)](docs/BENUTZERHANDBUCH.md#6-häufige-fragen--fehlerbehebung-faq)** — Antworten zu Datenhaltung, Delta-Merge, Exporten und typischen Stolperfallen

---

## Empfohlener Einstieg in 5 Schritten

1. **Daten laden:** Demo starten (**Mit Beispiel-Portfolio starten**) oder einen Jira-Structure-CSV-Export importieren (ab dem 2. Zyklus im Modus **Delta-Re-Import / Merge**, um manuelle Zuweisungen, Fristen und Szenarien zu erhalten).
2. **Stammdaten pflegen & sichern:** Unter **Organisation & Kapazitäten** Abteilungen, Teams, Personen (inkl. Skills, `Intern`/`Extern`, Vertragsende, Tagessatz), Urlaube, Feiertage und Projekt-Layer speichern — und als **Kapazitäten-Vorlage (JSON)** exportieren.
3. **Engpässe top-down analysieren:** KPI-Leiste → Kapazitäts-Chart (Klick auf Balken öffnet Engpass-Drilldown) → Analyse-Tabs (*Abteilungen* → *Teams* → *Personen* → *Skills & SPOF*).
4. **Szenarien simulieren:** *Base Case* sauber halten, Varianten klonen (`+ Variante`), Termine/Status/Feinplanung anpassen, **Engpass-Assistent** oder optional den anonymisierten **KI-Round-Trip** nutzen und Varianten im Chart vergleichen.
5. **Präsentieren & nach Jira übertragen:** Im Reiter **Präsentation** (Fokus-Modus, Live-Drag-&-Drop, PDF-Druck) entscheiden und die Änderungen im Reiter **Änderungen** per Abhakliste, 1-Klick-Jira-Kommentar, CAB-Protokoll (MD) und Szenario-JSON abschließen.

---

## Screenshots

*(Alle Abbildungen zeigen den aktuellen Stand mit dem integrierten Beispiel-Portfolio.)*

| Ansicht | Beschreibung |
|---|---|
| ![Projekte-Übersicht](docs/screenshots/01-projekte-uebersicht.png) | **Projekte:** 5 KPI-Karten (inkl. *Ext. Budget*), Tabs *Geplante Projekte / Backlog* und kompakte Steuerungstabelle mit Pflicht-/Frist-Badges & Timeline. |
| ![Kapazität & Abteilungen](docs/screenshots/02-kapazitaet-und-abteilungen.png) | **Kapazitäts-Chart & Abteilungen:** Variable Projekt-Kapazitätslinie (Urlaube/Eintritt/Vertrag/Overrides), Überlast-Chips, Engpass-Assistent und 5 Analyse-Tabs. |
| ![Skills & SPOF](docs/screenshots/07-skills-spof-analyse.png) | **Skills & SPOF:** Skill-Pool-Auslastung mit Kennzeichnung fehlender Kompetenzen (`0 Pers.`) und Single Points of Failure (`1 Pers.`). |
| ![Engpass-Assistent](docs/screenshots/08-engpass-assistent.png) | **Engpass-Assistent:** Deterministische Entlastungsvorschläge nach niedrigstem Score mit Live-KPI-Vorschau und Schutz von Pflichtprojekten/Fristen. |
| ![Projekt-Detail-Drawer](docs/screenshots/03-projekt-detail-drawer.png) | **Projekt-Detail-Panel (Drawer):** Ressourcen-Zuweisung mit Skill-Match, Feinplanung (Profil, Teilzeitraum, Monats-PT), Governance/CAB und Termine. |
| ![Präsentation Gantt](docs/screenshots/04-praesentation-gantt.png) | **Präsentation (Executive-Gantt):** Synchronisierte Monats-/Quartalsachse, Heute-Linie, optionale SVG-Abhängigkeitspfeile, Live-Simulation, Fokus-Modus & PDF-Druck. |
| ![Organisation & Kapazitäten](docs/screenshots/05-organisation-kapazitaeten.png) | **Organisation & Kapazitäten:** 5 Tabs im Entwurfsmodus (*Abteilungen*, *Teams*, *Personen*, *Urlaube* inkl. Feiertagen, *Projekt-Layer*). |
| ![Änderungen Checkliste](docs/screenshots/06-aenderungen-checkliste.png) | **Änderungen (Jira-Checkliste):** Vorher/Nachher-Diff, Abhakliste, 1-Klick-Key/-Kommentar, CAB-Protokoll (MD) und Entscheidungsliste (CSV). |
| ![Import/Export & KI](docs/screenshots/09-import-export-ki.png) | **Import / Export & KI-Round-Trip:** Jira-CSV, Szenario-JSON, Kapazitäten-Vorlage sowie anonymisierter KI-Export (ohne PII) mit Prompt und Re-Import. |

---

## Funktionsübersicht

- **Jira-Structure-CSV-Import & Delta-Merge:** 16 gemappte Spalten, automatische Trennzeichen- (`;` / `,`) und Datums-Erkennung (`DD.MM.YYYY`, `YYYY-MM-DD`), `IssueType`-Filter gegen Doppelzählungen, Einheiten-Umrechnung (`PT`, `Stunden ÷ 8`, `Sekunden ÷ 28.800`), Jira-Prioritäts-Mapping sowie Delta-Re-Import mit Erhalt von IDs, Szenarien, Governance-Daten und manuellen Zuweisungen.
- **5 spezialisierte Ansichten:** *Projekte* (inkl. Backlog & 5 Analyse-Tabs), *Präsentation (Gantt)*, *Änderungen (Jira-Checkliste)*, *Organisation & Kapazitäten* und *Import / Export*.
- **Kapazitäts- & Verteilungsmodell:** Abteilungen → Teams → Personen (`Intern`/`Extern`, Eintrittsdatum, Vertragsende, lokaler Tagessatz, Monats-Overrides), Urlaube (Person × Monat-Matrix & Zeitraum-Assistent), Feiertage (inkl. DE-Loader), werktagsgenaue Verteilung mit 4 Profilen (`linear`, `frontloaded`, `backloaded`, `bell`) und individueller Personen-Feinplanung.
- **Simulation, Governance & Kaskaden:** Bis zu 5 Szenario-Varianten mit Overlay-Linie im Chart, Ad-hoc *What-If*-Projekte, globales Undo/Redo (`Strg+Z`/`Strg+Y`), Pflichtschutz (*Mandatory*), harte Fristen (`hardDeadline`), Entweder-oder-Gruppen (`exclusiveGroup`), Abhängigkeits-Kaskaden & Zyklenerkennung, regelbasierter **Engpass-Assistent**.
- **Datenschutzgerechte Exporte & KI-Round-Trip:** Szenario-JSON, unabhängige Kapazitäten-Vorlage (JSON), Entscheidungsliste (CSV), CAB-Protokoll (Markdown), Querformat-PDF-Druck sowie aggregierter **KI-Export ohne Personenbezug** inkl. Analyse-Prompt und validiertem Vorschlag-Import.

---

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

Produktions-Build:

```powershell
npm run build
```

Automatisierte Unit-Tests (Vitest, inkl. PII-Leak-Guard für den KI-Export):

```powershell
npm test
```

## Einzelne Offline-HTML-Datei bauen (Single-File)

Um die komplette App ohne Webserver als eigenständige, per Doppelklick startbare HTML-Datei zu erzeugen:

```powershell
npm run build:singlefile
```

Das Ergebnis liegt unter `dist/portfolio-capacity-simulator.html` (CSS und JS vollständig eingebettet, 100% offline nutzbar). Der Build führt `tsc --noEmit` (inkrementell gecacht), `esbuild` (JS-Bundling) und Tailwind/PostCSS parallel aus.

## Automatische GitHub Releases

Der Workflow [release.yml](.github/workflows/release.yml) baut `dist/portfolio-capacity-simulator.html` automatisch auf GitHub Actions und hängt die Datei direkt an ein GitHub Release an:

- **Per Git-Tag:**

  ```powershell
  git tag v1.4.0
  git push origin v1.4.0
  ```

- **Manuell:** In GitHub unter **Actions → Release Single-File HTML → Run workflow** auslösen.

> **Hinweis zur Node-Kompatibilität:** Die Dev-Dependencies (`vite@8`, `typescript@5.9`, `tailwindcss@3.4`, `@types/node@26`, `esbuild@0.28`) setzen **Node.js `22.12+` / `26 LTS`** voraus.
