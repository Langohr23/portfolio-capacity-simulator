# Feature-Backlog (lokal)


## Priorität Hoch

- [ ] 

## Ideen / Mittelfristig

- [ ] Separater Präsentations-View (aufgeräumte Executive-Ansicht mit Gantt & Kapazitäten)
- [ ] Kapazitäts-Szenarien simulieren (z. B. +1 FTE / temporäre Team-Erweiterung vs. Ist-Bestand)
- [ ] Import und Export von kapazitäten mit allen Verwaltungskonfigurationen (z.B. Neue CSV importieren, Szenario speichernt etc.) auf eine Seite setzen
- [ ] Projekte nicht nur pausieren, sondern auch komplett aus der Planung herausnehmen können (ins Backlog setzen lassen und komplett beenden)


## Später / Nice-to-have

- [ ] Automatischer CI-Build-Check bei jedem Push auf `main` (`.github/workflows/ci.yml`)
- [ ] Abwesenheiten / Urlaubszeiten pro Person monatsgenau pflegen

## Erledigt

- [x] Umbenennung bei der Kapazitätsplanung: Aufteilung in Run % / Project % (= 100 %) inkl. sauberem Datenmodell `runPct` (`v2`)
- [x] Standard-Zuweisung für Jira-`Assignee`-Spalten im CSV-Import (`Projektleiter` / `PL + Bearbeiter` / `Nur Bearbeiter`, gespeichert im `localStorage`)
- [x] Projektleiter-Zuordnung (teamübergreifend aus allen Teams, ohne doppelte PT-Anrechnung, inkl. CSV-Import/Export & Änderungs-Diff)
- [x] Reiter „Änderungen“ mit Vorher/Nachher-Diff, Abhakliste, 1-Klick-Kopieren und optionaler Jira-Basis-URL
- [x] Eigenständiger JSON-Export & -Import für Kapazitäten (Teams & Personen)
