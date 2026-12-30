// Werk dat het platform zelf doet: taken klaarzetten, documenten bijwerken en stukken bewaken.
import { vandaag, plusDagen, dagenTussen, datumNL } from './reken.js';
import { praktijk, standaardtekst, termijnStukken } from './praktijk.js';
import { BERICHTEN, isVastBericht, bijlagesoorten } from './berichten.js';
import { fase, nieuwId, minderjarig, gehuwd, nodigeStukken, relevante, dossiernaam, komende } from './model.js';
import { SOORTEN_DOC, maakDocument, docnaam } from './documenten.js';
import { vingerafdruk, termijnen } from './regels.js';

export const afdruk = (d, soort, gesprek) => vingerafdruk(maakDocument(d, soort, { vast: true, gesprek }));
/** Een document is onaangeroerd zolang niemand de tekst heeft gewijzigd. */
export const onaangeroerd = (doc) => !!doc.bron && !doc.vast && !doc.verstuurd && doc.eigen === false;
/** Taken die vervallen zodra het dossier laat zien dat het werk gedaan is. */
const conceptenVast = (d) => { const l = d.documenten.filter((x) => ['plan', 'convenant'].includes(x.soort)); return l.length > 0 && l.every((x) => x.vast); };
const GEDAAN_ALS = {
  stukken: (d) => nodigeStukken(d).every((s) => s.status === 'binnen'),
  concept: (d) => conceptenVast(d) || !!d.relatie.verzoek, 'na:conceptmail': (d) => conceptenVast(d) || !!d.relatie.verzoek,
  tekenen: (d) => !!d.relatie.verzoek, 'na:tekenmail': (d) => !!d.relatie.verzoek,
  berusting: (d) => !!d.relatie.inschrijving,
};
const taak = (d, tekst, datum, auto) => { const t = { id: nieuwId(), tekst, datum, klaar: false, auto }; d.taken.push(t); return t; };
const dagenNa = (s) => Math.min(3650, Math.max(0, Math.round(Number(s.dagen)) || 0));
/** Een vaste taak is overbodig als het gesprek al gepland is, of als elk gesprek zijn eigen verslagtaak krijgt. */
const overbodig = (d, s) => (s.maakt === 'gesprek' ? komende(d).length > 0 || (s.id === 'kennismaking' && d.gesprekken.length > 0) : s.maakt === 'verslagmail' && d.gesprekken.length > 0);
const bijGesprek = (soort) => soort === 'uitnodiging' || soort === 'verzet';

/** Brengt één dossier bij. Geeft true als er iets is veranderd. Herhalen verandert niets. */
export function automatiseer(d) {
  let anders = false;
  const gedaan = d.automatisch ??= {}, f = fase(d);
  for (const s of praktijk.werkwijze) {
    if (Number(s.fase) !== f || gedaan[s.id] || !s.tekst.trim()) continue;
    if ((s.als === 'kinderen' && !minderjarig(d).length) || (s.als === 'gehuwd' && !gehuwd(d))) continue;
    gedaan[s.id] = true; anders = true;
    if (GEDAAN_ALS[s.id]?.(d) || overbodig(d, s)) continue;
    if (s.id === 'stukken' && Object.values(d.stukken).some((x) => x.gevraagdOp)) continue; // al verstuurd
    taak(d, s.tekst.trim(), plusDagen(vandaag(), dagenNa(s)), s.id);
  }
  const open = nodigeStukken(d).filter((s) => s.status === 'gevraagd' && s.gevraagdOp), her = d.taken.find((t) => t.auto === 'nabellen' && !t.klaar);
  if (open.length) {
    const datum = plusDagen(open.map((s) => s.gevraagdOp).sort()[0], termijnStukken());
    if (gedaan.nabellen !== datum) { gedaan.nabellen = datum; anders = true; if (her) her.datum = datum; else taak(d, 'Herinnering sturen: er ontbreken nog stukken', datum, 'nabellen'); }
  } else if (her && !nodigeStukken(d).some((s) => s.status === 'gevraagd')) { her.klaar = true; anders = true; }
  const verslag = praktijk.werkwijze.find((s) => s.maakt === 'verslagmail' && s.tekst.trim());
  for (const g of d.gesprekken) {
    const uit = `uitnodiging:${g.id}`, na = `verslag:${g.id}`, geweest = g.datum < vandaag();
    if (!geweest && !gedaan[uit]) { gedaan[uit] = true; anders = true; taak(d, 'Uitnodiging met agenda versturen', vandaag(), uit); }
    if (geweest && d.taken.some((t) => [uit, `verzet:${g.id}`].includes(t.auto) && !t.klaar)) { ruimUitnodiging(d, g.id); anders = true; }
    if (verslag && g.datum <= vandaag() && !gedaan[na]) { gedaan[na] = true; anders = true; taak(d, verslag.tekst.trim(), plusDagen(g.datum, dagenNa(verslag)), na); }
  }
  // Eén keer afvinken: wie de taak daarna weer openzet, houdt hem open.
  for (const t of d.taken) if (!t.klaar && t.auto && !gedaan[`af:${t.id}`] && Object.hasOwn(GEDAAN_ALS, t.auto) && GEDAAN_ALS[t.auto](d)) { t.klaar = gedaan[`af:${t.id}`] = true; anders = true; }
  // Een klaarstaande stukkenmail heeft geen zin meer als er niets meer te vragen is.
  const over = d.documenten.filter((x) => !(onaangeroerd(x) && STUKKENMAIL[x.soort] && !STUKKENMAIL[x.soort](d).length));
  if (over.length !== d.documenten.length) { d.documenten = over; anders = true; }
  for (const x of d.documenten) if (onaangeroerd(x)) {
    if (isVastBericht(x.soort)) {
      const g = d.gesprekken.find((y) => y.id === x.gesprek); if (bijGesprek(x.soort) && !g) continue;
      const t = maakDocument(d, x.soort, { gesprek: g }); if (t !== x.tekst) { x.tekst = t; x.bron = afdruk(d, x.soort, g); x.gewijzigd = vandaag(); anders = true; }
      continue;
    }
    const nu = afdruk(d, x.soort);
    if (nu !== x.bron) { const t = maakDocument(d, x.soort); if (!t) continue; x.tekst = t; x.bron = nu; x.gewijzigd = vandaag(); anders = true; }
  }
  return anders;
}

export function nieuwDocument(d, soort, { gesprek, taak: bij } = {}) {
  const titel = docnaam(d, soort), n = d.documenten.filter((y) => y.titel.replace(/ \d+$/, '') === titel).length;
  const x = { id: nieuwId(), soort, titel: n ? `${titel} ${n + 1}` : titel, tekst: maakDocument(d, soort, { gesprek }), bron: ['verslag', 'afzegging'].includes(soort) ? '' : afdruk(d, soort, gesprek), eigen: false, gewijzigd: vandaag(), ...(gesprek ? { gesprek: gesprek.id } : {}), ...(bij ? { taak: bij } : {}) };
  d.documenten.push(x);
  return werkBijlagenBij(d, x);
}
export const STUKKENMAIL = { stukkenbrief: (d) => nodigeStukken(d).filter((s) => s.status !== 'binnen'), herinnering: (d) => nodigeStukken(d).filter((s) => s.status === 'gevraagd') };
/** Zorgt bij het openen van een bericht dat elke bijlage die de tekst noemt er ook echt is. */
export function werkBijlagenBij(d, x) {
  if (!isVastBericht(x.soort) || x.verstuurd) return x;
  const gesprek = d.gesprekken.find((g) => g.id === x.gesprek);
  x.bijlagen = bijlagesoorten(d, x.soort).map((s) => (d.documenten.find((y) => y.soort === s && x.bijlagen?.includes(y.id)) || bijlage(d, s, gesprek)).id);
  return x;
}
/** Gebruikt het nieuwste document dat er al is. Een verslag hoort bij precies één gesprek, of is anders van de laatste week. */
const verslagPast = (x, gesprek) => !x.gestuurd && (gesprek ? x.gesprek === gesprek.id : !x.gesprek && dagenTussen(x.gewijzigd, vandaag()) <= 7);
function bijlage(d, soort, gesprek) {
  return d.documenten.filter((x) => x.soort === soort && (soort !== 'verslag' || verslagPast(x, gesprek))).pop() || nieuwDocument(d, soort, { gesprek });
}
const bestaat = (m) => m === 'gesprek' || isVastBericht(m) || Object.hasOwn(SOORTEN_DOC, m) || praktijk.sjablonen.some((s) => `eigen-${s.id}` === m && s.tekst.trim());
/** Wat er klaarkomt als je een taak oppakt; leeg als het een gewone taak is. */
export function maaktVan(t) {
  if (!t.auto) return '';
  const [k, van] = t.auto.split(':'), m = k === 'nabellen' ? 'herinnering' : van ? { uitnodiging: 'uitnodiging', verzet: 'verzet', afzegging: 'afzegging', verslag: 'verslagmail' }[k] : praktijk.werkwijze.find((s) => s.id === k)?.maakt;
  return m && bestaat(m) ? m : '';
}
const zelfdeGesprek = (x, t) => !t.auto.includes(':') || !x.gesprek || t.auto.endsWith(`:${x.gesprek}`);
export const klaargezet = (d, t) => d.documenten.find((x) => !x.verstuurd && (x.taak === t.id || (!x.taak && x.bron && isVastBericht(x.soort) && x.soort === maaktVan(t) && zelfdeGesprek(x, t))));
/** Doet het voorwerk van een taak en geeft het document terug dat open moet. */
export function pakOp(d, t) {
  const soort = maaktVan(t), al = klaargezet(d, t); if (al) { al.taak = t.id; return werkBijlagenBij(d, al); }
  if (!soort || soort === 'gesprek') return null;
  if (Object.hasOwn(SOORTEN_DOC, soort)) return bijlage(d, soort);
  return nieuwDocument(d, soort, { taak: t.id, gesprek: d.gesprekken.find((g) => t.auto.endsWith(`:${g.id}`)) || (soort === 'uitnodiging' ? komende(d)[0] : undefined) });
}
/** De professional heeft het bericht verstuurd: taak af, opvolging klaar. */
export function verstuurd(d, doc) {
  doc.verstuurd = vandaag();
  for (const x of d.documenten) if (x.soort === 'verslag' && doc.bijlagen?.includes(x.id)) x.gestuurd = vandaag();
  const t = d.taken.find((x) => x.id === doc.taak) || d.taken.find((x) => !x.klaar && maaktVan(x) === doc.soort && (!doc.gesprek || x.auto.endsWith(`:${doc.gesprek}`))); if (t) t.klaar = true;
  if (['stukkenbrief', 'herinnering'].includes(doc.soort)) { stukkenVerstuurd(d, STUKKENMAIL[doc.soort](d)); if (d.automatisch) delete d.automatisch.nabellen; }
  const na = BERICHTEN[doc.soort]?.daarna, auto = `na:${doc.soort}`;
  if (na) { const open = d.taken.find((x) => x.auto === auto && !x.klaar), datum = plusDagen(vandaag(), na[1]); if (open) open.datum = datum; else taak(d, na[0], datum, auto); }
}
function ruimUitnodiging(d, id, ook = false) {
  d.taken = d.taken.filter((t) => t.klaar || ![`uitnodiging:${id}`, `verzet:${id}`].includes(t.auto));
  d.documenten = d.documenten.filter((x) => !(bijGesprek(x.soort) && x.gesprek === id && !x.verstuurd && (ook || onaangeroerd(x))));
}
// Ook wie de taak zelf afvinkt, bijvoorbeeld na een telefoontje, heeft uitgenodigd.
const uitgenodigd = (d, id) => d.documenten.some((x) => bijGesprek(x.soort) && x.gesprek === id && x.verstuurd) || d.taken.some((t) => t.auto === `uitnodiging:${id}` && t.klaar);
/** Plant of verzet een gesprek. Is er al uitgenodigd, dan volgt een nieuwe uitnodiging. */
export function planGesprek(d, { datum, tijd, plaats = '' }, id) {
  const g = d.gesprekken.find((x) => x.id === id);
  if (!g) {
    const n = { id: nieuwId(), datum, tijd, plaats, taken: [] };
    for (const t of d.taken) if (!t.klaar && maaktVan(t) === 'gesprek') { t.klaar = true; n.taken.push(t.id); }
    d.gesprekken.push(n); return n;
  }
  if (g.datum === datum && g.tijd === tijd && g.plaats === plaats) return g;
  Object.assign(g, { datum, tijd, plaats });
  if (datum > vandaag()) { const na = `verslag:${id}`; d.taken = d.taken.filter((t) => t.klaar || t.auto !== na); delete d.automatisch?.[na]; }
  if (uitgenodigd(d, id) && !d.taken.some((t) => [`uitnodiging:${id}`, `verzet:${id}`].includes(t.auto) && !t.klaar)) taak(d, 'Laten weten dat het gesprek is verzet', vandaag(), `verzet:${id}`);
  return g;
}
export function schrapGesprek(d, id) {
  const g = d.gesprekken.find((x) => x.id === id); if (!g) return;
  ruimUitnodiging(d, id, true); d.taken = d.taken.filter((t) => t.klaar || t.auto !== `verslag:${id}`);
  if (uitgenodigd(d, id)) nieuwDocument(d, 'afzegging', { gesprek: g, taak: taak(d, 'Laten weten dat het gesprek niet doorgaat', vandaag(), `afzegging:${id}`).id });
  d.gesprekken = d.gesprekken.filter((x) => x !== g);
  // Het plannen van een gesprek staat dan weer open.
  for (const t of d.taken) if (g.taken?.includes(t.id)) t.klaar = false;
  if (!d.gesprekken.length && !d.taken.some((t) => t.auto === 'kennismaking')) delete d.automatisch?.kennismaking;
}
/** Zet de documenten klaar die elk dossier nodig heeft en er nog niet zijn. */
export function zetKlaar(d) {
  return ['overeenkomst', ...(minderjarig(d).length ? ['plan'] : []), 'convenant', 'overzicht'].filter((s) => !d.documenten.some((x) => x.soort === s)).map((s) => nieuwDocument(d, s));
}
/** Vult elk leeg onderwerp met de standaardtekst. De status blijft staan: er is nog niets afgesproken. */
export function vulAfspraken(d) {
  const leeg = relevante(d).filter((o) => !d.afspraken[o.id]?.tekst?.trim());
  for (const o of leeg) (d.afspraken[o.id] ??= {}).tekst = standaardtekst(d, o);
  return leeg.map((o) => o.id);
}
export function stukkenVerstuurd(d, l = STUKKENMAIL.stukkenbrief(d)) {
  for (const s of l) d.stukken[s.id] = { ...(d.stukken[s.id] || {}), status: 'gevraagd', gevraagdOp: vandaag() };
  const t = d.taken.find((x) => x.auto === 'stukken'); if (t) t.klaar = true;
  return l.length;
}
/** Wat deze week aandacht vraagt, over alle dossiers. */
export function werkvoorraad(dossiers, dagen = 7) {
  const uit = [];
  for (const d of dossiers) {
    for (const t of d.taken) if (!t.klaar && t.datum && dagenTussen(vandaag(), t.datum) <= dagen) uit.push({ d, taak: t.id, tekst: t.tekst, datum: t.datum });
    for (const g of komende(d)) if (dagenTussen(vandaag(), g.datum) <= dagen) uit.push({ d, tekst: `Gesprek om ${g.tijd.replace(':', '.')} uur`, datum: g.datum });
    for (const t of termijnen(d)) if (t.dagen <= 30) uit.push({ d, tekst: `Termijn: ${t.naam.toLowerCase()}`, datum: t.datum });
  }
  return uit.map((x) => ({ ...x, dagen: dagenTussen(vandaag(), x.datum), wie: dossiernaam(x.d) })).sort((a, b) => a.datum.localeCompare(b.datum));
}
export const wanneer = (n, datum) => (n < -1 ? `${-n} dagen te laat` : n === -1 ? 'Gisteren' : n === 0 ? 'Vandaag' : n === 1 ? 'Morgen' : datumNL(datum));
