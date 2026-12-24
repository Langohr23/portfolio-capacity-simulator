# Feature-Backlog (lokal)


## Priorität Hoch

- [ ] 

## Ideen / Mittelfristig

- [ ] Kapazitäts-Szenarien simulieren (z. B. +1 FTE / temporäre Team-Erweiterung vs. Ist-Bestand)
- [ ] Import und Export von kapazitäten mit allen Verwaltungskonfigurationen (z.B. Neue CSV importieren, Szenario speichernt etc.) auf eine Seite setzen
- [ ] Projekte nicht nur pausieren, sondern auch komplett aus der Planung herausnehmen können (ins Backlog setzen lassen und komplett beenden)
- [ ] Explizite Mandatory-Logik im Simulator: Mandatory/Compliance-Vorhaben (z. B. Audits, Security/Regulatorik) im Simulator klar kennzeichnen und gegen versehentliches Pausieren/Verschieben in What-If-Szenarien absichern (z. B. durch Warnhinweis oder Sperre), während Grow/Transform-Vorhaben flexibel simuliert werden.
- [ ] README um Screenshots der Anwendung erweitern



## Später / Nice-to-have

- [ ] Automatischer CI-Build-Check bei jedem Push auf `main` (`.github/workflows/ci.yml`)
- [ ] Abwesenheiten / Urlaubszeiten pro Person monatsgenau pflegen

## Erledigt

- [x] Exakte, taggenaue Anpassung von Start- und Enddatum per Datumswähler (in Projekttabelle, Backlog-Einplanung und Live-Präsentation) zusätzlich zur `-1M`/`+1M`-Verschiebung inkl. Diff in *Änderungen* & CSV-Export
- [x] Abteilungsebene oberhalb der Teams (Portfolio & PM, Applications, Netzwerk, Service & Lizenzen) inkl. Abteilungs-Heatmap, globalem Filter, optionaler Personen-Zuordnung & Gantt-Gruppierung (`v3`)
- [x] Interne vs. externe Ressourcen pro Person (inkl. Dienstleister, Vertragsende, `Alle / Intern / Extern`-Filter, Vertragsende-Warnungen in der Heatmap & JSON/LocalStorage-Support)
- [x] Separater Präsentations-View (Executive-Ansicht mit synchronisiertem Gantt & Kapazitäten, Fokus-Modus, Live-Simulation und PDF-Druckansicht)
- [x] Umbenennung bei der Kapazitätsplanung: Aufteilung in Run % / Project % (= 100 %) inkl. sauberem Datenmodell `runPct` (`v2`)
- [x] Standard-Zuweisung für Jira-`Assignee`-Spalten im CSV-Import (`Projektleiter` / `PL + Bearbeiter` / `Nur Bearbeiter`, gespeichert im `localStorage`)
- [x] Projektleiter-Zuordnung (teamübergreifend aus allen Teams, ohne doppelte PT-Anrechnung, inkl. CSV-Import/Export & Änderungs-Diff)
- [x] Reiter „Änderungen“ mit Vorher/Nachher-Diff, Abhakliste, 1-Klick-Kopieren und optionaler Jira-Basis-URL
- [x] Eigenständiger JSON-Export & -Import für Kapazitäten (Teams & Personen)
