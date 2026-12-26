# s1xdeck

Ein kostenloses Stream Deck auf deinem Handy. `s1xdeck` läuft auf deinem Windows-PC, das Handy zeigt die Knöpfe: Android mit einer App, iPhone und iPad in Safari.

**[Herunterladen auf s1xdeck.pages.dev](https://s1xdeck.pages.dev/?lang=de)** · [Discord](https://discord.gg/b2mmFze74r) · [English](README.md)

![s1xdeck am PC](site/public/bilder/de-pc.webp)

## Was geht

- **Live mit OBS:** ein Knopf startet Stream und Aufnahme und stoppt deine Sounds, ein anderer beendet beides. Alle Szenen als Liste oder je ein Knopf, Mikros wechseln. Dein Stream-Schlüssel bleibt in OBS, s1xdeck braucht ihn nie.
- **Stream-Overlays für OBS und TikTok LIVE Studio:** Alerts, Ziel, Countdown mit Szenenwechsel, Zähler, letzte Personen, Glücksrad, Cam-Rahmen, Social-Leiste und Umfrage im Chat. Jedes mit eigener Adresse, die nur auf deinem PC geht, mit Vorschau und „Testen“.
- **Twitch:** Titel und Kategorie, Marker, Umfrage, Vorhersage, Raid, Shoutout, Werbung mit Restzeit, Chat-Regeln und fertige Nachrichten per Knopf. Einmal verbinden unter Einstellungen → Twitch.
- **Ein Live-Chat** aus Twitch, YouTube und TikTok, am Handy, in einem eigenen Fenster und als durchsichtiges Overlay für den Stream. Rechtsklick auf eine Person: nur ihre Nachrichten zeigen, oder bannen und Timeout in der Ansicht der Plattform.
- **Musik:** Spotify im Stream als Overlay mit Cover, Lied, Künstler und Restzeit. Songtext auf deinem Bildschirm, auch über dem Spiel: Zeile für Zeile, als Karaoke oder als einzelne Wörter über den ganzen Bildschirm, in sieben Stilen.
- **Eigene Overlays:** Songtext, Zahlen und Lied unter einem Namen speichern, zum Beispiel eins je Spiel. Mit einem Tipp laden, als Code oder Datei weitergeben. Beim Verschieben hilft ein Raster.
- **Kamera-Mischpult:** jede Kamera vom PC als Knopf, dazu Klein, Fullcam, Reaction und Aus. Noch einmal drücken bringt sie genau an den alten Platz. Stream und Discord wechseln getrennt.
- **Discord:** Mikro, Ton, Kamera, Bildschirm teilen, auflegen, Soundboard. Mit einer Taste zwischen mehreren Kameras wechseln, auch mitten im Anruf.
- **Mischpult:** ein Regler für den PC, das Mikro und jedes Programm, das gerade Ton macht. Die Kanäle von OBS stehen darunter. Kanäle und ganze Kategorien lassen sich löschen und umsortieren. Alle Mikros auf einmal stumm, Mikro und Ausgabe aus einer Liste wählen.
- **Claude Code:** deine Chats am Handy lesen und schreiben, sehen was Claude gerade macht, erlauben oder ablehnen. Das Limit deines Abos im Blick.
- **Panik-Knopf, Abläufe, Automatik:** ein Druck macht Mikro stumm, Kamera aus und zeigt die Pause-Szene. Start und Ende vom Stream laufen als eine Kette. Regeln wie „Raid kommt, Sound spielt“. Chat und Bits vorlesen mit Wortfilter. Warnung am Handy bei stummem Mikro oder verlorenen Bildern.
- **So viele Knöpfe, wie du willst**, in jeder Größe, mit eigenen Bildern und mehreren Aktionen. Auch über Tasten am PC, zum Beispiel den Nummernblock. Einmal Rechtsklick wählt schnell aus, zweimal bearbeitet. Am Handy antippen, ziehen und vergrößern.
- **Seiten verschicken:** oben auf eine Seite lange drücken oder Rechtsklick, dann als Code oder Datei an Freunde. Programme, Geräte und Tasten von deinem PC gehen nicht mit, und wer sie einfügt, sieht vorher, was jeder Knopf macht.
- **Mehrere Handys**, jedes mit eigenem Dashboard und eigener Wahl, womit s1xdeck sich öffnet. Android geht auch am Kabel ohne WLAN, so viele Handys, wie du Anschlüsse hast. Die App merkt sich mehrere PCs. Dein Deck als Datei speichern und auf einem anderen PC laden.
- **In der Windows-Taskleiste und über dem Spiel:** verbundene Handys, Temperatur, Auslastung, Lautstärke. Rechtsklick darauf für alles Wichtige, ohne ein Fenster zu öffnen.
- **Bildschirm aus, PC läuft weiter:** Musik pausiert, Ton stumm, der PC arbeitet weiter. Eine Taste, die Maus oder der Knopf am Handy holt alles zurück.
- **Weihnachts-Edition** von Dezember bis Februar: Schnee, Lichterkette und Mützen überall. In den Einstellungen ausschaltbar.
- Deutsch und Englisch, eigene Farben. Neue Versionen melden sich und installieren sich mit einem Klick.

## Was nicht geht

- In Discord die Kamera ohne OBS wechseln: Das lässt Discord nicht zu. Mit OBS geht es: Der erste Druck richtet es ein (nicht während du live bist), dann wählst du in Discord einmal „OBS Virtual Camera“. OBS bleibt dafür klein neben der Uhr offen.
- YouTube und TikTok ohne ihre Webseite lesen: Du meldest dich einmal in einem Browserfenster an deinem PC an, und s1xdeck liest den Chat, der dort steht. Ändert sich die Seite, kann das bis zur nächsten Version ausfallen.
- Über das Internet benutzen. PC und Handy müssen im selben WLAN oder per USB verbunden sein. Die Verbindung ist nicht verschlüsselt (http), also nur im eigenen Netz benutzen.
- TikTok-Geschenke, Likes und Follower von selbst zählen. TikTok gibt sie an kein fremdes Programm heraus. Dafür gibt es Ziele und Zähler per Knopf.
- Umfragen, Vorhersagen und Werbung auf Twitch ohne Affiliate. Das erlaubt Twitch nicht. Die Umfrage im Chat geht immer.

## Datenschutz

Kein Konto, keine Werbung, kein Tracking. Das Programm spricht mit deinem Handy, mit den Diensten, die du verbindest (OBS, Discord, deine Chat-Plattformen, Claude Code), schickt mit eingeschaltetem Songtext Titel und Künstler an [lrclib.net](https://lrclib.net), und fragt einmal pro Minute s1xdeck.pages.dev nach einer neuen Version. Der QR-Code zum Verbinden führt über s1xdeck.pages.dev, damit die App aufgeht. Adresse und Code stehen hinter dem #, das schicken Browser nie mit. Einstellungen bleiben in `%APPDATA%\s1xdeck`, die Anmeldungen für den Chat in einem eigenen Browser-Profil auf deinem PC.

Windows zeigt beim ersten Start eine Warnung, weil das Programm keine bezahlte Signatur hat: **Weitere Informationen → Trotzdem ausführen**. Was das Programm macht, steht hier im Code.

Zugänge zu Discord und Twitch liegen nur auf deinem PC, von Windows verschlüsselt. Sie kommen nie aufs Handy, in ein Overlay oder in ein geteiltes Deck.

## Wenn etwas nicht geht

- **Eine Kamera bleibt schwarz:** Ein anderes Programm hält sie fest, oft Discord selbst. Wähl dort „OBS Virtual Camera“ und drück den Knopf noch einmal. Zwei USB-Kameras am selben Hub können zu viel sein, dann eine direkt am PC einstecken.
- **Das Deck dreht sich am iPhone nicht mit:** oben rechts nach unten wischen und das Schloss mit dem Pfeil ausschalten.
- **TikTok LIVE Studio zeigt ein Overlay nicht:** Unter jedem Overlay steht „TikTok LIVE Studio und andere Programme“. Kopier dort die Adresse und füg sie in LIVE Studio unter Quelle hinzufügen → Link ein. Wird sie nicht angenommen, nimm die Ersatz-Adresse mit https. s1xdeck muss vorher laufen.
- **Medal speichert keinen Clip:** In Medal unter Einstellungen → Hotkeys muss dieselbe Taste stehen wie beim Knopf (F8), und Medal muss dein Spiel gerade aufnehmen.
- **Handy findet den PC nicht:** s1xdeck in der Windows-Firewall erlauben und das WLAN in Windows auf „Privates Netzwerk“ stellen.
- **Tasten kommen in einem Spiel nicht an:** Läuft das Spiel als Administrator, muss s1xdeck das auch: beenden, dann Rechtsklick → **Als Administrator ausführen**.
- **iPhone-Symbol öffnet nichts mehr:** Der Router hat dem PC eine neue Adresse gegeben. QR-Code neu scannen und das Symbol neu anlegen. Dauerhaft hilft im Router „immer die gleiche IPv4-Adresse zuweisen“.

## Lizenz

Der Code ist zum Lesen da. Das fertige Programm darfst du kostenlos benutzen, den Code aber nicht kopieren, ändern oder weitergeben. Siehe [LICENSE](LICENSE).
