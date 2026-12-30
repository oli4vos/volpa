import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/reken.js';
import { voorbeeld, nieuwDossier, normaliseer } from '../js/model.js';
import { controleer, termijnen, vingerafdruk } from '../js/regels.js';
import { maakDocument, naarWord, SOORTEN_DOC } from '../js/documenten.js';
import { afschermer, opdracht, toetsBevindingen, samenvatting } from '../js/ai.js';

test('draagkracht volgt de tabel van 2026', () => {
  const o = { jaar: 2026, aantalKinderen: 2 };
  for (const [nbi, dk] of [[1900, 50], [1950, 50], [2000, 77], [2050, 96], [2100, 109], [2150, 116], [2200, 123]]) assert.ok(Math.abs(R.draagkracht(nbi, o) - dk) <= 1, `${nbi}`);
  assert.equal(R.draagkracht(1900, { jaar: 2026, aantalKinderen: 1 }), 25);
  assert.equal(R.draagkracht(3950, o), Math.round(.7 * (3950 * .7 - 1365)));
  assert.equal(R.draagkracht(2430, { ...o, aow: true }), 123);
});
test('eigen aandeel pakt de dichtstbijzijnde kolom', () => {
  assert.equal(R.eigenAandeel(5600, 2, 2026), 1260);
  assert.equal(R.eigenAandeel(5800, 2, 2026), 1375);
  assert.equal(R.eigenAandeel(12000, 1, 2026), 985);
});
test('kinderalimentatie bij overschot en bij tekort (rekenwijze rapport)', () => {
  const vol = R.kinderalimentatie({ nbgi: 3000, nbi: [4000, 4000], aantalKinderen: 1, betaler: 1, zorgdagen: 1, jaar: 2026 });
  assert.equal(vol.deel, 175); assert.equal(vol.korting, 53); assert.equal(vol.bedrag, 122);
  const krap = R.kinderalimentatie({ nbgi: 5000, nbi: [2200, 2300], aantalKinderen: 1, betaler: 1, zorgdagen: 1, jaar: 2026 });
  assert.equal(krap.tekort, 680 - krap.totaal);
  assert.equal(krap.bedrag, krap.draagkracht[1]); // helft van het tekort is groter dan de korting
  assert.equal(R.kinderalimentatie({ nbgi: 3000, nbi: [4000, 0], aantalKinderen: 1, betaler: 1, jaar: 2026 }), null);
});
test('indexering stapelt per jaar en stopt bij een onbekend jaar', () => {
  assert.deepEqual(R.indexeer(100, 2025, 2027).stappen.map((s) => s.bedrag), [104.6, 108.89]);
  assert.equal(R.indexeer(100, 2026, 2099).onbekend, 2028);
});
test('datums en duur partneralimentatie', () => {
  assert.equal(R.plusMaanden('2026-08-31', 6), '2027-02-28');
  assert.equal(R.maandenTussen('2020-01-31', '2020-02-29'), 0);
  const kort = R.duurPartneralimentatie({ huwelijk: '2020-01-01', verzoek: '2026-01-01', inschrijving: '2026-03-01' });
  assert.equal(kort.tot, '2029-03-01');
  const kind = R.duurPartneralimentatie({ huwelijk: '2020-01-01', verzoek: '2026-01-01', inschrijving: '2026-03-01', kinderen: [{ geboren: '2022-05-05' }] });
  assert.equal(kind.tot, '2034-05-05');
  const oud = R.duurPartneralimentatie({ huwelijk: '1995-01-01', verzoek: '2027-02-01', geborenOntvanger: '1968-01-01', aowDatum: '2035-04-01' });
  assert.ok(oud.voorlopig && oud.letOp.length === 1);
});
test('verdeling: overbedeling, privé en open posten', () => {
  const p = (waarde, schuld, naar, eigendom = 'samen') => ({ waarde, schuld, naar, eigendom });
  const r = R.verdeling([p(300000, 200000, '0'), p(20000, 0, '1'), p(10000, 0, 'helft'), p(50000, 0, '', 'prive1')]);
  assert.equal(r.totaal, 130000); assert.deepEqual(r.overbedeling, { van: 0, bedrag: 40000 }); assert.equal(r.prive[1], 50000);
  assert.equal(R.verdeling([p(100, 0, '')]).overbedeling, null);
});
test('controle vindt de bewuste fouten in het voorbeelddossier', () => {
  const t = controleer(voorbeeld()).map((b) => b.titel).join('|');
  for (const s of ['hoofdelijke aansprakelijkheid', 'Bedrag kinderalimentatie', 'Sem is betrokken', 'Studieschuld Marieke is nog niet toebedeeld', 'langer dan de wettelijke termijn', 'stukken ontbreken']) assert.ok(t.includes(s), s);
  assert.doesNotThrow(() => controleer(normaliseer({ id: 'x' })));
});
test('verouderd document en termijnen worden gemeld', () => {
  const d = voorbeeld(); const tekst = maakDocument(d, 'convenant');
  d.documenten = [{ soort: 'convenant', titel: 'Convenant', tekst, bron: vingerafdruk(tekst) }];
  assert.ok(!controleer(d).some((b) => b.titel.includes('loopt achter')));
  d.afspraken.woning.tekst += ' Gewijzigd.';
  assert.ok(controleer(d).some((b) => b.titel.includes('loopt achter')));
  d.relatie.beschikking = R.vandaag(); assert.equal(termijnen(d).length, 2);
});
test('alle documenten bouwen, ook uit een leeg dossier, en Word is een geldige zip', async () => {
  for (const d of [voorbeeld(), nieuwDossier()]) for (const s of Object.keys(SOORTEN_DOC)) { const t = maakDocument(d, s); assert.ok(t.startsWith('# ')); assert.ok(!/undefined|NaN|null/.test(t), `${s}: ${t}`); }
  const b = new Uint8Array(await naarWord('# T\n- a & <b>').arrayBuffer()); assert.equal(b[0], 0x50);
});
test('afschermen verwijdert namen en contactgegevens en zet ze terug', () => {
  const d = voorbeeld(), a = afschermer(d);
  const prompt = a.weg(opdracht.check(d, 'Mevrouw Van Dalen en JOOST wonen op Lindelaan 14. Bel 06 12345678, NL91ABNA0417164300, BSN 123456782.', 'brief'));
  for (const x of ['Marieke', 'Joost', 'JOOST', 'Dalen', 'Hendriks', 'Fenna', 'Sem', 'Lindelaan', '12345678', 'ABNA0417']) assert.ok(!prompt.includes(x), x);
  assert.equal(a.terug(a.weg('Marieke betaalt € 465.000 aan Joost Hendriks')), 'Marieke betaalt € 465.000 aan Joost Hendriks');
  assert.ok(!/12 april 1983/.test(a.weg(samenvatting(d))));
});
test('bevindingen: verzonnen citaat en onbekende bron vallen op', () => {
  const [x, y] = toetsBevindingen({ bevindingen: [{ titel: 'a', uitleg: 'b', citaat: 'Echte  tekst', bron: 'bw157', ernst: 'fout' }, { titel: 'a', uitleg: 'b', citaat: 'verzonnen', bron: 'constructor', ernst: 'x' }, {}] }, 'Dit is echte tekst.');
  assert.ok(x.citaatKlopt && x.bron === 'bw157'); assert.ok(!y.citaatKlopt && y.bron === '' && y.ernst === 'letop');
  assert.throws(() => toetsBevindingen({}, ''));
});
