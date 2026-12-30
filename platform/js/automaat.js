// Werk dat het platform zelf doet: taken klaarzetten, documenten bijwerken en stukken bewaken.
import { vandaag, plusDagen, dagenTussen, datumNL } from './reken.js';
import { praktijk, standaardtekst, termijnStukken } from './praktijk.js';
import { fase, nieuwId, minderjarig, gehuwd, nodigeStukken, relevante, dossiernaam } from './model.js';
import { maakDocument, docnaam } from './documenten.js';
import { vingerafdruk, termijnen } from './regels.js';

export const afdruk = (d, soort) => vingerafdruk(maakDocument(d, soort, { vast: true }));
/** Een document is onaangeroerd zolang niemand de tekst heeft gewijzigd. */
export const onaangeroerd = (doc) => !!doc.bron && !doc.vast && doc.eigen === false;
const taak = (d, tekst, datum, auto) => d.taken.push({ id: nieuwId(), tekst, datum, klaar: false, auto });

/** Brengt één dossier bij. Geeft true als er iets is veranderd. Herhalen verandert niets. */
export function automatiseer(d) {
  let anders = false;
  const gedaan = d.automatisch ??= {}, f = fase(d);
  for (const s of praktijk.werkwijze) {
    if (Number(s.fase) !== f || gedaan[s.id] || !s.tekst.trim()) continue;
    if ((s.als === 'kinderen' && !minderjarig(d).length) || (s.als === 'gehuwd' && !gehuwd(d))) continue;
    gedaan[s.id] = true; anders = true;
    if (s.id === 'stukken' && Object.values(d.stukken).some((x) => x.gevraagdOp)) continue; // al verstuurd
    taak(d, s.tekst.trim(), plusDagen(vandaag(), Math.min(3650, Math.max(0, Math.round(Number(s.dagen)) || 0))), s.id);
  }
  const open = nodigeStukken(d).filter((s) => s.status === 'gevraagd' && s.gevraagdOp), her = d.taken.find((t) => t.auto === 'nabellen' && !t.klaar);
  if (open.length) {
    const datum = plusDagen(open.map((s) => s.gevraagdOp).sort()[0], termijnStukken());
    if (gedaan.nabellen !== datum) { gedaan.nabellen = datum; anders = true; if (her) her.datum = datum; else taak(d, 'Herinnering sturen: er ontbreken nog stukken', datum, 'nabellen'); }
  } else if (her && !nodigeStukken(d).some((s) => s.status === 'gevraagd')) { her.klaar = true; anders = true; }
  for (const x of d.documenten) if (onaangeroerd(x)) {
    const nu = afdruk(d, x.soort);
    if (nu !== x.bron) { const t = maakDocument(d, x.soort); if (!t) continue; x.tekst = t; x.bron = nu; x.gewijzigd = vandaag(); anders = true; }
  }
  return anders;
}

export function nieuwDocument(d, soort) {
  const titel = docnaam(d, soort), n = d.documenten.filter((y) => y.titel.replace(/ \d+$/, '') === titel).length;
  const momentopname = ['verslag', 'stukkenbrief'].includes(soort);
  const x = { id: nieuwId(), soort, titel: n ? `${titel} ${n + 1}` : titel, tekst: maakDocument(d, soort), bron: momentopname ? '' : afdruk(d, soort), eigen: false, gewijzigd: vandaag() };
  d.documenten.push(x); return x;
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
export function stukkenVerstuurd(d) {
  const l = nodigeStukken(d).filter((s) => s.status !== 'binnen');
  for (const s of l) d.stukken[s.id] = { ...(d.stukken[s.id] || {}), status: 'gevraagd', gevraagdOp: vandaag() };
  const t = d.taken.find((x) => x.auto === 'stukken'); if (t) t.klaar = true;
  return l.length;
}
/** Wat deze week aandacht vraagt, over alle dossiers. */
export function werkvoorraad(dossiers, dagen = 7) {
  const uit = [];
  for (const d of dossiers) {
    for (const t of d.taken) if (!t.klaar && t.datum && dagenTussen(vandaag(), t.datum) <= dagen) uit.push({ d, taak: t.id, tekst: t.tekst, datum: t.datum });
    for (const t of termijnen(d)) if (t.dagen <= 30) uit.push({ d, tekst: `Termijn: ${t.naam.toLowerCase()}`, datum: t.datum });
  }
  return uit.map((x) => ({ ...x, dagen: dagenTussen(vandaag(), x.datum), wie: dossiernaam(x.d) })).sort((a, b) => a.datum.localeCompare(b.datum));
}
export const wanneer = (n, datum) => (n < -1 ? `${-n} dagen te laat` : n === -1 ? 'Gisteren' : n === 0 ? 'Vandaag' : n === 1 ? 'Morgen' : datumNL(datum));
