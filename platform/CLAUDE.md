# Scheidingsplatform: werkafspraken

Lees eerst `README.md` in deze map (indeling, omgevingen, beperkingen) en `../AGENTS.md`.

## Doel

Een heel makkelijk en intuïtief programma, afgestemd op scheidingsprofessionals. Veel automatiseren en standaardiseren. Bij twijfel wint eenvoud van extra functies.

## Uitgangspunten

- Schermtekst in gewoon Nederlands, kort, zonder vakjargon waar dat kan. Vormgeving volgt `../DESIGN.md`.
- Geen frameworks, build of backend zonder expliciete opdracht.
- De Volpa-website in de hoofdmap blijft bestaan naast het platform. Wijzig, verplaats of verwijder voor platformwerk niets buiten `platform/`. Terugzetten: `../WEBSITE-TERUGZETTEN.md`.
- De assistent stelt voor, de professional kiest. Rekenen en controleren gebeurt in vaste code, niet met AI.
- Persoonsgegevens gaan eerst door `afschermer` in `js/ai.js`. Bronnen komen alleen uit `js/bronnen.js`.
- Alleen verzonnen gegevens in voorbeelden en tests. Deze repository is openbaar.

## Controleren

`npm test` in deze map en `npm run audit:style` in de hoofdmap. Loop schermwijzigingen na in de browser, op desktop en op 375 px, licht en donker.

## Nog open

De eigenaar wil nu eerst automatisering van het proces. Inhoud (alimentatienormen 2027, tienjaarsregel, modelteksten) wacht tot daarom wordt gevraagd.

- Beveiligde versie met inloggen, versleutelde opslag en logboek. Nodig voor echte dossiers en voor een cliëntportaal. Hierover is nog niet besloten.
- Antwoorden van de assistent zijn alleen met nagebootste antwoorden getest.
- Modelteksten juridisch laten controleren. Alimentatienormen 2027 toevoegen in `js/reken.js`.
- Uitzoeken of de tienjaarsregel voor partneralimentatie (geboren op of voor 1 januari 1970) nog geldt voor verzoeken vanaf 2027.
- Ontbreekt nog ten opzichte van de markt: digitaal ondertekenen, uren en facturen, koppeling met een agenda (een los agendabestand kan wel), koppeling met Split-Online of INA, voorwaarden in eigen sjablonen.
