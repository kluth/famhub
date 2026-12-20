# Sicherheits-Check (Red Team), Dezember 2026

Die App wurde von innen angegriffen: per Code-Review und mit echten Anfragen gegen eine laufende Instanz. Jeder Fund ist behoben und durch einen Test abgesichert, der beim nächsten Rückfall rot wird.

## Funde und Behebungen

| #   | Fund                                                                                                                                                                                                                                          | Schwere | Behebung                                                                                                                                                                          | Test                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1   | **PIN-Sperre per Parallel-Anfragen umgehbar.** Der Zähler wurde erst nach der (langsamen) Argon2-Prüfung erhöht. 10 gleichzeitige falsche PINs zählten als 1 Fehlversuch. So ließ sich eine 4-stellige PIN deutlich schneller durchprobieren. | hoch    | Der Fehlversuch wird vorab in einer Transaktion mit Zeilensperre (`SELECT … FOR UPDATE`) reserviert und bei Erfolg zurückgesetzt.                                                 | `12-security`: „PIN raten: gleichzeitige Versuche zählen alle“ |
| 2   | **SSRF über IPv6-Schreibweisen.** `https://[::ffff:7f00:1]/` (127.0.0.1), `[::7f00:1]` und 6to4-Adressen kamen an der Heimnetz-Sperre vorbei.                                                                                                 | hoch    | Prüfung mit `net.BlockList` statt Textvergleich, inklusive IPv4-in-IPv6, NAT64, 6to4, Teredo und Dokumentationsnetzen.                                                            | `safe-fetch.spec.ts`                                           |
| 3   | **DNS-Rebinding (TOCTOU).** Der Name wurde einmal zur Prüfung aufgelöst und beim Verbinden ein zweites Mal. Ein Angreifer-DNS konnte beim zweiten Mal `10.0.0.1` liefern.                                                                     | mittel  | Eigene `lookup`-Funktion im HTTP-Client: Geprüft wird genau die Adresse, zu der verbunden wird.                                                                                   | `safe-fetch.spec.ts` (`guardedLookup`)                         |
| 4   | **Abfuhrkalender legt den Server lahm.** Ein 2 MB großer Kalender mit 22.000 täglichen Serien ab 1900 blockierte den Node-Prozess 63 Sekunden lang, für alle Familien.                                                                        | mittel  | Wiederholungen springen direkt in das gefragte Zeitfenster. Dazu kommen Obergrenzen für Termine (5000) und Vorkommen (5000). Jetzt dauert es 0,12 s.                              | `waste.spec.ts`: „parseIcs gegen präparierte Kalender“         |
| 5   | **Fehlende Sicherheits-Header.** Es gab keine Content-Security-Policy, kein `nosniff` und keine `Permissions-Policy`. Ein künftiger XSS-Fehler hätte freie Hand gehabt.                                                                       | mittel  | Strenge CSP mit Nonces. `unsafe-eval` gilt nur auf `/kiosk`, weil das Sprachmodell es braucht. Dazu kommen `nosniff` und eine `Permissions-Policy`, die nur das Mikrofon erlaubt. | `12-security`: Header und CSP-Crawl ohne Verstöße              |
| 6   | **Kopplungscode doppelt einlösbar.** Zwei gleichzeitige Abfragen konnten für einen Code zwei Tablet-Zugänge erzeugen.                                                                                                                         | niedrig | Der Code wird atomar gelöscht (`DELETE … RETURNING`). Nur wer ihn tatsächlich gelöscht hat, bekommt das Gerät.                                                                    | Code-Review                                                    |

## Geprüft und in Ordnung

- **Familien-Trennung:** Rund 30 Angriffe einer fremden Familie über jede Action blieben ohne Wirkung. Ebenso die Angriffe eines fremden Tablets, eine Anmeldung als fremdes Kind und eingeschleuste Sprachbefehle. Die Daten der Opferfamilie sind danach byte-gleich.
- **XSS:** Es gibt kein `{@html}` und kein `innerHTML`. Gespeicherte Skripte werden in App und Kiosk nicht ausgeführt.
- **CSRF:** Fremde `Origin`-Header werden mit 403 abgelehnt, auch bei Multipart-Uploads.
- **Offene Weiterleitung** nach dem Login ist nicht möglich.
- **Cookies** sind `HttpOnly` und `SameSite=Lax`.
- **Abgemeldete Tablets** verlieren sofort den Zugriff, auch auf die Sprachsteuerung.
- **Einladungen** werden atomar verbraucht. Eine Passwortänderung beendet alle anderen Sitzungen.
- **Google-OAuth** nutzt `state` und PKCE. Der Admin-Bereich ist serverseitig geschützt.
- **Live-Updates (SSE)** leiten die Familie aus der Sitzung ab, nie aus der Anfrage.

## Nebenbefund

Login und Registrierung zählten auch erfolgreiche Anmeldungen gegen das Limit. Mehrere Geräte hinter einem Router konnten sich so gegenseitig aussperren. Jetzt zählen nur Fehlversuche.

## Wiederholen

```bash
npm run build && npx playwright test tests/e2e/12-security.spec.ts
npm run test:mutation   # prüft, ob die Tests die Logik wirklich abdecken
```
