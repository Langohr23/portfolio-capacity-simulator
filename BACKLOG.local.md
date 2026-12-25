# Feature-Backlog (lokal)


## Priorität Hoch

- [ ] 

## Ideen / Mittelfristig

- [ ] 



## Später / Nice-to-have

- [ ] Automatischer CI-Build-Check bei jedem Push auf `main` (`.github/workflows/ci.yml`)

## Erledigt

- [x] **Abwesenheiten / Urlaubszeiten pro Person monatsgenau pflegen:** `vacations: Record<string, number>` im Datenmodell (`v6`), automatische Werktags-Verteilung (`Mo–Fr`) über Zeitraum-Assistent, Matrix-Tab **Urlaube** unter *Organisation & Kapazitäten*, Schnellzugriff-Dialog direkt an der Personen-Heatmap, transparente Heatmap-/Chart-Markierung, Kapazitäts-Begrenzung auf min. `0 PT` sowie Persistenz in `localStorage`, Kapazitäten-JSON und Szenario-JSON

- [x] **KI-Export (ohne Personenbezug):** Aggregierter Export (`src/utils/anonymizedExporter.ts`) ohne Personennamen, Personen-IDs, Projektleiter, Dienstleister, Notizen oder Jira-URLs — mit Team-/Abteilungs-/Skill-Pools, Intern/Extern-Aufteilung, JSON-Download, Zwischenablage-Kopie, reduzierter CSV-Projektliste, Option „Projekttitel auslassen“ und Vorschau in *Import / Export & Datenverwaltung*
- [x] `README.md` um 6 aktuelle Screenshots der Anwendung (mit Beispiel-Portfolio unter `docs/screenshots/`) erweitert
- [x] **UI-Übersichtlichkeit – Schritt 3 (Projekttabelle, Chart & Header entschlacken):** Kompakt-/Details-Toggle in der Projekttabelle, ruhigere Badges & vollständige Personen-Namen, `⋯`-Kontextmenü pro Zeile, integrierte Layer-Mix-Legende mit schlankem 6px-Balken, einzeiliges Überlastungs-Banner sowie `?`-Tooltips statt langer Untertitel
- [x] **UI-Übersichtlichkeit – Schritt 2 (Einheitlicher Projekt-Detail-Drawer):** `ProjectAssignmentModal`, `ProjectDetailsModal` und Notiz-Edit in einem rechten Slide-Over-Panel (`ProjectDetailDrawer`, 3 Tabs: *Ressourcen · Governance & CAB · Termine & Status*) zusammengeführt; `CabDecisionModal` bleibt als reiner Pflicht-Schutz-Guard
- [x] **UI-Übersichtlichkeit – Schritt 1 (Header & 3-Zonen-Layout):** Schlanke 2-Zeilen-Kopfzeile mit Filter-Popover & entfernbaren Filter-Chips, kompakte KPIs & ein-/umschaltbares Kapazitäts-Chart nach oben über die Projekttabelle sowie gemeinsamer Analyse-Tab-Container (*Abteilungen / Personen / Szenario-Vergleich / Backlog*) mit Überlastungs-Badges
- [x] Eigenständige Ansicht „Import / Export & Datenverwaltung“ getrennt von „Organisation & Kapazitäten“ (Jira-CSV, Szenario-JSON, Kapazitäts-Vorlage, Entscheidungsliste-CSV, Jira-Basis-URL & lokaler Browser-Reset) inkl. aufgeräumter Kopfzeile
- [x] Konfigurierbare Projekt-Layer inkl. Defaults (*Mandatory / Compliance*, *TechDebt*, *Grow*, *Transform*, *Run*), Reihenfolge, Farben, CSV-Auto-Erkennung, Zuweisungsdialog-Dropdown, Änderungs-Diff & JSON-Export/-Import (`v4`)
- [x] Exakte, taggenaue Anpassung von Start- und Enddatum per Datumswähler (in Projekttabelle, Backlog-Einplanung und Live-Präsentation) zusätzlich zur `-1M`/`+1M`-Verschiebung inkl. Diff in *Änderungen* & CSV-Export
- [x] Abteilungsebene oberhalb der Teams (Portfolio & PM, Applications, Netzwerk, Service & Lizenzen) inkl. Abteilungs-Heatmap, globalem Filter, optionaler Personen-Zuordnung & Gantt-Gruppierung (`v3`)
- [x] Interne vs. externe Ressourcen pro Person (inkl. Dienstleister, Vertragsende, `Alle / Intern / Extern`-Filter, Vertragsende-Warnungen in der Heatmap & JSON/LocalStorage-Support)
- [x] Separater Präsentations-View (Executive-Ansicht mit synchronisiertem Gantt & Kapazitäten, Fokus-Modus, Live-Simulation und PDF-Druckansicht)
- [x] Umbenennung bei der Kapazitätsplanung: Aufteilung in Run % / Project % (= 100 %) inkl. sauberem Datenmodell `runPct` (`v2`)
- [x] Standard-Zuweisung für Jira-`Assignee`-Spalten im CSV-Import (`Projektleiter` / `PL + Bearbeiter` / `Nur Bearbeiter`, gespeichert im `localStorage`)
- [x] Projektleiter-Zuordnung (teamübergreifend aus allen Teams, ohne doppelte PT-Anrechnung, inkl. CSV-Import/Export & Änderungs-Diff)
- [x] Reiter „Änderungen“ mit Vorher/Nachher-Diff, Abhakliste, 1-Klick-Kopieren und optionaler Jira-Basis-URL
- [x] Eigenständiger JSON-Export & -Import für Kapazitäten (Teams & Personen)
