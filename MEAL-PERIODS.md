# QULORA – getrennte Mahlzeiten
- Früh: pro Standort Schwabach/Roth ein Gericht und die tatsächlich verkaufte Anzahl je Datum. Null ist ein gültiger Wert, leer bedeutet nicht erfasst. Eine erneute Erfassung am selben Datum aktualisiert den jeweiligen Standort.
- Mittag: Übersicht über dokumentierte Hauptlinien Fastfood, Grünwerk, Crossover und Gerichtshistorie. Frühstücks-/ZV-Beobachtungen werden in den Mittagsstatistiken ausgeschlossen. Unbekannte historische Gesamtzahlen werden nicht automatisch einer Mahlzeit zugewiesen. Historische MetriQ-Importe müssen an echten Beispielen geprüft werden, bevor mehrere Standorte/Zeiträume rückwirkend eindeutig aufgeteilt werden können.
- Bestehende Prognosefunktionen sind unter „Prognose & weitere Planung“ erreichbar. Sie bleiben Vorschläge, keine Produktionsanweisung.
- Eigenständiges, helles QULORA-Analyse-Cockpit mit Smaragdgrün, neutralen weißen Karten, horizontalen Wochentagsdiagrammen, flacher Navigation und optionalem Dunkelmodus. Die bestehende Datengrundlage bleibt erhalten.
- Lokale Speicherung bleibt unter demselben QULORA-Schlüssel. Frühstücksdaten werden als `morningSpecials` im bisherigen JSON-Backup gespeichert. Keine neue Datenbank oder Produktionsbereitstellung.
- Tests: `node tests/meal-periods.cjs`; Browser: `npm install --no-save --ignore-scripts playwright@1.62.1`, `npx playwright install chromium`, `node tests/browser.cjs`.

- Angezeigte Durchschnittsportionen sind kaufmännisch auf ganze Essen gerundet; intern bleibt die Berechnung ungerundet.

## 12.3 – Produktlinien-Prognose
- Angezeigte Prognose je Hauptlinie bzw. Früh-Standort: arithmetischer Mittelwert der vor dem Prognosedatum erfassten gleichen Wochentage; wenn keine vorliegen, aller zuvor erfassten Tage der Linie/des Standorts. 0 ist eine Beobachtung, fehlende Werte nicht. Keine fiktive Verteilung unklassifizierter Gesamtzahlen. Demo-Linien dürfen aus Demo-Gerichten abgeleitet werden. Die Auswahl des Tages ist unabhängig von der Erfassung.
- Verkaufshistorie und Datenpflege bleiben erreichbar; alte Trendauswertung, KI und automatische Produktionsplanung sind in der normalen Oberfläche ausgeblendet. Daten werden nicht entfernt.

## 12.4 – Minimalistische Planungsansicht
- Eine zusammenhängende Tabelle statt Einzelkarten; Betriebstag mit Wochentag, gemeinsame Spaltenüberschriften, kontrastreiche ganzzahlige Prognosen. Funktion und Datenmodell bleiben unverändert.

## 12.5 – Graphit und Limette
- Farbvariante C: Graphit (#292D29), Limette (#ACC447) als kleiner Akzent, nahezu Weiß (#F8F9F6). Auch der Dunkelmodus nutzt neutrale Graphitflächen. Datenlogik und Struktur der Prognosetabelle unverändert.
