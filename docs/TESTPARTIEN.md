# Testpartien mit Menschen

Ablauf und Fragebogen für Issue #7. Die Simulation (`docs/balance/`) misst, wie stark ein Bot mit einer Karte spielt, nicht, ob sie Spaß macht oder verständlich ist. Das sollen die Testpartien zeigen. Auf den Antworten bauen #13 (Kundschafter umbauen oder lassen) und #14 (neue Karten) auf.

## Ablauf

1. **Wer**: möglichst gemischt, Leute, die selten Schach spielen, und Leute mit Vereins- oder Online-Erfahrung. Einige sollten das Spiel noch nie gesehen haben.
2. **Einstieg beobachten**: Neue starten ohne Erklärung. Nicht helfen, nur notieren, wo sie hängen bleiben.
3. **Partien**: je Paar mindestens drei Online-Partien auf zwei echten Geräten: Spiegelpartie, Abwechselnd wählen, Freie Wahl.
4. **Kundschafter**: Er muss in genug Partien vorkommen, sonst lässt sich #13 nicht entscheiden. In der Freien Wahl nimmt ihn darum immer eine Seite.
5. **Direkt danach**: Nach jeder Partie füllt jeder Teil A aus, am Ende einmal Teil B. Replay-Link jeder Partie mitschicken lassen.

## Fragebogen

Zum Kopieren in eine Nachricht oder ein Formular. Dauer etwa fünf Minuten. „Weiß ich nicht“ ist eine gute Antwort. Bitte keine privaten Daten eintragen.

### Teil A: nach jeder Partie

1. Welche Karten hattest du (Evolution, Held, Champion)?
2. Wie ging die Partie aus (gewonnen, verloren, remis)?
3. Welche deiner Karten hast du eingesetzt?
4. Falls du eine Karte nicht eingesetzt hast: warum nicht (vergessen, nicht verstanden, kein guter Moment, lohnt sich nicht)?
5. Welche Karte hat die Partie am stärksten beeinflusst, deine oder die des Gegners?
6. Gab es einen Moment, in dem du nicht verstanden hast, was passiert ist? Welchen?
7. Wie viel Spaß hat die Partie gemacht (1 = keinen, 5 = sehr viel)?
8. Replay-Link der Partie:

### Teil B: einmal am Ende

1. Wie gut spielst du Schach (selten, gelegentlich, regelmäßig, im Verein oder mit Wertung)?
2. Welche Karte fühlt sich zu stark an, und warum?
3. Welche Karte fühlt sich zu schwach oder überflüssig an, und warum?
4. Welche Karte hast du erst spät oder gar nicht verstanden?
5. Hattest du den Kundschafter? Wofür hast du ihn eingesetzt?
6. Hättest du statt des Kundschafters lieber eine andere Karte gehabt? Welche?
7. Welches Format hat dir am besten gefallen (Spiegelpartie, Abwechselnd wählen, Freie Wahl)?
8. Was fehlt dir bei den Karten?
9. Würdest du morgen noch eine Partie spielen? Was müsste sich ändern, falls nicht?
10. Was haben wir nicht gefragt?

## Auswertung

- Je Karte zählen: gespielt, eingesetzt, zu stark, zu schwach, nicht verstanden. Einzelstimmen sind Hinweise, keine Beweise.
- **Nicht verstanden** heißt zuerst Text oder Anzeige verbessern, nicht den Kartenwert ändern.
- **Zu stark oder zu schwach** mit den Berichten in `docs/balance/` vergleichen. Weichen Gefühl und Simulation ab, die Replays ansehen.
- **Kundschafter**: Umbauen spricht dafür, wenn ihn die meisten nicht einsetzen oder keinen Zweck nennen können. Lassen spricht dafür, wenn mehrere von sich aus einen sinnvollen Einsatz beschreiben. Die Entscheidung kommt in #13.
- Zusammenfassung ohne Namen als Kommentar in #7.
