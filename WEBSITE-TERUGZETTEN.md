# De Volpa-website terugzetten

De website en het scheidingsplatform staan naast elkaar in deze repository:

| Onderdeel | Plek | Adres op GitHub Pages |
|---|---|---|
| Website van Volpa | hoofdmap | `/volpa/` |
| Scheidingsplatform | `platform/` | `/volpa/platform/` |

Het platform vervangt de website niet en gebruikt er geen bestanden van. `npm test` in `platform/` controleert dat.

## Vastgelegde versies

| Versie | Commit |
|---|---|
| Website met de huidige Atelier-stijl, 21 november 2026 | `28cce45c8f54507e30b91e2aae92c63c915180a7` |
| Website van vóór het nieuwe ontwerp, 19 november 2026 | `b31f93cd9785e252f147285d0b5d3c1b5e428297` |

Beide staan in de geschiedenis van `main`. Herschrijf die geschiedenis niet (geen force-push naar `main`).

## Terugzetten naast het platform

In de hoofdmap, op een nieuwe branch:

```
git switch -c website-terugzetten
git restore --staged --worktree --overlay --source=28cce45c8f54507e30b91e2aae92c63c915180a7 -- .
git diff --cached --stat
```

Dit zet elk bestand van de website terug zoals het toen was. `platform/` en later toegevoegde bestanden blijven staan. Wijzigingen die na deze versie in bestaande websitebestanden zijn gemaakt, worden overschreven: bekijk de uitkomst van `git diff --cached` voordat je vastlegt. Leg nog niet vastgelegd werk eerst vast.

Eén bestand terugzetten kan ook: vervang de punt aan het eind door de bestandsnaam, bijvoorbeeld `index.html`.

## Alleen bekijken

```
git worktree add ../volpa-oud 28cce45c8f54507e30b91e2aae92c63c915180a7
```

De oude website staat dan in de map `volpa-oud`, zonder dat er hier iets verandert.
