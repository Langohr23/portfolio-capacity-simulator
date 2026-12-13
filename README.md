# Portfolio Capacity Simulator

Reine Frontend-Web-Applikation für die lokale IT-Portfolio-Kapazitätsplanung auf Basis von **Jira-Structure-CSV-Exporten**. Alle Daten werden ausschließlich lokal im Browser verarbeitet und im `localStorage` gespeichert – ohne Backend, ohne Login und Read-Only gegenüber Jira.

## Kernfunktionen

- **Intelligenter Jira-Structure-CSV-Importer**
  - Drag-and-Drop-Upload mit automatischer Erkennung von Trennzeichen (`;` / `,`) sowie deutschen (`DD.MM.YYYY`) und englischen (`YYYY-MM-DD`) Datumsformaten.
  - 5-Zeilen-Vorschau und automatisches Fuzzy-Spalten-Mapping (`Key`, `Title` inkl. Einrückungs-Bereinigung, `IssueType`, `Layer`, `Team`, `StartDate`, `EndDate`, `Effort`, `Score`, `Dependencies`) mit manueller Korrektur.
  - `IssueType`-Filter gegen Doppelzählungen durch Sub-Tasks sowie Einheiten-Umrechnung (`Personentage (PT)`, `Stunden ÷ 8`, `Jira Sekunden ÷ 28.800`).
  - Integriertes **Beispiel-Portfolio** (15 IT- & Security-Projekte) sowie Download einer Beispiel-CSV.
- **Kapazitäts-Konfiguration & Personenplanung**
  - Planung auf **Personen- und Teamebene**: Einzelpersonen mit individueller Monats-Kapazität (Brutto-PT, Run & Compliance %, TechDebt %) und Spezialthemen/Skills pflegen; Team-Kapazitäten berechnen sich automatisch aus den zugeordneten Personen.
  - Multi-Personen-Zuweisung pro Projekt mit individuellen PT-Anteilen (auch teamübergreifend) sowie CSV-Import von `Bearbeiter`/`Assignee`-Spalten.
  - Monatliche **Personen-Auslastungs-Heatmap** zum sofortigen Erkennen von Spezialisten-Engpässen (`> 100 %`).
  - Lineare Verteilung des Aufwands aktiver Projekte auf überlappende Monate (12, 15 oder 18 Monate Horizont); ungeplante Themen landen im **Unscheduled / Backlog** und lassen sich per Klick einplanen.
- **Interaktives Dashboard & Export**
  - Filter nach Team/Rolle und Portfolio-Layer, Szenario-Vergleich (**Original CSV-Stand** vs. **Simuliertes Szenario**) und KPI-Karten.
  - Gestapeltes Balkendiagramm (Recharts) nach Portfolio-Layer mit Netto-Kapazitätslinie und Überlastungs-Warnungen (`> 100 %`).
  - Sortierbare Projekt-Steuerungstabelle mit Status-Toggle (**Aktiv/Pausiert**), monatlicher Verschiebung (`-1M` / `+1M`), Abhängigkeitskonflikt-Warnungen und **CSV-Export der Entscheidungsliste** zur manuellen Pflege in Jira.
  - Vollständiger **Szenario-Export und -Import als JSON-Datei** (inkl. aller Simulationseinstellungen und Team-Kapazitäten) zum dauerhaften Archivieren oder Teilen verschiedener Planungsstände.

## Tech-Stack

- React 18 & TypeScript
- Tailwind CSS
- Recharts
- Lucide Icons
- PapaParse

## Lokal starten

```powershell
npm install
npm run dev
```

Für einen Produktions-Build:

```powershell
npm run build
```

## Einzelne Offline-HTML-Datei bauen (Single-File)

Um die komplette App ohne Webserver als eigenständige, per Doppelklick startbare HTML-Datei zu erzeugen:

```powershell
npm run build:singlefile
```

Das Ergebnis liegt anschließend unter `dist/portfolio-capacity-simulator.html` (CSS und JS vollständig eingebettet, 100 % offline nutzbar).

## Automatische GitHub Releases

Der Workflow [release.yml](.github/workflows/release.yml) baut `dist/portfolio-capacity-simulator.html` automatisch auf GitHub Actions und hängt die Datei direkt an ein GitHub Release an:

- **Per Git-Tag:**

  ```powershell
  git tag v1.0.0
  git push origin v1.0.0
  ```

- **Manuell:** In GitHub unter **Actions → Release Single-File HTML → Run workflow** auslösen.

> **Hinweis zur Node-Kompatibilität:** Die Dev-Dependencies (`vite@2.9.18`, `typescript@4.9.5`, `tailwindcss@3.3.3`, `@types/node@14.18.63`) sind aktuell auf Kompatibilität mit **Node `v14.15.0`** gepinnt. Bei einem Umstieg auf eine aktuelle Node-LTS-Version können diese Pakete bei Bedarf aktualisiert werden.
