# Feature-Backlog (lokal)


## Priorität Hoch

- [ ] 

## Ideen / Mittelfristig

- [ ] **UI-Übersichtlichkeit – Schritt 2 (Einheitlicher Projekt-Detail-Drawer):** `ProjectAssignmentModal`, `ProjectDetailsModal` und Notiz-Edit zu einem rechten Slide-Over-Panel (3 Tabs: *Ressourcen · Governance & CAB · Termine & Status*) zusammenlegen; `CabDecisionModal` bleibt als reiner Pflicht-Schutz-Guard.
- [ ] **UI-Übersichtlichkeit – Schritt 3 (Projekttabelle & Chart entschlacken):** Ruhigere Farbhierarchie/weniger Badges, kompakte Personenanzeige, seltene Zeilen-Aktionen (`Ins Backlog`, `Zurücksetzen`) im `⋯`-Kontextmenü, optionaler Kompakt-Modus sowie integrierte Layer-Mix-Legende & `?`-Tooltips statt langer Untertitel.
- [ ] Projekte nicht nur pausieren, sondern auch komplett aus der Planung herausnehmen können (ins Backlog setzen lassen und komplett beenden)
- [ ] README um Screenshots der Anwendung erweitern



## Später / Nice-to-have

- [ ] **UI-Übersichtlichkeit – Paket 3 (Detail-Drawer):** Projekt-Detail-Panel (Slide-Over-Drawer rechts) statt Modal, um Personen, Projektleiter, Layer, Termine und Abhängigkeiten im Kontext von Chart & Tabelle zu bearbeiten.
- [ ] Automatischer CI-Build-Check bei jedem Push auf `main` (`.github/workflows/ci.yml`)
- [ ] Abwesenheiten / Urlaubszeiten pro Person monatsgenau pflegen

## Erledigt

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
