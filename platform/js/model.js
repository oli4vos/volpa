// Vorm van een dossier, onderwerpen, stukken en voorbeelddossier.
import { euro, datumNL, leeftijd, kinderalimentatie, verdeling, duurPartneralimentatie, vandaag, plusDagen } from './reken.js';
import { extraStukken } from './praktijk.js';

export const nieuwId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('') + Date.now().toString(36);
export const VORMEN = {
  gemeenschap: 'Huwelijk, gemeenschap van goederen (gesloten voor 2018)',
  beperkt: 'Huwelijk, beperkte gemeenschap (gesloten vanaf 2018)',
  voorwaarden: 'Huwelijk, huwelijkse voorwaarden',
  gp: 'Geregistreerd partnerschap',
  samen: 'Samenwonend',
};
export const SOORTEN = { woning: 'Woning', spaargeld: 'Bankrekening of spaargeld', beleggingen: 'Beleggingen', onderneming: 'Onderneming', auto: 'Auto', polis: 'Polis of lijfrente', schuld: 'Lening of schuld', overig: 'Overig' };
export const STATUS = { open: 'Open', besproken: 'Besproken', akkoord: 'Akkoord' };

const partij = () => ({ naam: '', geboren: '', geboorteplaats: '', adres: '', email: '', beroep: '', bruto: '', nbi: '', aowDatum: '', pensioen: '' });

export function nieuwDossier(naamA = '', naamB = '') {
  const nu = vandaag();
  return {
    id: nieuwId(), aangemaakt: nu, gewijzigd: nu,
    partijen: [{ ...partij(), naam: naamA }, { ...partij(), naam: naamB }],
    relatie: { vorm: 'gemeenschap', datum: '', plaats: '', peildatum: '', verzoek: '', beschikking: '', inschrijving: '' },
    kinderen: [], vermogen: [], gesprekken: [],
    kosten: { nbgi: '', betaler: '', zorgdagen: '2', bedrag: '' },
    partner: { betaler: '', bedrag: '', eind: '', nietWijziging: false },
    afspraken: {}, stukken: {}, eigenStukken: [], automatisch: {}, taken: [], uurtarief: '', documenten: [], bevindingen: [], vragen: [],
  };
}

/** Vult ontbrekende velden aan, zodat oudere dossiers blijven openen. */
export function normaliseer(d) {
  const basis = nieuwDossier();
  const uit = { ...basis, ...d };
  for (const k of ['relatie', 'kosten', 'partner']) uit[k] = { ...basis[k], ...(d[k] || {}) };
  uit.partijen = [0, 1].map((i) => ({ ...partij(), ...(d.partijen?.[i] || {}) }));
  return uit;
}

export const voornaam = (d, i) => d.partijen[i].naam.trim().split(/\s+/)[0] || `Partij ${i ? 'B' : 'A'}`;
export const volledig = (d, i) => d.partijen[i].naam.trim() || `Partij ${i ? 'B' : 'A'}`;
export const dossiernaam = (d) => `${volledig(d, 0)} en ${volledig(d, 1)}`;
export const minderjarig = (d) => d.kinderen.filter((k) => { const l = leeftijd(k.geboren); return l === null || l < 18; });
export const gehuwd = (d) => d.relatie.vorm !== 'samen';
export const heeftWoning = (d) => d.vermogen.some((v) => v.soort === 'woning');

/** Gesprekken op volgorde: wat nog komt (vandaag telt mee) en wat is geweest. */
const opDatum = (l) => [...l].sort((a, b) => (a.datum + a.tijd).localeCompare(b.datum + b.tijd));
export const komende = (d) => opDatum(d.gesprekken.filter((g) => g.datum >= vandaag()));
export const laatsteGesprek = (d) => opDatum(d.gesprekken.filter((g) => g.datum <= vandaag())).pop();
const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
export const gesprekstekst = (g) => `${DAGEN[new Date(`${g.datum}T00:00Z`).getUTCDay()]} ${datumNL(g.datum)} om ${g.tijd.replace(':', '.')} uur`;
/** Agenda uit de stand van het dossier. Notities en taken blijven buiten beeld: dit gaat naar beide partners. */
export function agendapunten(d, gesprek) {
  const st = (o) => d.afspraken[o.id]?.status || 'open', o = relevante(d), eerste = !d.gesprekken.some((g) => gesprek && g.id !== gesprek.id && g.datum < gesprek.datum);
  if (eerste && fase(d) <= 1) return ['Kennismaken en verwachtingen', 'Werkwijze, planning en kosten', 'Welke gegevens en stukken nodig zijn'];
  const l = [...o.filter((x) => st(x) === 'besproken').map((x) => `${x.naam}: afronden`), ...o.filter((x) => st(x) === 'open').map((x) => x.naam)].slice(0, 5);
  return [...(l.length ? l : ['De concepten doornemen']), 'Volgende stappen'];
}

const jaarNu = () => Number(vandaag().slice(0, 4));
export function berekenKinderen(d) {
  return kinderalimentatie({
    nbgi: Number(d.kosten.nbgi), nbi: d.partijen.map((p) => Number(p.nbi)),
    aow: d.partijen.map((p) => !!p.aowDatum && p.aowDatum <= vandaag()),
    aantalKinderen: minderjarig(d).length, betaler: d.kosten.betaler === '' ? null : Number(d.kosten.betaler),
    zorgdagen: Number(d.kosten.zorgdagen), jaar: jaarNu(),
  });
}
export function berekenDuur(d) {
  if (d.partner.betaler === '' || !gehuwd(d)) return null;
  const o = d.partijen[1 - Number(d.partner.betaler)];
  return duurPartneralimentatie({ huwelijk: d.relatie.datum, verzoek: d.relatie.verzoek || vandaag(), inschrijving: d.relatie.inschrijving, geborenOntvanger: o.geboren, aowDatum: o.aowDatum, kinderen: d.kinderen });
}

const gat = (t) => `[NOG INVULLEN: ${t}]`;
const kindnamen = (d) => minderjarig(d).map((k) => k.naam || gat('naam kind')).join(', ') || gat('kinderen');
const postnaam = (v) => v.omschrijving || SOORTEN[v.soort];

/**
 * Onderwerpen waarover afspraken nodig zijn.
 * deel: 'plan' (ouderschapsplan) of 'convenant'. model(d) geeft een neutrale modeltekst met gegevens uit het dossier.
 */
export const ONDERWERPEN = [
  { id: 'betrokken', deel: 'plan', naam: 'Hoe de kinderen zijn betrokken', verplicht: true, model: (d) => `De ouders hebben ${kindnamen(d)} betrokken bij het maken van dit plan. Zij hebben dat gedaan op een manier die past bij de leeftijd van ieder kind, namelijk door ${gat('wijze waarop')}. De ouders hebben gehoord dat de kinderen het volgende belangrijk vinden: ${gat('wensen van de kinderen')}.` },
  { id: 'zorg', deel: 'plan', naam: 'Zorgverdeling', verplicht: true, model: (d) => `De kinderen hebben hun hoofdverblijf bij ${gat('ouder')}. Zij zijn volgens een vast schema bij beide ouders: ${gat('weekschema met dagen en wisselmoment')}. De ouder bij wie de kinderen zijn, zorgt die dagen voor school, sport en afspraken.` },
  { id: 'vakantie', deel: 'plan', naam: 'Vakanties en feestdagen', model: () => `De ouders verdelen de schoolvakanties bij helfte. In de even jaren kiest ${gat('ouder')} als eerste, in de oneven jaren de andere ouder. De verdeling staat voor 1 januari vast. Feestdagen en verjaardagen verdelen zij als volgt: ${gat('verdeling')}.` },
  { id: 'informatie', deel: 'plan', naam: 'Informatie en overleg', verplicht: true, model: () => `De ouders informeren elkaar over school, gezondheid en welzijn van de kinderen via ${gat('middel, bijvoorbeeld een gedeelde agenda')}. Zij overleggen ten minste ${gat('hoe vaak')} met elkaar. Bij spoed bellen zij direct.` },
  { id: 'beslissingen', deel: 'plan', naam: 'Belangrijke beslissingen', verplicht: true, model: () => `De ouders houden samen het gezag. Over schoolkeuze, medische behandelingen, verhuizing en reizen buiten Europa beslissen zij samen. Lukt dat niet, dan schakelen zij eerst een mediator in voordat zij de rechter vragen te beslissen.` },
  { id: 'kinderkosten', deel: 'plan', naam: 'Kosten van de kinderen', verplicht: true, model: (d) => d.kosten.betaler !== '' && d.kosten.bedrag !== '' ? `${voornaam(d, Number(d.kosten.betaler))} betaalt aan ${voornaam(d, 1 - Number(d.kosten.betaler))} een bijdrage in de kosten van verzorging en opvoeding van in totaal ${euro(Number(d.kosten.bedrag))} per maand voor ${kindnamen(d)}, steeds vooruit te voldoen voor de eerste van de maand. De bijdrage wordt jaarlijks op 1 januari wettelijk geïndexeerd, voor het eerst op ${gat('datum')}. Bijzondere kosten delen de ouders als volgt: ${gat('verdeling')}.` : `De ouders dragen de kosten van de kinderen als volgt: ${gat('bijdrage per maand of kinderrekening')}.` },
  { id: 'evaluatie', deel: 'plan', naam: 'Evalueren en wijzigen', model: () => `De ouders bespreken dit plan ieder jaar en ook wanneer de situatie van een kind of ouder verandert. Wijzigingen leggen zij schriftelijk vast.` },

  { id: 'partneralimentatie', deel: 'convenant', naam: 'Partneralimentatie', als: gehuwd, model: (d) => d.partner.betaler === '' || d.partner.bedrag === '' ? `Partijen hebben berekend en besproken of een van hen behoefte heeft aan een bijdrage in het levensonderhoud. Zij spreken af: ${gat('bijdrage of afstand, met reden')}.` : `${voornaam(d, Number(d.partner.betaler))} betaalt aan ${voornaam(d, 1 - Number(d.partner.betaler))} een bijdrage in het levensonderhoud van ${euro(Number(d.partner.bedrag))} bruto per maand, vooruit te voldoen, vanaf de dag van inschrijving van de echtscheidingsbeschikking tot ${d.partner.eind ? datumNL(d.partner.eind) : gat('einddatum')}. De bijdrage wordt jaarlijks op 1 januari wettelijk geïndexeerd.${d.partner.nietWijziging ? ' Deze bijdrage kan niet bij rechterlijke uitspraak worden gewijzigd op grond van gewijzigde omstandigheden, behalve in het geval van artikel 1:159 lid 3 BW.' : ''}` },
  { id: 'woning', deel: 'convenant', naam: 'Woning en hypotheek', als: heeftWoning, model: (d) => d.vermogen.filter((v) => v.soort === 'woning').map((v) => v.naar === '0' || v.naar === '1'
    ? `De woning ${postnaam(v)} wordt toegedeeld aan ${voornaam(d, Number(v.naar))} tegen een waarde van ${v.waarde === '' ? gat('waarde') : euro(Number(v.waarde))}. ${voornaam(d, Number(v.naar))} neemt de hypotheekschuld van ${v.schuld === '' ? gat('hypotheekschuld') : euro(Number(v.schuld))} over en zorgt dat ${voornaam(d, 1 - Number(v.naar))} wordt ontslagen uit de hoofdelijke aansprakelijkheid. Lukt dat niet voor ${gat('uiterste datum')}, dan wordt de woning verkocht. De kosten van de notaris en hypotheek zijn voor ${gat('partij')}.`
    : `De woning ${postnaam(v)} wordt verkocht. Partijen geven samen opdracht aan ${gat('makelaar')}. De opbrengst na aflossing van de hypotheek en kosten wordt bij helfte gedeeld. Tot de levering betaalt ${gat('partij')} de woonlasten.`).join('\n\n') },
  { id: 'verdeling', deel: 'convenant', naam: 'Verdeling van het vermogen', model: (d) => {
    const r = verdeling(d.vermogen);
    const regels = d.vermogen.filter((v) => !String(v.eigendom).startsWith('prive') && v.soort !== 'woning').map((v) => `- ${postnaam(v)}${v.waarde || v.schuld ? ` (${euro((Number(v.waarde) || 0) - (Number(v.schuld) || 0))})` : ''}: ${v.naar === 'helft' ? 'ieder de helft' : v.naar === '0' || v.naar === '1' ? `aan ${voornaam(d, Number(v.naar))}` : gat('aan wie')}`);
    return `Partijen verdelen de gezamenlijke bezittingen en schulden naar de stand op ${d.relatie.peildatum ? datumNL(d.relatie.peildatum) : gat('peildatum')} als volgt:\n${regels.join('\n') || gat('posten')}${r.overbedeling ? `\n\nOver alle posten samen, inclusief de woning, ontvangt ${voornaam(d, r.overbedeling.van)} meer dan de helft. ${voornaam(d, r.overbedeling.van)} betaalt daarom ${euro(r.overbedeling.bedrag)} aan ${voornaam(d, 1 - r.overbedeling.van)}, uiterlijk op ${gat('datum')}.` : ''}`;
  } },
  { id: 'pensioen', deel: 'convenant', naam: 'Pensioen', als: gehuwd, model: (d) => `Partijen verevenen het ouderdomspensioen dat tijdens het huwelijk is opgebouwd volgens de Wet verevening pensioenrechten bij scheiding. Het gaat om pensioen bij ${d.partijen.map((p) => p.pensioen).filter(Boolean).join(' en ') || gat('pensioenuitvoerders')}. Partijen melden de scheiding binnen twee jaar bij de pensioenuitvoerders. Over het bijzonder partnerpensioen spreken zij af: ${gat('behouden of afstand')}.` },
  { id: 'fiscaal', deel: 'convenant', naam: 'Belasting en toeslagen', model: () => `Partijen doen over het jaar van de scheiding ${gat('samen of ieder apart')} aangifte. Aanslagen en teruggaven over de huwelijkse periode delen zij ${gat('verhouding')}. Ieder geeft wijzigingen zelf door aan de Belastingdienst en Dienst Toeslagen.` },
  { id: 'verzekeringen', deel: 'convenant', naam: 'Verzekeringen en rekeningen', model: () => `Gezamenlijke rekeningen worden opgeheven of op één naam gezet voor ${gat('datum')}. Partijen lopen hun verzekeringen na en passen begunstigden en polissen aan.` },
  { id: 'kwijting', deel: 'convenant', naam: 'Volledigheid en finale kwijting', model: () => `Partijen verklaren dat zij elkaar volledig hebben geïnformeerd over hun inkomen, bezittingen en schulden. Blijkt later dat een post is vergeten, dan verdelen zij die alsnog. Na uitvoering van dit convenant hebben zij over de verdeling niets meer van elkaar te vorderen.` },
  { id: 'geschillen', deel: 'convenant', naam: 'Kosten en geschillen', model: () => `De kosten van de scheiding dragen partijen ${gat('verhouding')}. Bij een meningsverschil over dit convenant proberen zij er eerst met een mediator uit te komen.` },
];
export const relevante = (d) => ONDERWERPEN.filter((o) => (o.deel === 'plan' ? minderjarig(d).length > 0 : !o.als || o.als(d)));

export const STUKKEN = [
  { id: 'akte', naam: 'Uittreksel huwelijksakte of partnerschapsakte', als: gehuwd },
  { id: 'voorwaarden', naam: 'Huwelijkse voorwaarden', als: (d) => d.relatie.vorm === 'voorwaarden' },
  { id: 'samenleving', naam: 'Samenlevingscontract', als: (d) => d.relatie.vorm === 'samen' },
  { id: 'geboorte', naam: 'Uittreksels geboorteakten kinderen', als: (d) => minderjarig(d).length > 0 },
  { id: 'loon0', naam: (d) => `Jaaropgave en recente loonstroken ${voornaam(d, 0)}` },
  { id: 'loon1', naam: (d) => `Jaaropgave en recente loonstroken ${voornaam(d, 1)}` },
  { id: 'aangifte', naam: 'Laatste belastingaangifte en aanslagen' },
  { id: 'saldi', naam: 'Saldo van alle rekeningen op de peildatum' },
  { id: 'taxatie', naam: 'Taxatierapport woning', als: heeftWoning },
  { id: 'hypotheek', naam: 'Hypotheekoverzicht', als: heeftWoning },
  { id: 'pensioen', naam: 'Pensioenoverzichten van beiden (UPO)', als: gehuwd },
  { id: 'jaarstukken', naam: 'Jaarrekeningen onderneming, laatste drie jaar', als: (d) => d.vermogen.some((v) => v.soort === 'onderneming') },
  { id: 'schulden', naam: 'Overzicht leningen en schulden', als: (d) => d.vermogen.some((v) => v.soort === 'schuld') },
];
const sleutel = (t) => 'x-' + t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').slice(0, 60);
export const nodigeStukken = (d) => [...STUKKEN, ...[...new Set([...extraStukken(), ...(d.eigenStukken || [])])].map((naam) => ({ id: sleutel(naam), naam, eigen: d.eigenStukken?.includes(naam) }))].filter((s) => !s.als || s.als(d)).map((s) => ({ ...s, naam: typeof s.naam === 'function' ? s.naam(d) : s.naam, ...(d.stukken[s.id] || {}) }));

/** De fase volgt uit het dossier zelf; niemand hoeft die bij te houden. */
export function fase(d) {
  const r = d.relatie;
  if (r.inschrijving) return 5;
  if (r.verzoek || r.beschikking) return 4;
  const stukken = d.documenten.filter((x) => x.soort === 'convenant' || x.soort === 'plan');
  // Een concept mag vroeg klaarstaan. Afronden begint pas als alles akkoord is of een document definitief is.
  if (stukken.some((x) => x.vast) || (stukken.length && relevante(d).every((o) => d.afspraken[o.id]?.status === 'akkoord'))) return 3;
  if (Object.values(d.afspraken).some((a) => a.status && a.status !== 'open')) return 2;
  return d.vermogen.length || Object.keys(d.stukken).length ? 1 : 0;
}
export const FASEN = ['Intake', 'Gegevens verzamelen', 'Afspraken maken', 'Documenten afronden', 'Bij de rechtbank', 'Afwikkeling'];

/** Verzonnen dossier waarmee iedereen het platform kan proberen. Bevat bewust open eindjes. */
export function voorbeeld() {
  const d = nieuwDossier('Marieke van Dalen', 'Joost Hendriks');
  return Object.assign(d, {
    id: 'voorbeeld', voorbeeld: true, uurtarief: '175',
    partijen: [
      { ...d.partijen[0], geboren: '1983-04-12', geboorteplaats: 'Utrecht', adres: 'Lindelaan 14, 6811 AB Arnhem', email: 'marieke@example.nl', beroep: 'Docent, 0,6 fte', bruto: '34800', nbi: '2450', pensioen: 'ABP' },
      { ...d.partijen[1], geboren: '1981-09-30', geboorteplaats: 'Zwolle', adres: 'Lindelaan 14, 6811 AB Arnhem', email: 'joost@example.nl', beroep: 'Projectleider bouw', bruto: '71500', nbi: '3950', pensioen: 'bpfBOUW' },
    ],
    relatie: { ...d.relatie, vorm: 'gemeenschap', datum: '2011-06-17', plaats: 'Arnhem', peildatum: '2026-11-01' },
    kinderen: [{ id: 'k1', naam: 'Fenna', geboren: '2013-05-08', betrokken: 'Kindgesprek op 3 december. Wil dicht bij school blijven wonen.' }, { id: 'k2', naam: 'Sem', geboren: '2017-02-21', betrokken: '' }],
    vermogen: [
      { id: 'v1', soort: 'woning', omschrijving: 'Lindelaan 14, Arnhem', waarde: '465000', schuld: '281000', eigendom: 'samen', naar: '0', bron: 'Taxatie 14 november 2026' },
      { id: 'v2', soort: 'spaargeld', omschrijving: 'Gezamenlijke spaarrekening', waarde: '38400', schuld: '', eigendom: 'samen', naar: '1', bron: 'Afschrift 1 november 2026' },
      { id: 'v3', soort: 'auto', omschrijving: 'Skoda Octavia, 2020', waarde: '15500', schuld: '', eigendom: 'samen', naar: '1', bron: '' },
      { id: 'v4', soort: 'schuld', omschrijving: 'Studieschuld Marieke', waarde: '', schuld: '6200', eigendom: 'samen', naar: '', bron: 'DUO-overzicht' },
      { id: 'v5', soort: 'spaargeld', omschrijving: 'Erfenis Joost met uitsluitingsclausule', waarde: '22000', schuld: '', eigendom: 'prive1', naar: '', bron: '' },
    ],
    kosten: { nbgi: '5600', betaler: '1', zorgdagen: '2', bedrag: '425' },
    partner: { betaler: '1', bedrag: '350', eind: '2033-01-01', nietWijziging: false },
    afspraken: {
      zorg: { status: 'akkoord', tekst: 'De kinderen hebben hun hoofdverblijf bij Marieke. Zij zijn van woensdag na school tot vrijdagochtend bij Joost, en om het weekend van vrijdag na school tot zondag 18.00 uur.', notitie: 'Joost wil over een jaar opnieuw kijken naar een gelijke verdeling.' },
      informatie: { status: 'akkoord', tekst: 'De ouders informeren elkaar via een gedeelde agenda en overleggen iedere eerste maandag van de maand. Bij spoed bellen zij direct.', notitie: '' },
      beslissingen: { status: 'besproken', tekst: '', notitie: 'Beiden willen samen beslissen over middelbare school Fenna.' },
      kinderkosten: { status: 'besproken', tekst: 'Joost betaalt aan Marieke een bijdrage in de kosten van verzorging en opvoeding van in totaal € 400 per maand voor Fenna en Sem.', notitie: 'Bedrag in gesprek verhoogd naar 425.' },
      woning: { status: 'besproken', tekst: 'De woning aan de Lindelaan 14 wordt toegedeeld aan Marieke tegen een waarde van € 465.000. Marieke neemt de hypotheekschuld over.', notitie: 'Hypotheekadviseur rekent nog.' },
    },
    stukken: { akte: { status: 'binnen' }, taxatie: { status: 'binnen' }, loon1: { status: 'binnen' }, hypotheek: { status: 'gevraagd' } },
    gesprekken: [{ id: 'g1', datum: plusDagen(vandaag(), 6), tijd: '10:00', plaats: 'Kantoor Arnhem' }],
    taken: [{ id: 't1', tekst: 'Hypotheekadviseur bellen over haalbaarheid overname', datum: vandaag(), klaar: false }, { id: 't2', tekst: 'Pensioenoverzichten opvragen bij beiden', datum: '', klaar: false }],
  });
}
