# QULORA – getrennte Mahlzeiten
- Früh: pro Standort Schwabach/Roth ein Gericht und die tatsächlich verkaufte Anzahl je Datum. Null ist ein gültiger Wert, leer bedeutet nicht erfasst. Eine erneute Erfassung am selben Datum aktualisiert den jeweiligen Standort.
- Mittag: Übersicht über dokumentierte Hauptlinien Fastfood, Grünwerk, Crossover und Gerichtshistorie. Frühstücks-/ZV-Beobachtungen werden in den Mittagsstatistiken ausgeschlossen. Unbekannte historische Gesamtzahlen werden nicht automatisch einer Mahlzeit zugewiesen. Historische MetriQ-Importe müssen an echten Beispielen geprüft werden, bevor mehrere Standorte/Zeiträume rückwirkend eindeutig aufgeteilt werden können.
- Bestehende Prognosefunktionen sind unter „Prognose & weitere Planung“ erreichbar. Sie bleiben Vorschläge, keine Produktionsanweisung.
- Eigenständiges, helles QULORA-Analyse-Cockpit mit Smaragdgrün, neutralen weißen Karten, horizontalen Wochentagsdiagrammen, flacher Navigation und optionalem Dunkelmodus. Die bestehende Datengrundlage bleibt erhalten.
- Lokale Speicherung bleibt unter demselben QULORA-Schlüssel. Frühstücksdaten werden als `morningSpecials` im bisherigen JSON-Backup gespeichert. Keine neue Datenbank oder Produktionsbereitstellung.
- Tests: `node tests/meal-periods.cjs`; Browser: `npm install --no-save --ignore-scripts playwright@1.62.1`, `npx playwright install chromium`, `node tests/browser.cjs`.

- Angezeigte Durchschnittsportionen sind kaufmännisch auf ganze Essen gerundet; intern bleibt die Berechnung ungerundet.
