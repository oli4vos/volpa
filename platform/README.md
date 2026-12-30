# Scheidingsplatform

Werkplek voor scheidingsprofessionals. Per dossier: gegevens, stukken, geld, afspraken en documenten, met steeds één volgende stap.

Statisch, zonder build en zonder afhankelijkheden. Openen: `python3 -m http.server 8000` in de hoofdmap, dan `http://127.0.0.1:8000/platform/`. Tests: `npm test` in deze map.

## Indeling

| Bestand | Taak |
|---|---|
| `js/model.js` | Vorm van een dossier, onderwerpen met modelteksten, stukkenlijst, voorbeelddossier |
| `js/reken.js` | Alimentatienormen, indexering, duur, verdeling. Elk jaar bijwerken: `NORMEN` en `INDEXERING` |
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
- Afschermen vervangt namen, adressen en nummers die in het dossier staan. Vrije tekst kan nog herleidbaar zijn.
- Modelteksten en rekenregels zijn niet door een jurist gecontroleerd.
- De normen zijn die van 2026. De kinderalimentatie is een indicatie: zonder bijzondere lasten, kindgebonden budget en samengestelde gezinnen.

Lettertypen: Geist en Newsreader, SIL Open Font License, zie `fonts/LICENSE`.
