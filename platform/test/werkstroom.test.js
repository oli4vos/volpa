import test from 'node:test';
import assert from 'node:assert/strict';
import { voorbeeld, nieuwDossier, nodigeStukken, normaliseer, agendapunten, komende } from '../js/model.js';
import { vandaag, plusDagen } from '../js/reken.js';
import { zetPraktijk, nieuwePraktijk } from '../js/praktijk.js';
import { automatiseer, nieuwDocument, pakOp, maaktVan, verstuurd, planGesprek, schrapGesprek, werkBijlagenBij } from '../js/automaat.js';
import { BERICHTEN, alsMail, maillink, adressen, zonderMail, agendabestand } from '../js/berichten.js';
import { GAT } from '../js/documenten.js';
import { controleer, isVerouderd } from '../js/regels.js';

const open = (d, auto) => d.taken.find((t) => t.auto === auto && !t.klaar);
const vers = () => { const d = nieuwDossier('An Bos', 'Bo Smit'); automatiseer(d); return d; };
test.beforeEach(() => zetPraktijk({ begeleider: 'Kim', naam: 'Praktijk Zuid' }));

test('een taak zet bericht en bijlage klaar, en volgt zichzelf op na versturen', () => {
  const d = vers(), t = open(d, 'opdracht'), doc = pakOp(d, t);
  assert.ok(doc.tekst.includes('Beste An en Bo') && doc.tekst.endsWith('Kim\nPraktijk Zuid')); assert.ok(!doc.tekst.includes(GAT));
  assert.equal(pakOp(d, t), doc, 'tweede keer opent hetzelfde bericht'); assert.equal(d.documenten.filter((x) => x.soort === 'overeenkomst').length, 1);
  verstuurd(d, doc); assert.ok(t.klaar); assert.equal(open(d, 'na:opdrachtmail').datum, plusDagen(vandaag(), 7));
  const tekst = doc.tekst; d.partijen[0].naam = 'Ans Bos'; automatiseer(d); assert.equal(doc.tekst, tekst, 'verstuurd verandert niet meer');
});
test('herinneren herhaalt zich tot alles binnen is', () => {
  const d = voorbeeld(); automatiseer(d); verstuurd(d, nieuwDocument(d, 'stukkenbrief')); automatiseer(d);
  for (let i = 0; i < 2; i++) { const t = open(d, 'nabellen'), m = pakOp(d, t); assert.equal(m.soort, 'herinnering'); verstuurd(d, m); automatiseer(d); assert.ok(t.klaar); }
  assert.equal(d.taken.filter((t) => t.auto === 'nabellen' && !t.klaar).length, 1);
  for (const s of nodigeStukken(d)) d.stukken[s.id].status = 'binnen'; automatiseer(d); assert.ok(!open(d, 'nabellen'));
});
test('een klaarstaand bericht volgt het dossier tot je het wijzigt', () => {
  const d = voorbeeld(), m = nieuwDocument(d, 'stukkenbrief'); assert.ok(m.tekst.includes('Hypotheekoverzicht'));
  d.stukken.hypotheek.status = 'binnen'; automatiseer(d); assert.ok(!m.tekst.includes('Hypotheekoverzicht'));
  m.eigen = true; m.tekst = 'Eigen'; d.stukken.aangifte = { status: 'binnen' }; automatiseer(d); assert.equal(m.tekst, 'Eigen');
  assert.ok(controleer(d).some((x) => x.titel.includes('ontbrekende stukken loopt achter')), 'aangepast en achterhaald geeft een waarschuwing');
});
test('gesprek: uitnodiging vooraf, verslag erna, één keer', () => {
  const d = vers(), g = planGesprek(d, { datum: plusDagen(vandaag(), 9), tijd: '10:00', plaats: 'Online' }); automatiseer(d); automatiseer(d);
  assert.ok(!open(d, 'kennismaking'), 'plannen vinkt de vaste taak af'); assert.equal(d.taken.filter((t) => t.auto === `uitnodiging:${g.id}`).length, 1); assert.ok(!open(d, `verslag:${g.id}`));
  const m = pakOp(d, open(d, `uitnodiging:${g.id}`)); assert.ok(m.tekst.includes('om 10.00 uur, Online') && m.tekst.includes('- Kennismaken')); assert.ok(!m.tekst.includes(GAT));
  g.datum = plusDagen(vandaag(), -1); automatiseer(d); automatiseer(d);
  assert.ok(!open(d, `uitnodiging:${g.id}`) && !d.documenten.includes(m), 'ongebruikte uitnodiging vervalt');
  const v = open(d, `verslag:${g.id}`); assert.equal(v.datum, plusDagen(vandaag(), 1)); assert.equal(maaktVan(v), 'verslagmail');
  const vm = pakOp(d, v), verslag = d.documenten.find((x) => x.soort === 'verslag'); assert.deepEqual(vm.bijlagen, [verslag.id]); assert.ok(verslag.tekst.includes('om 10.00 uur'));
  assert.ok(!verslag.tekst.includes('Overeenkomst van opdracht laten tekenen'), 'eigen werktaken staan niet in het verslag');
  verstuurd(d, vm); const g2 = planGesprek(d, { datum: vandaag(), tijd: '14:00' }); automatiseer(d); const vm2 = pakOp(d, open(d, `verslag:${g2.id}`)); assert.notEqual(vm2.bijlagen[0], verslag.id);
});
test('verzetten en schrappen ruimen op en vragen om nieuw bericht als er al is uitgenodigd', () => {
  const d = vers(), g = planGesprek(d, { datum: vandaag(), tijd: '10:00' }); automatiseer(d); const u = `uitnodiging:${g.id}`;
  verstuurd(d, pakOp(d, open(d, u))); assert.ok(open(d, `verslag:${g.id}`));
  planGesprek(d, { datum: plusDagen(vandaag(), 5), tijd: '11:00' }, g.id); automatiseer(d);
  assert.ok(!open(d, `verslag:${g.id}`)); const v = `verzet:${g.id}`, m = pakOp(d, open(d, v)); assert.ok(m.tekst.includes('11.00') && m.tekst.includes('eerdere afspraak vervalt')); m.eigen = true;
  schrapGesprek(d, g.id); automatiseer(d); assert.equal(komende(d).length, 0); assert.ok(!open(d, u) && !open(d, v)); assert.ok(pakOp(d, open(d, `afzegging:${g.id}`)).tekst.includes('om 11.00 uur gaat niet door')); assert.ok(!d.documenten.includes(m)); assert.ok(open(d, 'kennismaking'), 'plannen staat weer open');
});
test('taken vinken zichzelf af als het dossier het laat zien, maar maar één keer', () => {
  const d = voorbeeld(); d.gesprekken = []; for (const id of ['berusting', 'tekenen']) d.taken.push({ id, tekst: id, datum: '', klaar: false, auto: id });
  d.relatie.verzoek = '2026-12-01'; automatiseer(d); const t = d.taken.find((x) => x.id === 'tekenen'); assert.ok(t.klaar && open(d, 'berusting'));
  t.klaar = false; automatiseer(d); assert.ok(!t.klaar);
});
test('de agenda gaat naar beide partners en bevat dus geen notities of taken', () => {
  const d = voorbeeld(), l = agendapunten(d, d.gesprekken[0]).join('\n'); assert.ok(l.includes('Kosten van de kinderen: afronden'));
  assert.ok(!/Hypotheekadviseur|Joost wil/.test(nieuwDocument(d, 'uitnodiging', { gesprek: d.gesprekken[0] }).tekst)); assert.ok(l.split('\n').length <= 6);
});
test('eigen berichttekst en eigen document achter een taak', () => {
  zetPraktijk({ berichten: { opdrachtmail: '# Hoi\n\nDag {partner1}' }, sjablonen: [{ id: 's1', naam: 'Welkom', tekst: '# W\n{naam2}' }], werkwijze: [{ id: 'opdracht', fase: 0, tekst: 'A', dagen: 1, als: '' }, { id: 'z', fase: 0, tekst: 'B', dagen: 1, als: '', maakt: 'eigen-s1' }, { id: 'y', fase: 0, tekst: 'C', dagen: 1, als: '', maakt: 'eigen-weg' }] });
  const d = vers(); assert.ok(pakOp(d, open(d, 'opdracht')).tekst.includes('Dag An'), 'eerder bewaarde taken krijgen hun bericht'); assert.ok(pakOp(d, open(d, 'z')).tekst.includes('Bo Smit')); assert.equal(maaktVan(open(d, 'y')), '');
});
test('mail en agendabestand zijn geldig', () => {
  const d = voorbeeld(); d.partijen[1].email = 'x@y.nl?bcc=z@z.nl';
  for (const k of Object.keys(BERICHTEN)) { const x = nieuwDocument(d, k, { gesprek: d.gesprekken[0] }), m = alsMail(x.tekst); assert.ok(m.onderwerp && m.tekst.startsWith('Beste') && !/\{\w+\}|undefined/.test(x.tekst), k); const u = maillink(d, x); if (u) assert.equal(new URL(u).searchParams.get('subject'), m.onderwerp); }
  assert.deepEqual(adressen(d), ['marieke@example.nl']); assert.equal(maillink(d, { tekst: `# A\n${'b '.repeat(2000)}` }), '');
  const ics = agendabestand(d, { id: 'g', datum: '2027-01-12', tijd: '09:30', plaats: `Straat 1; hal, ${'é'.repeat(60)}` }); assert.ok(ics.includes('DTSTART:20270112T093000') && ics.includes('Straat 1\\; hal\\,')); assert.ok(ics.split('\r\n').every((r) => Buffer.byteLength(r) <= 75));
});
test('oudere dossiers zonder gesprekken blijven werken', () => {
  const oud = voorbeeld(); delete oud.gesprekken; oud.documenten = [{ id: 'q', soort: 'stukkenbrief', titel: 'Brief', tekst: 'Oud', bron: '', gewijzigd: '2026-01-01' }];
  const d = normaliseer(oud); automatiseer(d); assert.equal(d.documenten[0].tekst, 'Oud'); assert.deepEqual(d.gesprekken, []); assert.ok(nieuwePraktijk().werkwijze.every((s) => typeof s.maakt === 'string'));
});
test('een verslag hoort bij één gesprek', () => {
  const d = voorbeeld(); d.gesprekken = []; const oud = nieuwDocument(d, 'verslag'); planGesprek(d, { datum: vandaag(), tijd: '09:00' }); automatiseer(d);
  const m = pakOp(d, d.taken.find((t) => t.auto?.startsWith('verslag:'))); assert.ok(!m.bijlagen.includes(oud.id));
  d.taken.push({ id: 'p', tekst: 'Joost apart bellen', datum: '', klaar: false }); assert.ok(!nieuwDocument(d, 'verslag').tekst.includes('apart bellen'), 'eigen taken gaan nooit naar de partners');
});
test('aangepaste uitnodiging waarschuwt na verzetten', () => {
  const d = voorbeeld(); automatiseer(d); const m = pakOp(d, open(d, 'uitnodiging:g1')); m.eigen = true; m.tekst += ' x'; assert.ok(!isVerouderd(d, m));
  planGesprek(d, { datum: plusDagen(vandaag(), 20), tijd: '15:00' }, 'g1'); automatiseer(d); assert.ok(isVerouderd(d, m));
});
test('zelf afgevinkte uitnodiging telt als uitgenodigd, en een gewist verslag komt terug na verzetten', () => {
  const d = vers(), g = planGesprek(d, { datum: vandaag(), tijd: '10:00' }); automatiseer(d); open(d, `uitnodiging:${g.id}`).klaar = true;
  d.taken = d.taken.filter((t) => t.auto !== `verslag:${g.id}`); planGesprek(d, { datum: plusDagen(vandaag(), 3), tijd: '10:00' }, g.id); automatiseer(d); assert.ok(open(d, `verzet:${g.id}`));
  g.datum = vandaag(); automatiseer(d); assert.ok(open(d, `verslag:${g.id}`));
});
test('een nieuw gesprek plannen vinkt een openstaand verslag niet af', () => {
  const d = voorbeeld(); d.gesprekken = []; automatiseer(d); assert.ok(open(d, 'verslag')); planGesprek(d, { datum: plusDagen(vandaag(), 14), tijd: '10:00' }); automatiseer(d); assert.ok(open(d, 'verslag'));
});
test('eigen vaste taken worden gevolgd', () => {
  const s = (id, fase, tekst, maakt) => ({ id, fase, tekst, dagen: 4, als: '', maakt });
  zetPraktijk({ werkwijze: [s('verslag', 2, 'Vervolggesprek plannen', 'gesprek')] }); const d = voorbeeld(); d.gesprekken = [{ id: 'q', datum: plusDagen(vandaag(), -1), tijd: '10:00', plaats: '' }]; automatiseer(d);
  assert.ok(open(d, 'verslag') && !open(d, 'verslag:q')); planGesprek(d, { datum: plusDagen(vandaag(), 2), tijd: '10:00' }); assert.ok(!open(d, 'verslag'));
  zetPraktijk({ werkwijze: [s('z', 2, 'Notulen mailen', 'verslagmail')] }); automatiseer(d); assert.equal(open(d, 'verslag:q').tekst, 'Notulen mailen'); assert.equal(open(d, 'verslag:q').datum, plusDagen(vandaag(), 3));
});
test('bijlagen worden hersteld bij openen', () => {
  const d = vers(), t = open(d, 'opdracht'), m = pakOp(d, t); d.documenten = d.documenten.filter((x) => x.soort !== 'overeenkomst'); const nieuw = nieuwDocument(d, 'overeenkomst'); assert.deepEqual(pakOp(d, t).bijlagen, [nieuw.id]);
  const c = nieuwDocument(d, 'conceptmail'); assert.equal(c.bijlagen.length, 1); d.kinderen.push({ id: 'k', naam: 'Tim', geboren: '2020-01-01' }); automatiseer(d); assert.equal(werkBijlagenBij(d, c).bijlagen.length, 2); assert.ok(c.tekst.includes('Ouderschapsplan'));
});
test('herinnering noemt alleen wat is gevraagd en verdwijnt als alles binnen is', () => {
  const d = voorbeeld(), m = nieuwDocument(d, 'herinnering'); assert.equal(m.tekst.match(/^- /gm).length, 1); verstuurd(d, { ...m }); assert.ok(!d.stukken.aangifte);
  d.stukken.hypotheek.status = 'binnen'; automatiseer(d); assert.ok(!d.documenten.includes(m));
});
test('oude, nooit verstuurde stukkenbrief wordt niet hergebruikt; onbruikbaar adres wordt gemeld', () => {
  const d = voorbeeld(); d.documenten = [{ id: 'q', soort: 'stukkenbrief', titel: 'Brief', tekst: 'Oud', bron: '', eigen: false, gewijzigd: '2026-01-01' }]; d.taken.push({ id: 's', tekst: 's', datum: '', klaar: false, auto: 'stukken' });
  assert.notEqual(pakOp(d, d.taken.at(-1)).id, 'q'); d.partijen[1].email = 'joost.example.nl'; assert.deepEqual(zonderMail(d), ['Joost']);
});
