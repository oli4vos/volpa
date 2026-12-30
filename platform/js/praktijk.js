// Eén standaard voor de hele praktijk: gegevens, huisstijl, vaste taken, eigen teksten en eigen sjablonen.
import { euro, datumNL, vandaag, verdeling, plusDagen } from './reken.js';
import { ONDERWERPEN, komende, gesprekstekst, agendapunten, nieuwDossier, voornaam, volledig, minderjarig, nodigeStukken } from './model.js';

// maakt: wat er klaarstaat als je de taak oppakt. Een bericht, een document, een eigen document of het plannen van een gesprek.
const stap = (id, fase, tekst, dagen, maakt = '', als = '') => ({ id, fase, tekst, dagen, als, maakt });
export const nieuwePraktijk = () => ({
  id: 'praktijk', naam: '', begeleider: '', adres: '', uurtarief: '', btw: 'exclusief', voettekst: '', logo: '',
  stukkendagen: 14, extraStukken: '', teksten: {}, berichten: {}, sjablonen: [],
  werkwijze: [
    stap('kennismaking', 0, 'Kennismakingsgesprek plannen', 3, 'gesprek'),
    stap('opdracht', 0, 'Overeenkomst van opdracht laten tekenen', 7, 'opdrachtmail'),
    stap('stukken', 1, 'Stukkenlijst versturen', 2, 'stukkenbrief'),
    stap('kindgesprek', 2, 'Bespreken hoe de kinderen worden betrokken', 7, '', 'kinderen'),
    stap('verslag', 2, 'Gespreksverslag versturen', 2, 'verslagmail'),
    stap('concept', 3, 'Concepten naar beide partners sturen', 2, 'conceptmail'),
    stap('tekenen', 3, 'Definitieve documenten laten tekenen', 14, 'tekenmail'),
    stap('berusting', 4, 'Akte van berusting laten tekenen na de beschikking', 60, '', 'gehuwd'),
    stap('pensioen', 5, 'Scheiding melden bij de pensioenuitvoerders', 14, '', 'gehuwd'),
    stap('afsluiten', 5, 'Dossier afsluiten en archiveren', 30, 'afsluitmail'),
  ],
});
export let praktijk = nieuwePraktijk();
export function zetPraktijk(p) {
  const basis = nieuwePraktijk(); praktijk = { ...basis, ...(p || {}) };
  // Eerder bewaarde taken weten nog niet wat ze klaarzetten.
  for (const s of praktijk.werkwijze) s.maakt ??= basis.werkwijze.find((x) => x.id === s.id)?.maakt || '';
  return praktijk;
}
export const extraStukken = () => String(praktijk.extraStukken).split('\n').map((x) => x.trim()).filter(Boolean);
export const termijnStukken = () => Math.min(365, Math.max(1, Math.round(Number(praktijk.stukkendagen)) || 14));

/** Invulvelden die in eigen teksten en sjablonen werken. */
export const INVULVELDEN = {
  partner1: ['Voornaam eerste partner', (d) => d.partijen[0].naam && voornaam(d, 0)],
  partner2: ['Voornaam tweede partner', (d) => d.partijen[1].naam && voornaam(d, 1)],
  naam1: ['Volledige naam eerste partner', (d) => d.partijen[0].naam && volledig(d, 0)],
  naam2: ['Volledige naam tweede partner', (d) => d.partijen[1].naam && volledig(d, 1)],
  adres1: ['Adres eerste partner', (d) => d.partijen[0].adres],
  adres2: ['Adres tweede partner', (d) => d.partijen[1].adres],
  kinderen: ['Namen van de kinderen', (d) => minderjarig(d).map((k) => k.naam).filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' en $1')],
  startrelatie: ['Datum huwelijk of samenwonen', (d) => datumNL(d.relatie.datum)],
  peildatum: ['Peildatum', (d) => datumNL(d.relatie.peildatum)],
  kinderalimentatie: ['Afgesproken kinderalimentatie', (d) => d.kosten.bedrag !== '' && euro(Number(d.kosten.bedrag))],
  partneralimentatie: ['Afgesproken partneralimentatie', (d) => d.partner.bedrag !== '' && euro(Number(d.partner.bedrag))],
  verrekening: ['Bedrag van de verrekening', (d) => { const r = verdeling(d.vermogen); return r.compleet && d.vermogen.length ? euro(r.overbedeling?.bedrag || 0) : ''; }],
  openstukken: ['Lijst met ontbrekende stukken', (d) => nodigeStukken(d).filter((s) => s.status !== 'binnen').map((s) => `- ${s.naam}`).join('\n') || 'Alles is binnen.'],
  gevraagdestukken: ['Lijst met stukken waar je al om vroeg', (d) => nodigeStukken(d).filter((s) => s.status === 'gevraagd').map((s) => `- ${s.naam}`).join('\n')],
  gesprek: ['Datum, tijd en plaats van het gesprek', (d, x) => { const g = x.gesprek || komende(d)[0]; return g && gesprekstekst(g) + (g.plaats ? `, ${g.plaats}` : ''); }],
  agenda: ['Agenda voor het gesprek', (d, x) => agendapunten(d, x.gesprek || komende(d)[0]).map((p) => `- ${p}`).join('\n')],
  bijlagen: ['Lijst met bijlagen', (d, x) => x.bijlagen],
  vandaag: ['Datum van vandaag', () => datumNL(vandaag())],
  uiterstedatum: ['Datum waarop stukken binnen moeten zijn', () => datumNL(plusDagen(vandaag(), termijnStukken()))],
  begeleider: ['Jouw naam', () => praktijk.begeleider],
  ondertekening: ['Jouw naam en praktijk', () => praktijk.begeleider && [praktijk.begeleider, praktijk.naam].filter(Boolean).join('\n')],
  praktijk: ['Naam van je praktijk', () => praktijk.naam],
  uurtarief: ['Uurtarief', (d) => (d.uurtarief || praktijk.uurtarief) && euro(Number(d.uurtarief || praktijk.uurtarief))],
};
// vast: datums die elke dag veranderen blijven gelijk, zodat een document niet vanzelf verouderd lijkt.
export function vul(d, tekst, { vast = false, model, gesprek, bijlagen } = {}) {
  return tekst.replace(/\{(\w+)\}/g, (heel, k) => {
    if (k === 'modeltekst' && model) return model();
    if (!Object.hasOwn(INVULVELDEN, k)) return heel;
    if (vast && (k === 'vandaag' || k === 'uiterstedatum')) return k;
    return INVULVELDEN[k][1](d, { gesprek, bijlagen }) || `[NOG INVULLEN: ${INVULVELDEN[k][0].toLowerCase()}]`;
  });
}
/** Teksten die het platform zelf uit bedragen en posten opbouwt; een eigen tekst komt daar omheen. */
export const OPGEBOUWD = ['kinderkosten', 'partneralimentatie', 'woning', 'verdeling', 'pensioen'];
export function beginTekst(o) {
  if (OPGEBOUWD.includes(o.id)) return '{modeltekst}';
  const d = nieuwDossier('{partner1}', '{partner2}'); d.kinderen = [{ id: 'k', naam: '{kinderen}', geboren: '' }];
  return o.model(d);
}
export const standaardtekst = (d, o, opt = {}) => { const eigen = praktijk.teksten[o.id]; return eigen?.trim() ? vul(d, eigen, { ...opt, model: () => o.model(d) }) : o.model(d); };
export const eigenTeksten = () => ONDERWERPEN.filter((o) => praktijk.teksten[o.id]?.trim()).length;
