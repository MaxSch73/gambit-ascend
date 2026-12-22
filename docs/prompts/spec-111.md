# Prompts zur Umsetzung von Spec #111

Nacheinander starten, jeden in einer neuen Session, sobald der PR des vorigen Blocks live ist. Entscheidungen und Kriterien stehen in #111 und den Tickets darunter.

## Block 2

```
/mattpocock-skills:implement-spec Spec #111, nur Block 2: #129 bis #140 und #6.

Prüfe zuerst, dass Block 1 gemergt und live ist; #127 darf offen sein.
Entferne bei #6 die alte Abhängigkeit von #7. Frag mich gleich am Anfang nach dem Cloudflare-Schritt für #6 und arbeite inzwischen weiter; #6 hält den Block nicht auf.
Ein Integrations-Branch von frischem origin/main, ein PR. Opus als Subagent-Modell für #129 bis #133, #135, #136 und #6, für den Rest Sonnet.
Fertig heißt: alle Kriterien der Tickets erfüllt, code-review ohne offene Punkte, CI grün, PR gemergt, Schema und Edge Functions von dir eingespielt, live geprüft. Nenne mir am Ende, was offen oder ungeprüft ist.
```

## Block 3

```
/mattpocock-skills:implement-spec Spec #111, nur Block 3: #141 bis #151.

Prüfe zuerst, dass Block 2 gemergt und live ist; #6 und #127 dürfen offen sein. Ist #6 offen, beschreibt #151 TURN als geplant.
Ein Integrations-Branch von frischem origin/main, ein PR. Opus als Subagent-Modell für #141, #142, #145 und #150, für den Rest Sonnet.
Fertig heißt: alle Kriterien der Tickets erfüllt, code-review ohne offene Punkte, CI grün, PR gemergt, live geprüft. Nenne mir am Ende, was offen oder ungeprüft ist.
```

## Lizenz (#127), sobald alle Mitwirkenden zugestimmt haben

```
/mattpocock-skills:implement Issue #127. Die Zustimmung aller Mitwirkenden liegt vor: <Link oder Text einfügen>. Eigener Branch von frischem origin/main, ein PR, mergen bei grüner CI.
```

## Abbruch

Bricht eine Session ab, denselben Prompt neu starten und anhängen:

```
Mach auf dem vorhandenen Integrations-Branch weiter, prüfe zuerst, was schon erledigt ist.
```
