# Scheidingsplatform

Werkplek voor scheidingsprofessionals. Per dossier: gegevens, stukken, geld, afspraken en documenten, met steeds één volgende stap.

Statisch, zonder build en zonder afhankelijkheden. Openen: `python3 -m http.server 8000` in de hoofdmap, dan `http://127.0.0.1:8000/platform/`. Tests: `npm test` in deze map.

## Indeling

| Bestand | Taak |
|---|---|
| `js/model.js` | Vorm van een dossier, onderwerpen met modelteksten, stukkenlijst, voorbeelddossier |
| `js/reken.js` | Alimentatienormen, indexering, duur, verdeling. Elk jaar bijwerken: `NORMEN` en `INDEXERING` |
| `js/praktijk.js` | Eigen teksten, sjablonen, huisstijl, vaste taken en invulvelden |
| `js/automaat.js` | Taken per fase, voorwerk en opvolging van taken, gesprekken, documenten die het dossier volgen, werkvoorraad |
| `js/berichten.js` | Vaste berichten aan beide partners, bijlagen, maillink en agendabestand |
| `js/aanvullen.js` | Gegevens uit een intake, mail of notitie halen en toetsen |
| `js/regels.js` | Vaste controle, termijnen, volgende stap |
| `js/documenten.js` | Documenten, Word-export, inlezen van pdf en Word |
| `js/ai.js` | Afschermen van persoonsgegevens, opdrachten, toetsen van antwoorden |
| `js/bronnen.js` | Vaste bronnenlijst waar de assistent uit mag citeren |
| `js/opslag.js` | Opslag en AI per omgeving |
| `js/app.js` | Schermen en bediening |

## Omgevingen

- Op claude.ai: dossiers privé per persoon, assistent via het Claude-account van de gebruiker.
- Als losse pagina, ook op GitHub Pages: opslag in de browser, geen assistent.

## Nog niet geschikt voor echte dossiers

- Er is geen eigen server met inloggen, versleuteling, logboek en verwerkersovereenkomst.
- Afschermen vervangt namen, adressen en nummers die in het dossier staan. Bij het invullen uit een stuk gaan nieuwe namen en adressen leesbaar naar de assistent. Vrije tekst kan nog herleidbaar zijn.
- Modelteksten en rekenregels zijn niet door een jurist gecontroleerd.
- De normen zijn die van 2026. De kinderalimentatie is een indicatie: zonder bijzondere lasten, kindgebonden budget en samengestelde gezinnen.

Lettertypen: Geist en Newsreader, SIL Open Font License, zie `fonts/LICENSE`.

## Automatisering

- Vaste taken komen één keer per dossier, zodra de fase is bereikt. Wie een taak verwijdert, krijgt hem niet terug.
- Een document volgt het dossier tot iemand de tekst wijzigt of het document definitief maakt.
- De assistent schrijft nooit zelf in het dossier bij het inlezen van een stuk. De gebruiker vinkt aan wat klopt; overschrijvingen en citaten die niet in het stuk staan, staan uit.
- Een vaste taak zet het werk klaar: een ingevuld bericht met bijlagen, een document of het plannen van een gesprek. Per taak te kiezen in Mijn praktijk (`maakt` in `werkwijze`).
- Meldt de gebruiker een bericht als verstuurd, dan gaat de taak af, staat de tekst vast en volgt de opvolgtaak (`daarna` in `js/berichten.js`). Herinneren aan stukken herhaalt zich tot alles binnen is.
- Elk gesprek levert een uitnodiging met agenda en na afloop een verslagtaak op. Verzetten of schrappen na een uitnodiging zet ook dat bericht klaar.
- Notities en eigen taken komen nooit in een bericht, agenda of verslag: die gaan naar beide partners.
- Verzenden gebeurt niet vanuit het platform. De gebruiker verstuurt zelf vanuit het eigen mailprogramma.
