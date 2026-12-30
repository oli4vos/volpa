import test from 'node:test';
import assert from 'node:assert/strict';
import { voorbeeld, nieuwDossier, nodigeStukken, fase, ONDERWERPEN } from '../js/model.js';
import { vandaag, plusDagen } from '../js/reken.js';
import { zetPraktijk, nieuwePraktijk, beginTekst, standaardtekst, vul } from '../js/praktijk.js';
import { automatiseer, nieuwDocument, zetKlaar, vulAfspraken, stukkenVerstuurd, werkvoorraad } from '../js/automaat.js';
import { toetsVoorstellen, neemOver, opdrachtAanvullen } from '../js/aanvullen.js';
import { maakDocument, naarWord } from '../js/documenten.js';
import { afschermer } from '../js/ai.js';
import { controleer } from '../js/regels.js';

test.beforeEach(() => zetPraktijk(null));

test('vaste taken komen per fase één keer, ook na verwijderen', () => {
  const d = nieuwDossier('An Bos', 'Bo Smit');
  assert.ok(automatiseer(d)); assert.deepEqual(d.taken.map((t) => t.auto), ['kennismaking', 'opdracht']);
  assert.equal(d.taken[0].datum, plusDagen(vandaag(), 3)); assert.ok(!automatiseer(d));
  d.taken = []; assert.ok(!automatiseer(d)); assert.equal(d.taken.length, 0);
  d.stukken.akte = { status: 'binnen' }; automatiseer(d); assert.deepEqual(d.taken.map((t) => t.auto), ['stukken']);
  d.afspraken.verdeling = { status: 'besproken', tekst: 'x' }; automatiseer(d);
  assert.ok(!d.taken.some((t) => t.auto === 'kindgesprek'), 'geen kinderen, geen kindgesprek');
});
test('stukkenbrief: gevraagd, herinnering, en vanzelf klaar als alles binnen is', () => {
  const d = voorbeeld(); const n = stukkenVerstuurd(d); assert.ok(n > 0); automatiseer(d);
  const her = d.taken.find((t) => t.auto === 'nabellen'); assert.equal(her.datum, plusDagen(vandaag(), 14)); automatiseer(d);
  assert.equal(d.taken.filter((t) => t.auto === 'nabellen').length, 1);
  for (const s of nodigeStukken(d)) d.stukken[s.id].status = 'binnen';
  automatiseer(d); assert.ok(her.klaar);
});
test('document volgt het dossier tot iemand het wijzigt of vastzet', () => {
  const d = voorbeeld(), x = nieuwDocument(d, 'convenant'), y = nieuwDocument(d, 'overzicht');
  automatiseer(d); d.vermogen[0].waarde = '480000'; d.vermogen[0].bron = 'Taxatie'; automatiseer(d);
  assert.ok(y.tekst.includes('480.000')); d.afspraken.woning.tekst = 'Nieuwe woningtekst.'; automatiseer(d); assert.ok(x.tekst.includes('Nieuwe woningtekst.'));
  x.eigen = true; y.vast = true; const [a, b] = [x.tekst, y.tekst];
  d.afspraken.woning.tekst = 'Weer anders.'; d.vermogen[0].waarde = '490000'; automatiseer(d);
  assert.equal(x.tekst, a); assert.equal(y.tekst, b);
  assert.equal(controleer(d).filter((m) => m.titel.includes('loopt achter')).length, 2);
});
test('concepten vroeg klaarzetten maakt de fase niet verder', () => {
  const d = voorbeeld(), f = fase(d); assert.equal(zetKlaar(d).length, 4); assert.equal(fase(d), f); assert.equal(zetKlaar(d).length, 0);
  const ids = vulAfspraken(d); assert.ok(ids.length > 5 && !ids.includes('zorg')); assert.equal(fase(d), f);
});
test('eigen teksten, sjablonen en praktijkgegevens komen in documenten', () => {
  const o = ONDERWERPEN.find((x) => x.id === 'kwijting');
  zetPraktijk({ naam: 'Praktijk Zuid', begeleider: 'Kim', uurtarief: '150', extraStukken: 'Testament\n\n Testament', teksten: { kwijting: 'Voor {partner1} en {partner2}. {onbekend}', woning: 'Vooraf. {modeltekst}' }, sjablonen: [{ id: 's1', naam: 'Brief', tekst: '# Hoi {partner1}\n{adres2} {vandaag} {kinderalimentatie}' }] });
  const d = voorbeeld(); assert.equal(standaardtekst(d, o), 'Voor Marieke en Joost. {onbekend}');
  assert.ok(standaardtekst(d, ONDERWERPEN.find((x) => x.id === 'woning')).startsWith('Vooraf. De woning'));
  assert.ok(maakDocument(d, 'overeenkomst').includes('Praktijk Zuid, vertegenwoordigd door Kim'));
  assert.ok(maakDocument(d, 'eigen-s1').includes('# Hoi Marieke')); assert.ok(maakDocument(nieuwDossier(), 'eigen-s1').includes('[NOG INVULLEN: adres'));
  assert.equal(nodigeStukken(d).filter((s) => s.naam === 'Testament').length, 1); assert.equal(maakDocument(d, 'eigen-weg'), '');
  assert.equal(vul(d, '{constructor}'), '{constructor}');
});
test('de begintekst van elk onderwerp levert in een dossier hetzelfde op als het model', () => {
  const d = voorbeeld(); d.kinderen = d.kinderen.slice(0, 1);
  for (const o of ONDERWERPEN) { zetPraktijk({ ...nieuwePraktijk(), teksten: { [o.id]: beginTekst(o) } }); assert.equal(standaardtekst(d, o), o.model(d), o.id); }
});
test('werkvoorraad toont alleen wat nu speelt, oudste eerst', () => {
  const d = voorbeeld(); d.gesprekken = []; d.taken = [{ id: 'a', tekst: 'later', datum: plusDagen(vandaag(), 20) }, { id: 'b', tekst: 'nu', datum: vandaag() }, { id: 'c', tekst: 'laat', datum: plusDagen(vandaag(), -3) }, { id: 'e', tekst: 'klaar', datum: vandaag(), klaar: true }];
  assert.deepEqual(werkvoorraad([d]).map((x) => x.tekst), ['laat', 'nu']);
});
test('voorstellen: alleen geldig en nieuw, overschrijven en verzonnen citaat staan uit', () => {
  const d = voorbeeld(), tekst = 'Joost werkt nu als uitvoerder. Hij verdient netto 4100 euro. Zoon Tim is geboren op 1 mei 2020. Er is een caravan van 8000 euro.';
  const l = toetsVoorstellen({ velden: [
    { pad: 'partijen.1.beroep', waarde: 'uitvoerder', citaat: 'Joost werkt nu als uitvoerder' }, { pad: 'partijen.1.nbi', waarde: 4100, citaat: 'x' }, { pad: 'relatie.verzoek', waarde: '2026-13-40', citaat: 'x' },
    { pad: 'relatie.beschikking', waarde: '2026-12-01', citaat: 'staat er niet' }, { pad: '__proto__.x', waarde: 'y' }, { pad: 'partijen.0.adres', waarde: '[EMAIL]' }, { pad: 'partijen.0.geboorteplaats', waarde: 'utrecht' }],
    kinderen: [{ naam: 'Tim', geboren: '2020-05-01', citaat: 'Zoon Tim is geboren op 1 mei 2020' }, { naam: 'fenna' }], vermogen: [{ soort: 'boot', omschrijving: 'Caravan', waarde: '8000', schuld: '', citaat: 'een caravan van 8000 euro' }],
    afspraken: [{ onderwerp: 'pensioen', tekst: 'Zij verevenen.', citaat: '' }, { onderwerp: 'zelfbedacht', tekst: 'x' }], taken: [null, { tekst: 'Bespreken: vakantie', citaat: '' }], stuk: 'loon0' }, d, tekst);
  const v = (label) => l.find((x) => x.label.includes(label));
  assert.equal(l.length, 8, l.map((x) => x.label).join()); assert.equal(v('beroep').oud, 'Projectleider bouw'); assert.ok(!v('beroep').aan && !v('beschikking').aan && v('Kind').aan && v('Overig').aan);
  neemOver(d, l, 'Mail'); assert.equal(d.kinderen.length, 3); assert.equal(d.vermogen.at(-1).bron, 'Mail'); assert.equal(d.partijen[1].beroep, 'Projectleider bouw');
  assert.throws(() => toetsVoorstellen(null, d, ''));
  assert.ok(!/Marieke|Fenna|Joost/.test(afschermer(d).weg(opdrachtAanvullen(d, tekst))));
});
test('Word met huisstijl en logo is een geldig pakket', async () => {
  const b = new Uint8Array(await naarWord('# T', { naam: 'A & B', voettekst: '<x>', concept: true, logo: { bytes: new Uint8Array([1, 2]), breed: 100, hoog: 50 } }).arrayBuffer()), t = new TextDecoder().decode(b);
  assert.ok(t.includes('word/media/logo.png') && t.includes('A &amp; B') && t.includes('&lt;x&gt;') && t.includes('Concept'));
});
