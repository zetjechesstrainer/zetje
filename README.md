# Zetje

Gratis schaken tegen de computer, met coach, ranked, 10.000 puzzels en een tutorial.

**Downloaden of spelen:** https://zetjechesstrainer.github.io/zetje/download.html

Werkt op telefoon en laptop, ook zonder internet.

## Bronnen en licenties

- Stockfish 19 lite (`engine/`), ongewijzigd: GNU GPL v3, zie `engine/Copying.txt`. Broncode: https://github.com/nmrugg/stockfish.js en https://github.com/official-stockfish/Stockfish
- Puzzels (`puzzles.js`): Lichess open database, CC0, geselecteerd door https://github.com/Iamsdt/chess
- Lettertype Bricolage Grotesque: SIL Open Font License, zie `font-LICENSE.txt`

De coaches zijn fan-made en alleen geïnspireerd op speelstijlen. De echte spelers werken niet mee aan dit spel.

## Online spelen

Online gebruikt Firebase (Authentication en Realtime Database). `online/net-src.js` is de broncode van `net.js`, `online/database.rules.json` zijn de beveiligingsregels. Spelers kiezen een bijnaam en een wachtwoord; er wordt geen e-mailadres gevraagd. In een partij kunnen vrienden berichten typen; onbekenden kunnen alleen vaste berichten sturen. De chat wordt na de partij gewist. Een account verwijderen kan in het spel zelf.
