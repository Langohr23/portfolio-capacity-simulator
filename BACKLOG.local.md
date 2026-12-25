# Feature-Backlog (lokal)


## Priorität Hoch

## Ideen / Mittelfristig

## Später / Nice-to-have

## Erledigt

- [x] **Personen-Feinplanung auf Zuweisungen (`ProjectAssignment`, `ProjectDetailDrawer.tsx`, `capacityEngine.ts`):** Opt-in pro Person mit Stufe 1 (eigenes `effortProfile` + optionaler Teilzeitraum `startDate`/`endDate`) und Stufe 2 (optionale manuelle Monats-PT `monthlyEffort` inkl. „Aus Profil vorbelegen“). Wandert bei Projekt-Verschiebung, Drag & Drop, Kaskade, Auto-Entzerrung und KI-Patch automatisch mit; voll berücksichtigt in Chart, Heatmaps, Drill-Down und anonymisiertem KI-Export

- [x] **Regelbasierter Engpass-Assistent (`src/utils/levelingEngine.ts`, `AutoLevelPreviewModal.tsx`):** Deterministische Entlastungsvorschläge unter Wahrung von `isMandatory`, `hardDeadline` und `dependencies` (nach niedrigstem `score`), einzeln an-/abwählbar mit KPI-Vorschau und Übernahme ins Szenario oder als neue Variante (Einstieg im Überlastungs-Banner des Kapazitäts-Charts)
- [x] **KI-Round-Trip / Patch-Import (`src/utils/aiPatchImporter.ts`, `AiPatchImportCard.tsx`, `DataManagementView.tsx`):** Import und Validierung anonymisierter JSON-Vorschläge (`key`, `startDate`, `endDate`, `status`, `reason` — inkl. Markdown-Codeblock-Extraktion) mit Diff-/KPI-Vorschau, Pflicht-/Frist-Warnungen und Übernahme ins Szenario oder als neue What-If-Szenario-Variante
- [x] **Interaktives Gantt (`PresentationView.tsx`):** Horizontales Verschieben per Drag & Drop (mit CAB-Guard & Kaskaden-Vorschau), vertikale „Heute“-Linie sowie optional einblendbare SVG-Abhängigkeitspfeile (Konflikte rot markiert)

- [x] **Wählbarer Planungs-Startmonat & Quartalsansicht:** Optionales `horizonStartMonth` (`YYYY-MM`) mit Schnell-Reset „Ab heute“ in `TopControlBar.tsx` sowie Umschalter `Monate / Quartale` in Abteilungs-/Team-/Personen-/Skill-Heatmaps und `PresentationView.tsx`
- [x] **Werktags-Verteilung & Aufwandsprofile:** Durchgehende Werktags-Verteilung (Mo–Fr, inkl. optionaler Feiertagsliste & DE-Feiertage-Loader in `VacationsTab.tsx`) sowie Aufwandsprofile pro Projekt (`linear`, `frontloaded`, `backloaded`, `bell`) im `ProjectDetailDrawer.tsx`
- [x] **Zeitlich begrenzte Kapazitäten (Eintrittsdatum & Monats-Overrides):** Optionales `startDate` und `capacityOverrides` (`gross`, `runPct`) pro Person in `getPersonBaseNetCapacityForMonth` sowie Pflege in `PeopleTab.tsx` und `PersonVacationModal.tsx`
- [x] **Skill-Bedarf & Skill-Gap-Analyse:** Optionale `requiredSkills` pro Projekt, `Skill-Match`-Hervorhebung im `ProjectDetailDrawer.tsx` und neuer Tab *Skills & SPOF* (`SkillGapOverview.tsx`) mit Warnungen bei fehlenden Skills, SPOF (Headcount = 1) und Engpässen
- [x] **Optionale externe Kosten / Budget-Sicht:** Optionales `dayRate` (€/PT) für externe Ressourcen (strikt ausgeschlossen im KI-Export!) mit Kosten-/Delta-Spalte im `ScenarioComparisonPanel.tsx` und optionaler 5. KPI-Karte `Ext. Budget (Horizont)` in `KpiCards.tsx`

- [x] **Jira-CSV Delta-Re-Import (`src/utils/csvMerger.ts`, `CsvImportModal.tsx`):** Update-/Merge-Modus per Ticket-Key (`+Neu`, `~Geändert`, `=Unverändert`, `!Nicht im Export`) mit aufklappbarer Diff-Vorschau, Erhalt von CAB-Metadaten/manuellen Zuweisungen, Umgang mit fehlenden Tickets (`Beibehalten` / `Entfernen`) und Erhalt aktiver What-If-Szenarien
- [x] **Ad-hoc „What-If“-Projekte anlegen & duplizieren (`CreateProjectModal.tsx`):** Szenario-spezifische What-If-Projekte (`isWhatIf`, `ScenarioVariant.addedProjects`), Einstieg in Projekttabelle & Backlog, Duplizieren & Löschen im `⋯`-Menü sowie `What-If`-Badges in Tabelle, Backlog, Gantt, Änderungsliste & CSV-Export
- [x] **Team-Heatmap & klickbarer Engpass-Drill-Down (`TeamWorkloadOverview.tsx`, `MonthBottleneckModal.tsx`):** Eigener Analyse-Tab *Teams* (inkl. Überlastungs-Badge & Urlaubsanzeige) sowie Klick auf Monatszellen (Abteilungen, Teams, Personen, Chart/Überlastungs-Badges) mit Projektliste nach PT-Anteil und Direktaktionen (`-1M`, `+1M`, `Pause`, `Details`)
- [x] **Varianten-Dialog mit Name & Kurzbeschreibung (`ScenarioMetaModal.tsx`, `ScenarioComparisonPanel.tsx`, `TopControlBar.tsx`):** Beim Anlegen (Klonen) und Bearbeiten von Szenario-Varianten lassen sich Name und Kurzbeschreibung (`description?`) pflegen, validieren, in der Vergleichstabelle sowie als Header-Tooltip anzeigen und in `localStorage`/Szenario-JSON persistieren
- [x] **Modularisierung `App.tsx` & `CapacityConfigView.tsx`:** Gekoppelte Filter-Logik in `src/hooks/usePortfolioFilters.ts`, Szenario-Verlaufsstack in `src/hooks/useScenarioHistory.ts` und alle 5 Stammdaten-Tabs (`LayersTab`, `DepartmentsTab`, `VacationsTab`, `PeopleTab`, `TeamsTab`) nach `src/components/capacity-config/` ausgelagert
- [x] **Globales Undo / Redo (`Strg+Z` / `Strg+Y`):** Atomarer Szenario-Verlaufsstack (max. 30 Schritte, deaktiviert in Eingabefeldern & Modalen) inkl. `Rückgängig`-/`Wiederholen`-Buttons mit Aktions-Tooltip in `TopControlBar.tsx`, einheitlichen `commitProjectChange`-Aktionen und Hook-Unit-Tests
- [x] **Abwärtskompatibilität bereinigt (`storage.ts`, `scenarioIO.ts`, `capacityIO.ts`, `scenarioHelpers.ts`, `portfolio.ts`, `App.tsx`):** Legacy-Fallbacks (`v4`/`v5`-Migration, `projectPct`-Import-Fallback, top-level `appliedChangeIds` und Pre-Multi-Szenario-Synthese) entfernt
- [x] **Versionsnummer korrigiert (`src/utils/scenarioIO.ts`):** Rückgabe in `parseScenarioJson` von `version: 5` auf `version: 6` angeglichen
- [x] **Urlaube in der Abteilungs-Heatmap (`capacityEngine.ts`, `DepartmentWorkloadOverview.tsx`):** `baseNetCapacity`, `vacationPt` und `totalVacationPtInHorizon` werden berechnet und in Tooltip sowie Monatszellen/Unterzeile angezeigt
- [x] **Dokumentation aktualisiert (`README.md`):** Multi-Szenario-Vergleich, CAB-Governance, Abhängigkeits-Kaskaden, erweiterter KI-Export und `npm test` ergänzt
- [x] **KI-Export angereichert (`anonymizedExporter.ts`, `DataManagementView.tsx`):** `isMandatory`, `hardDeadline`, `exclusiveGroup` (ohne Freitextnotizen) und monatliche `vacationPT` in JSON/CSV ergänzt sowie Button „Mit Analyse-Prompt kopieren“ hinzugefügt
- [x] **Vitest-Test-Suite (`src/utils/__tests__/`):** Kern-Unit-Tests für `capacityEngine`, `dependencyEngine`, `csvImporter`, `scenarioHelpers`, `storage`/`scenarioIO` sowie PII-Leak-Guard für `anonymizedExporter` angelegt
- [x] **Automatischer CI-Build-Check (`.github/workflows/ci.yml`):** Bei Push/PR auf `main` automatisch `npm ci`, `npm test`, `npm run build` und `npm run build:singlefile` ausführen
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
