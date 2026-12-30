// Haalt gegevens uit een aangeleverde tekst. De assistent stelt voor, deze module toetst, de professional kiest.
import { datumNL, euro } from './reken.js';
import { VORMEN, SOORTEN, ONDERWERPEN, relevante, nodigeStukken, voornaam, nieuwId } from './model.js';

const PARTIJ = { naam: ['naam'], geboren: ['geboortedatum', 'datum'], geboorteplaats: ['geboorteplaats'], adres: ['adres'], beroep: ['beroep'], bruto: ['bruto per jaar', 'geld'], nbi: ['netto besteedbaar per maand', 'geld'], pensioen: ['pensioen bij'], aowDatum: ['AOW-datum', 'datum'] };
const VELDEN = {
  ...Object.fromEntries([0, 1].flatMap((i) => Object.entries(PARTIJ).map(([k, [naam, type]]) => [`partijen.${i}.${k}`, { naam, type, i }]))),
  'relatie.vorm': { naam: 'Soort relatie', type: 'vorm' }, 'relatie.datum': { naam: 'Start van de relatie', type: 'datum' }, 'relatie.plaats': { naam: 'Plaats van het huwelijk' }, 'relatie.peildatum': { naam: 'Peildatum', type: 'datum' },
  'relatie.verzoek': { naam: 'Verzoek ingediend', type: 'datum' }, 'relatie.beschikking': { naam: 'Datum beschikking', type: 'datum' }, 'relatie.inschrijving': { naam: 'Datum inschrijving', type: 'datum' }, 'kosten.nbgi': { naam: 'Netto gezinsinkomen per maand', type: 'geld' },
};
const lees = (d, pad) => pad.split('.').reduce((o, k) => o?.[k], d);
const s = (x) => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '').trim();
const isDatum = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x);
const isGeld = (x) => /^\d{1,10}(\.\d{1,2})?$/.test(x);
const toon = (v, type) => (type === 'datum' ? datumNL(v) : type === 'geld' ? euro(Number(v)) : type === 'vorm' ? VORMEN[v] : v);
const plat = (x) => x.toLowerCase().replace(/[\s\u00a0]+/g, ' ').replace(/[“”„"'’‘]/g, '').trim();

export const opdrachtAanvullen = (d, tekst) => `Haal uit het onderstaande stuk de gegevens die in een scheidingsdossier horen. Neem alleen over wat er letterlijk staat. Reken niets uit, vul niets aan en gok niet. Bij twijfel over wie bedoeld is: laat weg.

Partij 0 is ${voornaam(d, 0)}, partij 1 is ${voornaam(d, 1)}.
Toegestane velden: ${Object.keys(VELDEN).join(', ')}.
relatie.vorm is een van: ${Object.entries(VORMEN).map(([k, v]) => `${k} (${v})`).join('; ')}.
Soorten bezit of schuld: ${Object.keys(SOORTEN).join(', ')}.
Onderwerpen voor afspraken: ${relevante(d).map((o) => `${o.id} (${o.naam})`).join('; ')}.
Stukken: ${nodigeStukken(d).map((x) => `${x.id} (${x.naam})`).join('; ')}.
Datums als JJJJ-MM-DD, of de code die in de tekst staat. Bedragen als getal zonder punten of euroteken. Een maandbedrag is geen jaarbedrag.
Een afspraak neem je alleen op als partijen het eens zijn. Een wens van één van hen is een taak: "Bespreken: ...".

<stuk>
${tekst}
</stuk>

Antwoord met alleen JSON. Laat lijsten leeg als er niets is. citaat is steeds de letterlijke passage uit het stuk.
{"velden":[{"pad":"","waarde":"","citaat":""}],"kinderen":[{"naam":"","geboren":"","betrokken":"","citaat":""}],"vermogen":[{"soort":"","omschrijving":"","waarde":"","schuld":"","citaat":""}],"afspraken":[{"onderwerp":"","tekst":"","citaat":""}],"taken":[{"tekst":"","datum":"","citaat":""}],"stuk":"id van het soort stuk dat dit zelf is, of leeg"}`;

/** Laat alleen geldige, nieuwe gegevens door. Wat iets overschrijft of geen echt citaat heeft, staat uit. */
export function toetsVoorstellen(ruw, d, invoer) {
  if (!ruw || typeof ruw !== 'object') throw new Error('Het antwoord had niet de juiste vorm.');
  const bron = plat(invoer), uit = [], rij = (k) => (Array.isArray(ruw[k]) ? ruw[k].filter((x) => x && typeof x === 'object').slice(0, 60) : []);
  const voeg = (v, citaat, oud = '') => { const c = s(citaat), klopt = !!c && bron.includes(plat(c).replace(/[.…]+$/, '')); uit.push({ id: nieuwId(), ...v, citaat: c, citaatKlopt: klopt, oud, aan: klopt && !oud }); };
  const gehad = new Set();
  for (const x of rij('velden')) {
    const pad = s(x.pad), w = s(x.waarde), v = Object.hasOwn(VELDEN, pad) ? VELDEN[pad] : null;
    if (!v || !w || gehad.has(pad) || w.length > 300 || /\[[A-Z_]+\]/.test(w)) continue; // onherleidbare code
    if ((v.type === 'datum' && !isDatum(w)) || (v.type === 'geld' && !isGeld(w)) || (v.type === 'vorm' && !Object.hasOwn(VORMEN, w))) continue;
    const nu = String(lees(d, pad) ?? ''); if (plat(nu) === plat(w)) continue;
    gehad.add(pad);
    // 'gemeenschap' is de beginwaarde van een nieuw dossier, geen keuze van de professional.
    const oud = nu && !(pad === 'relatie.vorm' && !d.relatie.datum) ? toon(nu, v.type) : '';
    voeg({ soort: 'veld', pad, waarde: w, label: v.i === undefined ? v.naam : `${voornaam(d, v.i)}: ${v.naam}`, toon: toon(w, v.type) }, x.citaat, oud);
  }
  for (const x of rij('kinderen')) {
    const naam = s(x.naam).slice(0, 80), geboren = isDatum(s(x.geboren)) ? s(x.geboren) : ''; if (!naam) continue;
    const eerste = (n) => plat(n).split(' ')[0]; if (d.kinderen.some((k) => eerste(k.naam) === eerste(naam))) continue;
    voeg({ soort: 'kind', waarde: { naam, geboren, betrokken: s(x.betrokken) }, label: 'Kind toevoegen', toon: `${naam}${geboren ? `, geboren op ${datumNL(geboren)}` : ''}` }, x.citaat);
  }
  for (const x of rij('vermogen')) {
    const soort = Object.hasOwn(SOORTEN, s(x.soort)) ? s(x.soort) : 'overig', omschrijving = s(x.omschrijving).slice(0, 120), waarde = isGeld(s(x.waarde)) ? s(x.waarde) : '', schuld = isGeld(s(x.schuld)) ? s(x.schuld) : '';
    if (!omschrijving || d.vermogen.some((v) => plat(v.omschrijving) === plat(omschrijving))) continue;
    voeg({ soort: 'post', waarde: { soort, omschrijving, waarde, schuld }, label: `${SOORTEN[soort]} toevoegen`, toon: [omschrijving, waarde && `waarde ${euro(Number(waarde))}`, schuld && `schuld ${euro(Number(schuld))}`].filter(Boolean).join(', ') }, x.citaat);
  }
  for (const x of rij('afspraken')) {
    const o = relevante(d).find((y) => y.id === s(x.onderwerp)), tekst = s(x.tekst); if (!o || !tekst) continue;
    voeg({ soort: 'afspraak', waarde: { id: o.id, tekst }, label: `Afspraak: ${o.naam.toLowerCase()}`, toon: tekst }, x.citaat, d.afspraken[o.id]?.tekst || '');
  }
  for (const x of rij('taken')) {
    const tekst = s(x.tekst).slice(0, 200), datum = isDatum(s(x.datum)) ? s(x.datum) : ''; if (!tekst || d.taken.some((t) => plat(t.tekst) === plat(tekst))) continue;
    voeg({ soort: 'taak', waarde: { tekst, datum }, label: 'Taak', toon: tekst + (datum ? `, voor ${datumNL(datum)}` : '') }, x.citaat);
  }
  const st = nodigeStukken(d).find((y) => y.id === s(ruw.stuk) && y.status !== 'binnen');
  if (st) uit.push({ id: nieuwId(), soort: 'stuk', waarde: st.id, label: 'Stuk is binnen', toon: st.naam, citaat: '', citaatKlopt: true, oud: '', aan: false });
  return uit;
}
export function neemOver(d, lijst, herkomst) {
  for (const v of lijst.filter((x) => x.aan)) {
    if (v.soort === 'veld') { const k = v.pad.split('.'), l = k.pop(); lees(d, k.join('.'))[l] = v.waarde; }
    if (v.soort === 'kind') d.kinderen.push({ id: nieuwId(), ...v.waarde });
    if (v.soort === 'post') d.vermogen.push({ id: nieuwId(), eigendom: 'samen', naar: '', bron: herkomst, ...v.waarde });
    if (v.soort === 'afspraak') { const a = d.afspraken[v.waarde.id] ??= {}; a.tekst = v.waarde.tekst; a.status = 'besproken'; }
    if (v.soort === 'taak') d.taken.push({ id: nieuwId(), klaar: false, ...v.waarde });
    if (v.soort === 'stuk') d.stukken[v.waarde] = { ...(d.stukken[v.waarde] || {}), status: 'binnen' };
  }
}
