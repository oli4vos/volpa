// Vaste dossiercontrole. Rekent en vergelijkt zonder AI, dus altijd hetzelfde antwoord.
import { verdeling, euro, datumNL, leeftijd, vandaag, plusMaanden, dagenTussen, NORMEN } from './reken.js';
import { relevante, nodigeStukken, minderjarig, voornaam, berekenKinderen, berekenDuur, gehuwd, SOORTEN, fase } from './model.js';
import { maakDocument, GAT } from './documenten.js';

const bedragen = (t) => [...(t || '').matchAll(/€\s?([\d.]+)(?:,(\d{2}|-))?/g)].map((m) => Number(m[1].replace(/\./g, '')) + (m[2] && m[2] !== '-' ? Number(m[2]) / 100 : 0));

export function controleer(d) {
  const uit = [];
  // ernst: 'fout' = eerst oplossen, 'letop' = beoordelen, 'info' = goed om te weten
  const meld = (ernst, titel, uitleg, naar, bron) => uit.push({ ernst, titel, uitleg, naar, bron });
  const tekst = (id) => d.afspraken[id]?.tekst || '';
  const status = (id) => d.afspraken[id]?.status || 'open';
  const mk = minderjarig(d);

  d.partijen.forEach((p, i) => {
    const mist = [['naam', 'naam'], ['geboren', 'geboortedatum'], ['adres', 'adres']].filter(([k]) => !p[k]).map((x) => x[1]);
    if (mist.length) meld('fout', `Gegevens van ${voornaam(d, i)} zijn niet compleet`, `Nog nodig: ${mist.join(', ')}.`, 'gegevens');
  });
  if (!d.relatie.datum) meld('letop', gehuwd(d) ? 'De huwelijksdatum ontbreekt' : 'De begindatum van de relatie ontbreekt', 'Deze datum bepaalt het vermogensregime, de pensioenperiode en de duur van partneralimentatie.', 'gegevens');
  if (d.relatie.datum && d.relatie.vorm === 'gemeenschap' && d.relatie.datum >= '2018-01-01') meld('fout', 'Huwelijksdatum en vermogensregime passen niet bij elkaar', 'Bij een huwelijk vanaf 1 januari 2018 geldt zonder voorwaarden de beperkte gemeenschap.', 'gegevens', 'bw100');
  if (d.relatie.datum && d.relatie.vorm === 'beperkt' && d.relatie.datum < '2018-01-01') meld('fout', 'Huwelijksdatum en vermogensregime passen niet bij elkaar', 'De beperkte gemeenschap geldt pas voor huwelijken vanaf 1 januari 2018.', 'gegevens', 'bw100');
  if (!d.relatie.peildatum && d.vermogen.length) meld('letop', 'Er is geen peildatum afgesproken', 'Zonder peildatum is onduidelijk welk saldo wordt verdeeld.', 'gegevens', 'bw100');

  for (const k of mk) {
    const naam = k.naam || 'een kind', l = leeftijd(k.geboren);
    if (!k.geboren) meld('letop', `De geboortedatum van ${naam} ontbreekt`, 'Nodig voor het verzoekschrift en de alimentatie.', 'gegevens');
    if (!k.betrokken) meld(l >= 12 ? 'fout' : 'letop', `Niet vastgelegd hoe ${naam} is betrokken`, `Het verzoekschrift moet vermelden hoe de kinderen bij het ouderschapsplan zijn betrokken.${l >= 12 ? ` ${naam} is ${l} jaar; de rechter nodigt kinderen vanaf twaalf jaar uit om hun mening te geven.` : ''}`, 'gegevens', 'rv815');
  }

  for (const o of relevante(d)) {
    const s = status(o.id);
    if (o.verplicht && s !== 'akkoord') meld('fout', `Verplicht in het ouderschapsplan: ${o.naam.toLowerCase()}`, s === 'open' ? 'Hierover is nog niets afgesproken.' : 'Dit is besproken, maar er is nog geen akkoord.', 'afspraken', 'rv815');
    if (s === 'akkoord' && !tekst(o.id).trim()) meld('fout', `${o.naam}: wel akkoord, geen tekst`, 'Zonder tekst komt de afspraak niet in het document.', 'afspraken');
    if (s === 'akkoord' && tekst(o.id).includes(GAT)) meld('fout', `${o.naam}: akkoord, maar niet volledig ingevuld`, 'In de tekst staan nog open plekken.', 'afspraken');
  }
  const open = relevante(d).filter((o) => o.deel === 'convenant' && status(o.id) === 'open');
  if (open.length) meld('letop', `${open.length} ${open.length === 1 ? 'onderwerp' : 'onderwerpen'} voor het convenant nog niet besproken`, open.map((o) => o.naam).join(', ') + '.', 'afspraken');

  const r = verdeling(d.vermogen);
  for (const v of d.vermogen) {
    const n = v.omschrijving || SOORTEN[v.soort];
    if (!v.waarde && !v.schuld) meld('fout', `${n} heeft geen waarde`, 'De verdeling klopt pas als elke post een bedrag heeft.', 'geld');
    else if (!v.bron) meld('letop', `${n}: herkomst van het bedrag ontbreekt`, 'Noteer uit welk stuk en van welke datum het bedrag komt.', 'geld');
    if (!String(v.eigendom).startsWith('prive') && !v.naar) meld('fout', `${n} is nog niet toebedeeld`, 'Spreek af wie deze post krijgt of overneemt.', 'geld');
    if (v.soort === 'schuld' && !v.eigendom?.startsWith('prive') && /studie/i.test(n)) meld('letop', `${n}: controleer of dit een gezamenlijke schuld is`, 'Partijen maken over studieschulden vaak een aparte afspraak. Leg vast wie de schuld draagt.', 'geld', 'bw100');
    if (String(v.eigendom).startsWith('prive')) meld('info', `${n} blijft buiten de verdeling`, `Als privé aangemerkt van ${voornaam(d, Number(v.eigendom.slice(-1)))}. Bewaar het bewijs, zoals het testament of de akte.`, 'geld');
    if (v.soort === 'woning' && Number(v.schuld) > Number(v.waarde)) meld('letop', `${n} staat onder water`, `De hypotheek is ${euro(Number(v.schuld) - Number(v.waarde))} hoger dan de waarde. Leg vast wie de restschuld draagt.`, 'geld');
    if (v.soort === 'woning' && (v.naar === '0' || v.naar === '1') && Number(v.schuld) > 0 && !/hoofdelijk/i.test(tekst('woning'))) meld('fout', 'Ontslag uit hoofdelijke aansprakelijkheid ontbreekt', `${voornaam(d, Number(v.naar))} krijgt de woning, maar ${voornaam(d, 1 - Number(v.naar))} blijft aansprakelijk voor de hypotheek zolang de bank geen ontslag verleent. De afspraak over de woning noemt dit niet.`, 'afspraken');
  }
  if (r.overbedeling && !bedragen(tekst('verdeling') + tekst('woning')).some((b) => Math.abs(b - r.overbedeling.bedrag) < 1)) meld('letop', `Verrekening van ${euro(r.overbedeling.bedrag)} staat niet in de afspraken`, `${voornaam(d, r.overbedeling.van)} krijgt volgens de verdeling meer dan de helft.`, 'afspraken', 'bw100');

  const ka = berekenKinderen(d), bedrag = Number(d.kosten.bedrag);
  if (mk.length && !ka) meld('letop', 'Kinderalimentatie kan nog niet worden berekend', 'Vul het netto gezinsinkomen, beide netto inkomens en de betalende ouder in.', 'geld', 'normen');
  if (ka && d.kosten.bedrag !== '' && Math.abs(ka.bedrag - bedrag) > Math.max(25, ka.bedrag * .1)) meld('letop', 'De afgesproken kinderalimentatie wijkt af van de berekening', `Afgesproken: ${euro(bedrag)}. Berekend: ${euro(ka.bedrag)} per maand. Leg de reden vast${bedrag < ka.bedrag ? '; een te lage bijdrage kan later worden gewijzigd' : ''}.`, 'geld', 'bw401');
  if (mk.length > 4) meld('info', 'De behoeftetabel gaat tot vier kinderen', 'De berekening gebruikt de rij voor vier kinderen. Beoordeel de kosten zelf.', 'geld', 'normen');
  const vergelijk = (id, b, wat) => { const g = bedragen(tekst(id)); if (b !== '' && g.length && !g.some((x) => Math.abs(x - Number(b)) < 1)) meld('fout', `Bedrag ${wat} is niet overal gelijk`, `In de berekening staat ${euro(Number(b))}, in de afspraak ${g.map((x) => euro(x)).join(' en ')}.`, 'afspraken'); };
  if (mk.length) vergelijk('kinderkosten', d.kosten.bedrag, 'kinderalimentatie');
  if (gehuwd(d)) vergelijk('partneralimentatie', d.partner.bedrag, 'partneralimentatie');

  const duur = berekenDuur(d);
  if (duur && d.partner.eind && d.partner.eind > plusMaanden(duur.tot, 1)) meld('letop', 'Partneralimentatie loopt langer dan de wettelijke termijn', `Afgesproken tot ${datumNL(d.partner.eind)}. De wettelijke termijn loopt ${duur.voorlopig ? 'naar schatting ' : ''}tot ${datumNL(duur.tot)}. Dat mag, als partijen het bewust kiezen.`, 'geld', 'bw157');
  duur?.letOp.forEach((t) => meld('letop', 'Duur partneralimentatie controleren', t, 'geld', 'bw157'));
  const jaar = Number(vandaag().slice(0, 4));
  if ((mk.length || d.partner.bedrag) && !NORMEN[jaar]) meld('letop', `Alimentatienormen ${jaar} staan nog niet in het platform`, `De berekening gebruikt de normen van ${Math.max(...Object.keys(NORMEN))}. Controleer het bedrag met de nieuwe tabellen.`, 'geld', 'normen');

  const mist = nodigeStukken(d).filter((s) => s.status !== 'binnen');
  if (mist.length) meld(fase(d) >= 3 ? 'fout' : 'letop', `${mist.length} ${mist.length === 1 ? 'stuk ontbreekt' : 'stukken ontbreken'}`, mist.map((s) => s.naam).join(', ') + '.', 'stukken');

  for (const doc of d.documenten) {
    if (doc.tekst.includes(GAT) && !doc.verstuurd) meld('letop', `${doc.titel} heeft nog open plekken`, `${doc.tekst.split(GAT).length - 1} keer staat er nog iets in te vullen.`, 'documenten');
    if (doc.bron && isVerouderd(d, doc)) meld('letop', `${doc.titel} loopt achter op het dossier`, 'Er zijn gegevens of afspraken gewijzigd nadat dit document is gemaakt.', 'documenten');
  }
  for (const t of termijnen(d)) if (t.dagen < 60) meld(t.dagen < 14 ? 'fout' : 'letop', t.dagen < 0 ? `Termijn verstreken: ${t.naam.toLowerCase()}` : `${t.naam} binnen ${t.dagen} dagen`, `Uiterste datum: ${datumNL(t.datum)}.`, 'gegevens', t.bron);
  const volg = { fout: 0, letop: 1, info: 2 };
  return uit.sort((a, b) => volg[a.ernst] - volg[b.ernst]);
}

/** Heeft het dossier nu andere inhoud dan toen dit document werd gemaakt? */
export function isVerouderd(d, doc) {
  if (!doc.bron || doc.verstuurd) return false;
  const gesprek = d.gesprekken.find((g) => g.id === doc.gesprek), nu = maakDocument(d, doc.soort, { vast: true, gesprek });
  return !!nu && doc.bron !== vingerafdruk(nu) && doc.bron !== vingerafdruk(maakDocument(d, doc.soort, { gesprek }));
}
export function vingerafdruk(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }

/** Wettelijke termijnen die uit de ingevulde datums volgen. */
export function termijnen(d) {
  const { beschikking, inschrijving } = d.relatie, uit = [];
  const voeg = (naam, datum, uitleg, bron) => uit.push({ naam, datum, uitleg, bron, dagen: dagenTussen(vandaag(), datum) });
  if (!gehuwd(d)) return uit;
  if (beschikking && !inschrijving) {
    voeg('Einde termijn hoger beroep', plusMaanden(beschikking, 3), 'Met een akte van berusting van beiden kan eerder worden ingeschreven.', 'procedure');
    voeg('Echtscheiding inschrijven', plusMaanden(beschikking, 9), 'Drie maanden beroepstermijn plus zes maanden. Is er een akte van berusting, dan begint de zesmaandstermijn eerder.', 'bw163');
  }
  if (inschrijving && status2(d)) voeg('Pensioenuitvoerders informeren', plusMaanden(inschrijving, 24), 'Daarna moet de ex-partner het pensioen zelf bij de ander opvragen.', 'pensioenmelding');
  return uit;
}
const status2 = (d) => !d.taken.some((t) => t.klaar && /pensioenuitvoerder/i.test(t.tekst));

export function voortgang(d) {
  const o = relevante(d), s = nodigeStukken(d);
  const klaar = o.filter((x) => d.afspraken[x.id]?.status === 'akkoord').length;
  const binnen = s.filter((x) => x.status === 'binnen').length;
  return { afspraken: [klaar, o.length], stukken: [binnen, s.length], procent: Math.round(((klaar + binnen) / (o.length + s.length)) * 100) };
}

/** De ene stap die nu het meest oplevert. */
export function volgendeStap(d) {
  const v = voortgang(d), s = nodigeStukken(d), stap = (titel, uitleg, knop, naar) => ({ titel, uitleg, knop, naar });
  if (d.partijen.some((p) => !p.naam || !p.geboren || !p.adres) || !d.relatie.datum) return stap('Vul de basisgegevens in', 'Namen, geboortedata, adressen en de start van de relatie. Daarna weet het dossier welke stukken en afspraken nodig zijn.', 'Gegevens invullen', 'gegevens');
  if (!s.some((x) => x.status)) return stap('Vraag de stukken op', `Voor dit dossier zijn ${s.length} stukken nodig. De lijst is al klaar.`, 'Stukkenlijst bekijken', 'stukken');
  if (!d.vermogen.length) return stap('Zet bezittingen en schulden op een rij', 'De verdeling en de verrekening worden vanzelf berekend.', 'Geld invullen', 'geld');
  if (minderjarig(d).length && !berekenKinderen(d)) return stap('Bereken de kinderalimentatie', 'Vul de netto inkomens in en kies wie betaalt.', 'Inkomens invullen', 'geld');
  if (v.afspraken[0] < v.afspraken[1]) { const o = relevante(d).find((x) => d.afspraken[x.id]?.status === 'besproken') || relevante(d).find((x) => d.afspraken[x.id]?.status !== 'akkoord'); return { ...stap(`Leg de afspraak vast over ${o.naam.toLowerCase()}`, `${v.afspraken[0]} van de ${v.afspraken[1]} onderwerpen zijn akkoord. ${d.afspraken[o.id]?.status === 'besproken' ? 'Dit onderwerp is al besproken.' : 'Begin met de modeltekst en pas aan wat nodig is.'}`, 'Afspraak openen', 'afspraken'), onderwerp: o.id }; }
  if (v.stukken[0] < v.stukken[1]) return stap('Maak het dossier compleet', `Er ontbreken nog ${v.stukken[1] - v.stukken[0]} stukken.`, 'Stukken bekijken', 'stukken');
  const nodig = [...(minderjarig(d).length ? ['plan'] : []), 'convenant'].filter((x) => !d.documenten.some((y) => y.soort === x));
  if (nodig.length) return stap('Maak de documenten', 'Alle afspraken zijn akkoord. Het convenant en het ouderschapsplan worden uit het dossier opgebouwd.', 'Documenten maken', 'documenten');
  if (gehuwd(d) && !d.relatie.verzoek) return stap('Laat tekenen en dien het verzoek in', 'Vul daarna de datum van het verzoek in. Dan bewaakt het dossier de termijnen.', 'Datum invullen', 'gegevens');
  if (gehuwd(d) && !d.relatie.inschrijving) return stap('Bewaak de inschrijving', 'De scheiding is pas rond als de beschikking is ingeschreven bij de burgerlijke stand.', 'Datums bijwerken', 'gegevens');
  return stap('Rond het dossier af', 'Controleer of pensioen, hypotheek en belasting zijn geregeld.', 'Aandachtspunten bekijken', 'overzicht');
}
