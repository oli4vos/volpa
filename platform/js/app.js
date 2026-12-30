// Schermen en bediening.
import { start, Fout } from './opslag.js';
import { BRONNEN } from './bronnen.js';
import { ONDERWERPEN, VORMEN, SOORTEN, STATUS, FASEN, fase, nieuwDossier, normaliseer, nieuwId, voorbeeld, dossiernaam, voornaam, relevante, nodigeStukken, minderjarig, gehuwd, berekenKinderen, berekenDuur, komende, laatsteGesprek, gesprekstekst } from './model.js';
import { BERICHTEN, isVastBericht, isBericht, berichttekst, maillink, alsMail, adressen, zonderMail, agendabestand } from './berichten.js';
import { praktijk, zetPraktijk, nieuwePraktijk, standaardtekst, beginTekst, eigenTeksten, vul, INVULVELDEN, OPGEBOUWD } from './praktijk.js';
import { automatiseer, nieuwDocument, zetKlaar, vulAfspraken, werkvoorraad, wanneer, onaangeroerd, afdruk, maaktVan, klaargezet, pakOp, werkBijlagenBij, STUKKENMAIL, verstuurd, planGesprek, schrapGesprek } from './automaat.js';
import { opdrachtAanvullen, toetsVoorstellen, neemOver } from './aanvullen.js';
import { euro, datumNL, verdeling, indexeer, INDEXERING, vandaag, leeftijd, dagenTussen } from './reken.js';
import { controleer, termijnen, voortgang, volgendeStap, isVerouderd } from './regels.js';
import { SOORTEN_DOC, docnaam, maakDocument, naarWord, leesBestand, GAT } from './documenten.js';
import { afschermer, opdracht, toetsBevindingen, samenvatting } from './ai.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TABS = { overzicht: 'Overzicht', gegevens: 'Gegevens', stukken: 'Stukken', geld: 'Geld', afspraken: 'Afspraken', documenten: 'Documenten' };

let env, dossiers = [], d = null, tab = 'overzicht';
const scherm = { onderwerp: null, doc: null, zoek: '', bezig: null, terug: null, praat: false, zeker: null, stuk: { naam: '', tekst: '' }, fout: null, inv: { naam: '', tekst: '' }, voorstellen: null, praktijk: false, ptekst: null, sjab: null, pbericht: null, plan: null, zend: null };

// ---------- opslaan ----------
const wachtrij = new Map(); let bezigMetOpslaan = false, timer;
function wijzig(dossier = d) {
  dossier.gewijzigd = vandaag();
  wachtrij.set(dossier.id, dossier); toonStatus('Opslaan…'); clearTimeout(timer); timer = setTimeout(bewaarNu, 700);
}
async function bewaarNu() {
  if (bezigMetOpslaan || !wachtrij.size) return;
  bezigMetOpslaan = true;
  const [id, x] = wachtrij.entries().next().value; wachtrij.delete(id);
  try { await env.bewaar(JSON.parse(JSON.stringify(x))); toonStatus(wachtrij.size ? 'Opslaan…' : 'Opgeslagen'); bezigMetOpslaan = false; if (wachtrij.size) bewaarNu(); } catch (e) {
    bezigMetOpslaan = false;
    if (!wachtrij.has(id)) wachtrij.set(id, x);
    toonStatus('Niet opgeslagen. We proberen het zo opnieuw.', true); clearTimeout(timer); timer = setTimeout(bewaarNu, 5000);
  }
}
function toonStatus(t, fout) { const s = $('#status'); if (s) { s.textContent = t; s.classList.toggle('mis', !!fout); } }
addEventListener('beforeunload', (e) => { if (wachtrij.size || bezigMetOpslaan) { bewaarNu(); e.preventDefault(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) bewaarNu(); });

// ---------- hulpjes voor velden ----------
// Paden die met 'praktijk.' beginnen gaan over de praktijk, de rest over het open dossier.
const wortel = (k) => (k[0] === 'praktijk' ? [praktijk, k.slice(1)] : [d, k]);
const lees = (pad) => { const [o, k] = wortel(pad.split('.')); return k.reduce((x, y) => x?.[y], o); };
function zet(pad, waarde) { const [basis, k] = wortel(pad.split('.')), l = k.pop(); let o = basis; for (const x of k) o = o[x] ??= {}; o[l] = waarde; wijzig(basis); }
export function leesGeld(t) {
  let s = t.replace(/[€\s]/g, ''); if (!s) return '';
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(s) ? s : null;
}
const toonGeld = (v) => (v === '' || v == null ? '' : new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2, minimumFractionDigits: Number(v) % 1 ? 2 : 0 }).format(Number(v)));
const vid = (pad) => 'v-' + pad.replace(/\./g, '-');
function veld(label, pad, { type = 'text', hint = '', opties, klas = '', plek = '' } = {}) {
  const w = lees(pad) ?? '', id = vid(pad), h = hint ? ` aria-describedby="${id}-h"` : '';
  let in_;
  if (opties) in_ = `<select id="${id}" data-pad="${pad}"${h}>${Object.entries(opties).map(([k, v]) => `<option value="${esc(k)}"${String(w) === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
  else if (type === 'geld') in_ = `<span class="geld"><span aria-hidden="true">€</span><input id="${id}" data-pad="${pad}" data-geld inputmode="decimal" autocomplete="off" value="${esc(toonGeld(w))}"${h}></span>`;
  else if (type === 'tekst') in_ = `<textarea id="${id}" data-pad="${pad}" rows="3" placeholder="${esc(plek)}"${h}>${esc(w)}</textarea>`;
  else in_ = `<input id="${id}" data-pad="${pad}" type="${type}" autocomplete="off" value="${esc(w)}" placeholder="${esc(plek)}"${h}>`;
  return `<div class="veld ${klas}"><label for="${id}">${esc(label)}</label>${in_}${hint ? `<small id="${id}-h">${hint}</small>` : ''}</div>`;
}
const keuze = (naam, pad, opties) => `<div class="keuze" role="group" aria-label="${esc(naam)}">${Object.entries(opties).map(([k, v]) => `<button type="button" id="${vid(pad)}-${k || 'geen'}" data-doe="kies" data-pad="${pad}" data-w="${k}" aria-pressed="${String((lees(pad) || Object.keys(opties)[0])) === k}">${esc(v)}</button>`).join('')}</div>`;
const knop = (tekst, doe, { soort = '', data = {}, id = '', uit = false } = {}) => `<button type="button" class="knop ${soort}" data-doe="${doe}"${id ? ` id="${id}"` : ''}${uit ? ' disabled' : ''}${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}>${esc(tekst)}</button>`;
const wie = () => ({ '': 'Nog kiezen', 0: voornaam(d, 0), 1: voornaam(d, 1) });
const bronlink = (k) => (BRONNEN[k] ? `<a href="${BRONNEN[k].url}" target="_blank" rel="noopener">${esc(BRONNEN[k].naam)}</a>` : '');
const fout = () => (scherm.fout ? `<p class="melding mis" role="alert">${esc(scherm.fout)}</p>` : '');
const wachten = (sleutel, tekst) => (scherm.bezig?.sleutel === sleutel ? `<p class="melding bezig" role="status"><span class="stip"></span>${tekst} ${knop('Stop', 'stop', { soort: 'tekst' })}</p>` : '');
const zekerknop = (tekst, doe, data, vraag = 'Zeker weten? Klik om te verwijderen') => (scherm.zeker === doe + (data.id || '') ? knop(vraag, doe, { soort: 'gevaar', data }) : knop(tekst, 'vraagzeker', { soort: 'tekst', data: { ...data, na: doe } }));

// ---------- taken en gesprekken ----------
/** Knop die het werk achter een taak klaarzet. */
function taakknop(x, t) {
  const m = t.klaar ? '' : maaktVan(t); if (!m) return '';
  const n = m === 'gesprek' ? 'Plan gesprek' : klaargezet(x, t) ? 'Openen' : 'Zet klaar';
  return `<button type="button" class="knop klein" id="doe-${t.id}" data-doe="pakop" data-id="${t.id}" data-dossier="${x.id}" aria-label="${n}: ${esc(t.tekst)}">${n}</button>`;
}
function gesprekSectie() {
  const l = komende(d), g = l.find((x) => x.id === scherm.plan), vorige = d.gesprekken.at(-1);
  const rij = l.filter((x) => x !== g).map((x) => `<li><span><b>${esc(gesprekstekst(x))}</b>${x.plaats ? `<small>${esc(x.plaats)}</small>` : ''}</span><span class="acties">${env.download ? knop('Zet in agenda', 'agenda', { soort: 'klein', data: { id: x.id } }) : ''}${knop('Verzetten', 'verzet', { soort: 'tekst', data: { id: x.id } })}${zekerknop('Schrappen', 'schrap', { id: x.id }, 'Zeker weten? Klik om te schrappen')}</span></li>`).join('');
  const open = scherm.plan !== null || !l.length;
  return `<section><h2>Gesprekken</h2>${rij ? `<ul class="gesprekken">${rij}</ul>` : ''}
  ${open ? `<form class="rij" id="plangesprek"><div class="veld kort"><label for="g-datum">Datum</label><input id="g-datum" type="date" min="${vandaag()}" value="${g?.datum || ''}" required></div><div class="veld krap"><label for="g-tijd">Tijd</label><input id="g-tijd" type="time" value="${g?.tijd || ''}" required></div><div class="veld"><label for="g-plaats">Waar</label><input id="g-plaats" autocomplete="off" value="${esc(g ? g.plaats : vorige?.plaats ?? praktijk.adres)}" placeholder="Adres of online"></div><button class="knop">${g ? 'Gesprek verzetten' : 'Gesprek plannen'}</button>${l.length ? knop('Annuleren', 'planweg', { soort: 'tekst' }) : ''}</form><p class="stil klein">De uitnodiging met agenda staat daarna meteen klaar.${praktijk.werkwijze.some((s) => s.maakt === 'verslagmail') ? ' Na het gesprek volgt het verslag.' : ''}</p>` : knop('Nog een gesprek plannen', 'planbij', { soort: 'tekst' })}</section>`;
}

// ---------- schermen ----------
function lijstScherm() {
  const z = scherm.zoek.toLowerCase(), l = dossiers.filter((x) => dossiernaam(x).toLowerCase().includes(z)).sort((a, b) => (b.gewijzigd || '').localeCompare(a.gewijzigd || ''));
  const w = werkvoorraad(dossiers), meer = scherm.alles ? w : w.slice(0, 6);
  return `<div class="smal"><header class="kop"><h1>Dossiers</h1></header>
  ${w.length ? `<section class="vandaag"><h2>Deze week</h2><ul class="taken">${meer.map((x) => `<li>${x.taak ? `<label><input type="checkbox" data-doe="taak" data-id="${x.taak}" data-dossier="${x.d.id}"><span>${esc(x.tekst)}</span></label>` : `<span class="termijn">${esc(x.tekst)}</span>`}${x.taak ? taakknop(x.d, x.d.taken.find((t) => t.id === x.taak)) : ''}<a href="#${x.d.id}-overzicht">${esc(x.wie)}</a><small${x.dagen < 0 ? ' class="mis"' : ''}>${wanneer(x.dagen, x.datum)}</small></li>`).join('')}</ul>${w.length > meer.length ? knop(`Toon alle ${w.length}`, 'alles', { soort: 'tekst' }) : ''}</section>` : ''}
  <form class="nieuw" id="nieuw"><h2>Nieuw dossier</h2><div class="rij"><div class="veld"><label for="n-a">Eerste partner</label><input id="n-a" autocomplete="off" placeholder="Voor- en achternaam" required></div><div class="veld"><label for="n-b">Tweede partner</label><input id="n-b" autocomplete="off" placeholder="Voor- en achternaam" required></div><button class="knop hoofd">Dossier starten</button></div></form>
  ${dossiers.length > 5 ? `<div class="veld zoek"><label for="zoek">Zoek op naam</label><input id="zoek" type="search" value="${esc(scherm.zoek)}"></div>` : ''}
  <ul class="dossiers" id="dossierlijst">${dossierRijen(l)}</ul></div>`;
}
const dossierRijen = (l) => l.map((x) => { const s = volgendeStap(x), v = voortgang(x); return `<li><a href="#${x.id}-overzicht"><span class="naam">${esc(dossiernaam(x))}${x.voorbeeld ? '<em class="label">Voorbeeld</em>' : ''}</span><span class="stap">${esc(s.titel)}</span><span class="fase">${FASEN[fase(x)]}</span><span class="balk" role="img" aria-label="${v.procent} procent compleet"><i style="width:${v.procent}%"></i></span></a></li>`; }).join('') || '<li class="leeg">Geen dossier gevonden.</li>';

const klaarMerk = { gegevens: () => d.partijen.every((p) => p.naam && p.geboren && p.adres) && !!d.relatie.datum && minderjarig(d).every((k) => k.geboren && k.betrokken), stukken: () => { const [a, b] = voortgang(d).stukken; return a === b; }, geld: () => verdeling(d.vermogen).compleet && (!minderjarig(d).length || d.kosten.bedrag !== ''), afspraken: () => { const [a, b] = voortgang(d).afspraken; return a === b; }, documenten: () => d.documenten.some((x) => x.soort === 'convenant' && !x.tekst.includes(GAT)) && (!minderjarig(d).length || d.documenten.some((x) => x.soort === 'plan' && !x.tekst.includes(GAT))) };
const navHtml = () => Object.entries(TABS).map(([k, n]) => `<a href="#${d.id}-${k}"${k === tab ? ' aria-current="page"' : ''}>${n}${klaarMerk[k]?.() ? '<span class="vink" aria-label="klaar">✓</span>' : ''}</a>`).join('');

const LIVE = {
  post: (i) => { const v = d.vermogen[i], n = (Number(v.waarde) || 0) - (Number(v.schuld) || 0); return `<span>${esc(v.omschrijving || SOORTEN[v.soort])}<small>${v.eigendom !== 'samen' ? `Privé ${esc(voornaam(d, Number(v.eigendom.slice(-1))))}` : v.naar === 'helft' ? 'Ieder de helft' : v.naar !== '' ? `Naar ${esc(voornaam(d, Number(v.naar)))}` : '<b class="mis">Nog toebedelen</b>'}</small></span><strong>${v.waarde || v.schuld ? euro(n) : '<b class="mis">Bedrag invullen</b>'}</strong>`; },
  nav: navHtml,
  naam: () => esc(dossiernaam(d)),
  verdeling: () => {
    const r = verdeling(d.vermogen);
    if (!d.vermogen.length) return '';
    return `<div class="uitkomst"><div><span>Samen te verdelen</span><strong>${euro(r.totaal)}</strong></div>${[0, 1].map((i) => `<div><span>${esc(voornaam(d, i))} krijgt</span><strong>${euro(r.naar[i])}</strong></div>`).join('')}<p>${!r.compleet ? `Nog ${r.open} ${r.open === 1 ? 'post' : 'posten'} toebedelen. Daarna staat hier wie wat verrekent.` : r.overbedeling ? `<b>${esc(voornaam(d, r.overbedeling.van))} betaalt ${euro(r.overbedeling.bedrag)} aan ${esc(voornaam(d, 1 - r.overbedeling.van))}</b>, zodat ieder ${euro(r.helft)} heeft.` : 'Ieder krijgt evenveel. Er hoeft niets te worden verrekend.'}${r.prive[0] || r.prive[1] ? ` Privévermogen telt niet mee.` : ''}${['voorwaarden', 'samen'].includes(d.relatie.vorm) ? ' Dit gaat uit van helft-helft. Controleer of de huwelijkse voorwaarden of het samenlevingscontract iets anders zeggen.' : ''}</p></div>`;
  },
  kinderen: () => {
    const r = berekenKinderen(d);
    if (!r) return '<p class="stil">Vul de inkomens in en kies wie betaalt. De berekening verschijnt vanzelf.</p>';
    const b = Number(d.kosten.betaler);
    return `<div class="uitkomst"><div><span>Berekende bijdrage</span><strong>${euro(r.bedrag)} <small>per maand</small></strong></div><details><summary>Hoe is dit berekend?</summary><ol><li>De kinderen kosten samen ${euro(r.aandeel)} per maand volgens de behoeftetabel ${r.normjaar}.</li><li>Draagkracht: ${esc(voornaam(d, 0))} ${euro(r.draagkracht[0])}, ${esc(voornaam(d, 1))} ${euro(r.draagkracht[1])}.</li><li>${r.tekort ? `Samen komen zij ${euro(r.tekort)} tekort. ${esc(voornaam(d, b))} draagt bij tot de eigen draagkracht.` : `Naar verhouding is het deel van ${esc(voornaam(d, b))} ${euro(r.deel)}.`}</li><li>${r.tekort ? `De zorgkorting is ${euro(r.korting)}, verminderd met de helft van het tekort.` : `Daar gaat ${euro(r.korting)} zorgkorting af voor de dagen dat de kinderen bij ${esc(voornaam(d, b))} zijn.`}</li></ol><p>${bronlink('normen')}</p></details><p>Indicatie met normen van ${r.normjaar}. Zonder bijzondere lasten, kindgebonden budget of samengesteld gezin. Gebruik voor de definitieve berekening je alimentatieprogramma.</p></div>`;
  },
  duur: () => { const r = berekenDuur(d); if (!r) return ''; return `<div class="uitkomst"><div><span>Wettelijke termijn${r.voorlopig ? ', schatting' : ''}</span><strong>tot ${datumNL(r.tot)}</strong></div><p>${r.regel}.${r.voorlopig ? ' De termijn start bij inschrijving van de beschikking.' : ''} ${r.letOp.map(esc).join(' ')} ${bronlink('bw157')}</p></div>`; },
  index: () => {
    const b = Number(d.kosten.bedrag) || Number(d.partner.bedrag); if (!b) return '';
    const j = Math.max(...Object.keys(INDEXERING).map(Number)), s = indexeer(b, j - 1, j).stappen[0];
    return `<p class="stil">Alimentatie stijgt elk jaar met de wettelijke indexering. Per 1 januari ${j} is dat ${String(s.percentage).replace('.', ',')}%. Een bijdrage van ${euro(b)} die in ${j - 1} al liep, wordt dan ${euro(s.bedrag, 2)}. ${bronlink('bw402a')}</p>`;
  },
};
const live = (n, el = 'div') => `<${el} data-live="${n}">${LIVE[n]()}</${el}>`;

const bevinding = (b, ai) => `<li class="${b.ernst}"><details><summary><span class="punt" aria-hidden="true"></span><span><span class="sr">${{ fout: 'Eerst oplossen: ', letop: 'Beoordelen: ', info: 'Ter info: ' }[b.ernst]}</span>${esc(b.titel)}${ai ? '<em class="label">Assistent</em>' : ''}</span></summary><div><p>${esc(b.uitleg)}</p>${b.citaat ? `<blockquote>${esc(b.citaat)}</blockquote>${b.citaatKlopt ? '' : '<p class="melding mis">Deze passage staat niet letterlijk in het stuk. Controleer dit punt extra goed.</p>'}` : ''}${b.voorstel ? `<p><b>Voorstel:</b> ${esc(b.voorstel)}</p>` : ''}<p class="acties">${b.naar && b.naar !== tab ? `<a class="knop klein" href="#${d.id}-${b.naar}">Naar ${TABS[b.naar].toLowerCase()}</a>` : ''}${ai ? knop('Afgehandeld', 'afgehandeld', { soort: 'klein', data: { id: b.id } }) : ''}${b.bron ? bronlink(b.bron) : ''}</p></div></details></li>`;

const SCHERM = {
  overzicht() {
    const s = volgendeStap(d), b = controleer(d), groep = (e) => [...d.bevindingen.filter((x) => x.ernst === e).map((x) => bevinding(x, true)), ...b.filter((x) => x.ernst === e).map((x) => bevinding(x))];
    const f = groep('fout'), l = groep('letop'), i = groep('info'), t = termijnen(d);
    const rij = (x) => `<li><label><input type="checkbox" data-doe="taak" data-id="${x.id}"${x.klaar ? ' checked' : ''}><span>${esc(x.tekst)}${x.datum ? `<small${!x.klaar && x.datum < vandaag() ? ' class="mis"' : ''}>${wanneer(dagenTussen(vandaag(), x.datum), x.datum)}</small>` : ''}</span></label>${taakknop(d, x)}<button type="button" class="kruis" data-doe="taakweg" data-id="${x.id}" aria-label="Taak verwijderen: ${esc(x.tekst)}">×</button></li>`;
    const op = d.taken.filter((x) => !x.klaar).sort((x, y) => (x.datum || '9999').localeCompare(y.datum || '9999')), af = d.taken.filter((x) => x.klaar);
    const taken = `<section><h2>Mijn taken</h2>${op.length ? `<ul class="taken">${op.map(rij).join('')}</ul>` : '<p class="goed">Alles is gedaan.</p>'}${af.length ? `<details class="meer"${scherm.gedaan ? ' open' : ''}><summary data-doe="gedaan">${af.length} afgerond</summary><ul class="taken">${af.map(rij).join('')}</ul></details>` : ''}
    <form class="rij" id="taak"><div class="veld"><label for="t-tekst">Nieuwe taak</label><input id="t-tekst" autocomplete="off" required></div><div class="veld kort"><label for="t-datum">Datum</label><input id="t-datum" type="date"></div><button class="knop">Toevoegen</button></form></section>`;
    return `<section class="volgende"><p>Volgende stap</p><h2>${esc(s.titel)}</h2><p>${esc(s.uitleg)}</p>${s.naar === 'overzicht' ? '' : knop(s.knop, 'ganaar', { soort: 'hoofd', data: { naar: s.naar, onderwerp: s.onderwerp || '' } })}</section>
    ${taken}${gesprekSectie()}
    ${env.ai ? aanvulSectie() : ''}
    <section><div class="tussenkop"><h2>Controle</h2>${env.ai ? knop('Laat de assistent meelezen', 'aicheck', { uit: !!scherm.bezig, id: 'aicheck' }) : ''}</div>
    ${wachten('check', 'De assistent leest het dossier. Dit duurt meestal een halve minuut tot twee minuten.')}${scherm.invFout ? '' : fout()}
    ${scherm.klaar ? `<p class="melding" role="status">${esc(scherm.klaar)}</p>` : ''}
    ${f.length ? `<h3>Eerst oplossen <span>${f.length}</span></h3><ul class="punten">${f.join('')}</ul>` : '<p class="goed">Niets dat je eerst moet oplossen.</p>'}
    ${l.length + i.length ? `<details class="meer"${f.length && !scherm.klaar ? '' : ' open'}><summary>Nog ${l.length + i.length} ${l.length + i.length === 1 ? 'punt' : 'punten'} om te beoordelen</summary><ul class="punten">${l.join('')}${i.join('')}</ul></details>` : ''}</section>
    ${t.length ? `<section><h2>Termijnen</h2><ul class="termijnen">${t.map((x) => `<li${x.dagen < 14 ? ' class="mis"' : ''}><strong>${datumNL(x.datum)}</strong><span>${esc(x.naam)}<small>${esc(x.uitleg)}</small></span></li>`).join('')}</ul></section>` : ''}`;
  },

  gegevens() {
    return `${[0, 1].map((i) => `<section><h2>${i ? 'Tweede' : 'Eerste'} partner</h2><div class="velden">${veld('Voor- en achternaam', `partijen.${i}.naam`)}${veld('Geboortedatum', `partijen.${i}.geboren`, { type: 'date' })}${veld('Geboorteplaats', `partijen.${i}.geboorteplaats`)}${veld('Adres', `partijen.${i}.adres`, { plek: 'Straat 1, 1234 AB Plaats' })}${veld('E-mail', `partijen.${i}.email`, { type: 'email' })}${veld('Beroep', `partijen.${i}.beroep`)}${veld('Pensioen bij', `partijen.${i}.pensioen`, { plek: 'Bijvoorbeeld ABP' })}</div></section>`).join('')}
    <section><h2>Relatie</h2><div class="velden">${veld('Soort relatie', 'relatie.vorm', { opties: VORMEN, klas: 'breed' })}${veld(gehuwd(d) ? 'Datum huwelijk of partnerschap' : 'Samenwonend sinds', 'relatie.datum', { type: 'date' })}${gehuwd(d) ? veld('Plaats', 'relatie.plaats') : ''}${veld('Peildatum vermogen', 'relatie.peildatum', { type: 'date', hint: 'Op deze datum tellen de saldi.' })}</div></section>
    <section><h2>Kinderen</h2>${d.kinderen.map((k, i) => `<fieldset><legend>${esc(k.naam || 'Kind')}${leeftijd(k.geboren) !== null ? `, ${leeftijd(k.geboren)} jaar` : ''}</legend><div class="velden">${veld('Naam', `kinderen.${i}.naam`)}${veld('Geboortedatum', `kinderen.${i}.geboren`, { type: 'date' })}${veld('Hoe is dit kind betrokken bij de afspraken?', `kinderen.${i}.betrokken`, { type: 'tekst', klas: 'breed', plek: 'Bijvoorbeeld: gesprek op 3 december, wil dicht bij school wonen' })}</div>${zekerknop('Kind verwijderen', 'kindweg', { id: k.id })}</fieldset>`).join('')}${knop('Kind toevoegen', 'kindbij')}</section>
    ${gehuwd(d) ? `<section><h2>Rechtbank</h2><p class="stil">Vul in wat bekend is. Het dossier rekent de termijnen uit.</p><div class="velden drie">${veld('Verzoek ingediend', 'relatie.verzoek', { type: 'date' })}${veld('Datum beschikking', 'relatie.beschikking', { type: 'date' })}${veld('Ingeschreven bij gemeente', 'relatie.inschrijving', { type: 'date' })}</div></section>` : ''}
    <section class="weg">${zekerknop('Dossier verwijderen', 'dossierweg', { id: d.id })}</section>`;
  },

  stukken() {
    const s = nodigeStukken(d), mist = s.filter((x) => x.status !== 'binnen').length;
    return `<section><div class="tussenkop"><p>Deze lijst volgt uit het dossier en je vaste stukken.</p>${mist ? knop('Maak verzoekbrief', 'maakdoc', { data: { soort: 'stukkenbrief' } }) : ''}</div><ul class="stukken">${s.map((x) => `<li${x.status === 'binnen' ? ' class="klaar"' : ''}><span>${esc(x.naam)}</span>${keuze(x.naam, `stukken.${x.id}.status`, { '': 'Nog vragen', gevraagd: 'Gevraagd', binnen: 'Binnen' })}${x.eigen ? `<button type="button" class="kruis" data-doe="stukweg" data-naam="${esc(x.naam)}" aria-label="Verwijderen: ${esc(x.naam)}">×</button>` : ''}</li>`).join('')}</ul><form class="rij" id="stukbij"><div class="veld"><label for="s-naam">Ander stuk nodig in dit dossier?</label><input id="s-naam" autocomplete="off" required></div><button class="knop">Toevoegen</button></form></section>`;
  },

  geld() {
    const mk = minderjarig(d).length;
    return `<section><h2>Bezittingen en schulden</h2>${d.vermogen.map((v, i) => `<article class="post"><h3><button type="button" id="p-${v.id}" data-doe="post" data-id="${v.id}" aria-expanded="${scherm.post === v.id}"><span data-live="post:${i}">${LIVE.post(i)}</span></button></h3>${scherm.post !== v.id ? '' : `<div class="binnen"><div class="velden">${veld('Soort', `vermogen.${i}.soort`, { opties: SOORTEN })}${veld('Omschrijving', `vermogen.${i}.omschrijving`)}${v.soort === 'schuld' ? '' : veld('Waarde', `vermogen.${i}.waarde`, { type: 'geld' })}${['woning', 'schuld', 'auto', 'onderneming', 'overig'].includes(v.soort) ? veld(v.soort === 'woning' ? 'Hypotheek' : 'Schuld', `vermogen.${i}.schuld`, { type: 'geld' }) : ''}${veld('Van wie', `vermogen.${i}.eigendom`, { opties: { samen: 'Van samen', prive0: `Privé ${voornaam(d, 0)}`, prive1: `Privé ${voornaam(d, 1)}` } })}${v.eigendom === 'samen' ? veld('Gaat naar', `vermogen.${i}.naar`, { opties: { ...wie(), helft: v.soort === 'woning' ? 'Verkopen en delen' : 'Ieder de helft' } }) : ''}${veld('Waar komt het bedrag vandaan?', `vermogen.${i}.bron`, { plek: 'Bijvoorbeeld: afschrift 1 november' })}</div>${zekerknop('Verwijderen', 'postweg', { id: v.id })}</div>`}</article>`).join('')}
    <div class="toevoegen"><span>Toevoegen:</span>${Object.entries(SOORTEN).map(([k, n]) => knop(n, 'postbij', { soort: 'klein', data: { soort: k } })).join('')}</div>${live('verdeling')}</section>
    <section><h2>Inkomens</h2><div class="velden">${[0, 1].map((i) => veld(`Bruto per jaar ${voornaam(d, i)}`, `partijen.${i}.bruto`, { type: 'geld' }) + veld(`Netto besteedbaar per maand ${voornaam(d, i)}`, `partijen.${i}.nbi`, { type: 'geld' })).join('')}</div></section>
    ${mk ? `<section><h2>Kinderalimentatie</h2><div class="velden">${veld('Netto gezinsinkomen per maand', 'kosten.nbgi', { type: 'geld', hint: 'Het inkomen dat het gezin samen had voor de scheiding.' })}${veld('Wie betaalt?', 'kosten.betaler', { opties: wie() })}${veld('Dagen zorg per week bij de betaler', 'kosten.zorgdagen', { opties: { 0: 'Minder dan 1 dag', 1: 'Gemiddeld 1 dag', 2: 'Gemiddeld 2 dagen', 3: 'Gemiddeld 3 dagen of meer' } })}${veld('Afgesproken bedrag per maand', 'kosten.bedrag', { type: 'geld', hint: 'Voor alle kinderen samen.' })}</div>${live('kinderen')}</section>` : ''}
    ${gehuwd(d) ? `<section><h2>Partneralimentatie</h2><div class="velden">${veld('Wie betaalt?', 'partner.betaler', { opties: wie() })}${veld('Afgesproken bruto per maand', 'partner.bedrag', { type: 'geld' })}${veld('Betalen tot', 'partner.eind', { type: 'date' })}${d.partner.betaler !== '' ? veld(`AOW-datum ${voornaam(d, 1 - Number(d.partner.betaler))}`, `partijen.${1 - Number(d.partner.betaler)}.aowDatum`, { type: 'date', hint: 'Alleen nodig bij een huwelijk langer dan vijftien jaar.' }) : ''}</div><label class="vinkje"><input type="checkbox" data-pad="partner.nietWijziging"${d.partner.nietWijziging ? ' checked' : ''}> <span>Niet-wijzigingsbeding opnemen</span></label>${live('duur')}</section>` : ''}
    ${live('index')}`;
  },

  afspraken() {
    const deel = (k, n) => { const l = relevante(d).filter((o) => o.deel === k); return l.length ? `<section><h2>${n}</h2><div class="onderwerpen">${l.map((o) => {
      const a = d.afspraken[o.id] || {}, st = a.status || 'open', open = scherm.onderwerp === o.id, p = `afspraken.${o.id}`;
      return `<article class="${st}${open ? ' uit' : ''}" id="o-${o.id}"><h3><button type="button" data-doe="onderwerp" data-id="${o.id}" id="ok-${o.id}" aria-expanded="${open}"><span>${esc(o.naam)}${o.verplicht ? '<small>Wettelijk verplicht</small>' : ''}</span><em class="chip ${st}">${STATUS[st]}</em></button></h3>${open ? `<div class="binnen">
        <div class="veld"><label for="${vid(`${p}.tekst`)}">Afspraak</label><textarea id="${vid(`${p}.tekst`)}" data-pad="${p}.tekst" rows="7" placeholder="Schrijf zelf, of begin met de standaardtekst.">${esc(a.tekst || '')}</textarea></div>
        <p class="acties">${knop('Standaardtekst invullen', 'model', { soort: 'klein', data: { id: o.id } })}${env.ai ? knop('Laat de assistent schrijven', 'aiafspraak', { soort: 'klein', data: { id: o.id }, uit: !!scherm.bezig }) : ''}${scherm.terug?.id === o.id ? knop('Vorige tekst terugzetten', 'terug', { soort: 'tekst' }) : ''}</p>
        ${wachten('afspraak', 'De assistent schrijft.')}${fout()}
        ${veld('Notitie voor jezelf', `${p}.notitie`, { type: 'tekst', hint: env.ai ? 'Komt niet in het document. De assistent leest de notitie wel mee.' : 'Komt niet in het document.' })}
        <div class="veld"><span class="als-label">Hoe staat het ervoor?</span>${keuze('Status', `${p}.status`, STATUS)}</div></div>` : ''}</article>`; }).join('')}</div></section>` : ''; };
    const leeg = relevante(d).filter((o) => !d.afspraken[o.id]?.tekst?.trim()).length;
    return (scherm.gevuld ? `<p class="melding" role="status">${scherm.gevuld.length} ${scherm.gevuld.length === 1 ? 'onderwerp is' : 'onderwerpen zijn'} gevuld. Zet ze op akkoord als partijen het eens zijn. ${knop('Ongedaan maken', 'vulterug', { soort: 'tekst' })}</p>` : leeg ? `<div class="klaarzet"><p>${leeg} ${leeg === 1 ? 'onderwerp heeft' : 'onderwerpen hebben'} nog geen tekst.</p>${knop('Vul met standaardteksten', 'vulalles')}</div>` : '') + deel('plan', 'Over de kinderen') + deel('convenant', 'Over geld en wonen');
  },

  documenten() {
    const doc = d.documenten.find((x) => x.id === scherm.doc);
    if (doc) return documentScherm(doc);
    const mist = ['overeenkomst', ...(minderjarig(d).length ? ['plan'] : []), 'convenant', 'overzicht'].filter((s) => !d.documenten.some((x) => x.soort === s)).length, sj = praktijk.sjablonen.filter((s) => s.tekst.trim());
    const kan = Object.keys(SOORTEN_DOC).filter((s) => s !== 'plan' || minderjarig(d).length), st = scherm.stuk;
    const res = [...new Set(d.bevindingen.map((b) => b.stuk).filter(Boolean))];
    const rijen = (l) => `<ul class="docs">${l.map((x) => { const g = x.tekst.split(GAT).length - 1; return `<li><button type="button" data-doe="opendoc" data-id="${x.id}"><span>${esc(x.titel)}</span><small>${x.verstuurd ? `Verstuurd op ${datumNL(x.verstuurd)}` : datumNL(x.gewijzigd)}${x.verstuurd ? '' : g ? `, nog ${g} in te vullen` : ', compleet ingevuld'}${x.vast ? ', definitief' : ''}</small></button></li>`; }).join('')}</ul>`, gemaakt = d.documenten.filter((x) => !isBericht(x)), post = d.documenten.filter(isBericht);
    return `${gemaakt.length ? `<section><h2>Gemaakt</h2>${rijen(gemaakt)}</section>` : ''}
    <section><h2>Nieuw document</h2><p class="stil">Het dossier vult alles in wat al bekend is. Wijzigt het dossier, dan wijzigt het document mee.</p>${mist > 1 ? `<div class="klaarzet"><p>Overeenkomst${minderjarig(d).length ? ', ouderschapsplan' : ''}, convenant en financieel overzicht in één keer.</p>${knop('Zet alles klaar', 'klaarzetten', { soort: 'hoofd' })}</div>` : ''}<div class="kiesdoc">${kan.map((s) => knop(docnaam(d, s), 'maakdoc', { data: { soort: s } })).join('')}${sj.map((s) => knop(s.naam || 'Eigen document', 'maakdoc', { data: { soort: `eigen-${s.id}` } })).join('')}</div>${sj.length ? '' : '<p class="stil eigen">Gebruik je vaste brieven of eigen modellen? Zet ze in <a href="#praktijk">Mijn praktijk</a>, dan staan ze hier in elk dossier.</p>'}
    ${env.ai ? `<form id="vrijdoc"><div class="veld"><label for="vrij">Iets anders nodig? Omschrijf het.</label><textarea id="vrij" rows="2" required placeholder="Bijvoorbeeld: een e-mail aan beiden met wat we vandaag hebben besproken"></textarea></div><button class="knop hoofd"${scherm.bezig ? ' disabled' : ''}>Laat de assistent schrijven</button></form>${wachten('vrij', 'De assistent schrijft het document.')}` : ''}${scherm.bezig?.sleutel !== 'stuk' && !scherm.stukFout ? fout() : ''}</section>
    <section><h2>Berichten</h2><p class="stil">Vaste berichten aan beide partners. Je taken zetten ze vanzelf klaar. Je verstuurt ze zelf.</p>${post.length ? rijen(post) : ''}<details class="meer"><summary>Zelf een bericht klaarzetten</summary><div class="kiesdoc">${Object.entries(BERICHTEN).filter(([k]) => !['verzet', 'afzegging'].includes(k) && (k !== 'uitnodiging' || komende(d).length) && (!STUKKENMAIL[k] || STUKKENMAIL[k](d).length)).map(([k, b]) => knop(b.naam, 'maakdoc', { data: { soort: k } })).join('')}</div></details></section>
    ${env.ai ? `<section><h2>Stuk van een ander controleren</h2><p class="stil">Bijvoorbeeld een convenant van de andere adviseur. De assistent legt het naast dit dossier. Het stuk zelf wordt niet bewaard.</p>
      <div class="veld"><label for="bestand">Kies een pdf, Word- of tekstbestand</label><input type="file" id="bestand" accept=".pdf,.docx,.txt,.md"></div>
      <div class="veld"><label for="stuktekst">Of plak de tekst</label><textarea id="stuktekst" rows="5">${esc(st.tekst)}</textarea></div>
      ${knop('Controleer dit stuk', 'aistuk', { soort: 'hoofd', uit: !!scherm.bezig })}${wachten('stuk', 'De assistent leest het stuk. Dit duurt meestal een halve minuut tot twee minuten.')}${scherm.stukFout ? fout() : ''}
      ${res.map((n) => `<h3>${esc(n)}</h3><ul class="punten">${d.bevindingen.filter((b) => b.stuk === n).map((b) => bevinding(b, true)).join('')}</ul>`).join('')}${scherm.klaar ? `<p class="melding" role="status">${esc(scherm.klaar)}</p>` : ''}</section>` : ''}`;
  },
};

const markeer = (t) => esc(t).replace(/€ (?=\d)/g, '€\u00a0').replace(/\[NOG INVULLEN[^\]]*\]/g, (m) => `<mark>${m}</mark>`);
// data-w onthoudt een witregel ervoor, zodat die na het typen niet uit de mail verdwijnt.
const papier = (t, vast) => t.split('\n').map((r, i, l) => [r, i > 0 && !l[i - 1].trim()]).filter(([r]) => r.trim()).map(([r, wit]) => { const [k, x] = r.startsWith('## ') ? ['h2', r.slice(3)] : r.startsWith('# ') ? ['h1', r.slice(2)] : r.startsWith('- ') ? ['li', r.slice(2)] : ['p', r]; return `<div class="r-${k}" data-k="${k}"${wit ? ' data-w' : ''} ${vast ? '' : `contenteditable="true" role="textbox" aria-multiline="true" aria-label="${{ h1: 'Titel', h2: 'Kop', li: 'Opsomming', p: 'Alinea' }[k]}"`}>${markeer(x)}</div>`; }).join('');
const vanPapier = () => [...document.querySelectorAll('#papier > [data-k]')].map((el) => { const voor = { h1: '# ', h2: '## ', li: '- ', p: '' }[el.dataset.k]; const r = el.innerText.split('\n').map((x) => x.replace(/\u00a0/g, ' ').trimEnd()).filter((x) => x.trim()); return r.length ? (el.dataset.k === 'h2' || 'w' in el.dataset ? '\n' : '') + voor + r.join(el.dataset.k === 'li' ? '\n- ' : '\n') : null; }).filter((x) => x !== null).join('\n');

function berichtBalk(doc) {
  const url = maillink(d, doc), aan = adressen(d), mist = zonderMail(d);
  return `<div class="docbalk">${doc.verstuurd ? '' : `<a class="knop hoofd" id="mailknop" href="${esc(url)}" target="_blank" rel="noopener"${url ? '' : ' hidden'}>Open in je mail</a>`}${knop('Kopieer tekst', 'kopieer')}${isVastBericht(doc.soort) || !env.download ? '' : knop('Opslaan als Word', 'word')}${zekerknop('Verwijderen', 'docweg', { id: doc.id })}</div>
  <dl class="mailkop"><div><dt>Aan</dt><dd>${aan.map(esc).join(', ')}${mist.length ? `${aan.length ? ' ' : ''}<span class="mis">E-mail van ${esc(mist.join(' en '))} ontbreekt of klopt niet.</span> <a href="#${d.id}-gegevens">Aanvullen</a>` : ''}</dd></div><div><dt>Onderwerp</dt><dd id="onderwerpregel">${esc(alsMail(doc.tekst).onderwerp)}</dd></div>${bijlagenHtml(doc)}</dl>`;
}
function bijlagenHtml(doc) {
  const l = (doc.bijlagen || []).map((id) => d.documenten.find((x) => x.id === id)).filter(Boolean); if (!l.length) return '';
  return `<div><dt>${l.length > 1 ? 'Bijlagen' : 'Bijlage'}</dt><dd><ul class="bijlagen">${l.map((x) => { const g = x.tekst.split(GAT).length - 1; return `<li><button type="button" class="knop klein" data-doe="opendoc" data-id="${x.id}">${esc(x.titel)}</button>${env.download ? `<button type="button" class="knop tekst" data-doe="word" data-id="${x.id}" aria-label="${esc(x.titel)} opslaan als Word">Opslaan als Word</button>` : ''}${g ? `<small class="mis">Nog ${g} in te vullen</small>` : ''}${['opdrachtmail', 'tekenmail'].includes(doc.soort) && !x.vast && !doc.verstuurd ? `<small class="mis">Nog een concept</small>${g ? '' : knop('Definitief maken', 'docvast', { soort: 'tekst', data: { id: x.id } })}` : ''}</li>`; }).join('')}</ul></dd></div>`;
}
function verstuurVak(doc) {
  if (doc.verstuurd) return `<p class="melding" role="status">Verstuurd op ${datumNL(doc.verstuurd)}.${scherm.zend?.id === doc.id ? ` ${esc(scherm.zend.gevolg)} ${knop('Ongedaan maken', 'zendterug', { soort: 'tekst' })}` : ''}</p>`;
  const na = BERICHTEN[doc.soort]?.daarna;
  return `<div class="klaarzet"><p>${['stukkenbrief', 'herinnering'].includes(doc.soort) ? 'Na versturen staan deze stukken op Gevraagd en krijg je vanzelf een herinnering.' : na ? `Na versturen komt deze taak klaar te staan: ${na[0].toLowerCase()}.` : 'Na versturen is de taak klaar.'}</p>${knop('Ik heb dit verstuurd', 'verstuurd')}</div>`;
}
function documentScherm(doc) {
  const post = isBericht(doc), dicht = doc.vast || !!doc.verstuurd, van = post ? null : d.documenten.find((x) => x.id === scherm.vanbericht && x.bijlagen?.includes(doc.id));
  const oud = isVerouderd(d, doc), g = doc.tekst.split(GAT).length - 1;
  return `<section class="doc"><p>${van ? knop(`‹ Terug naar ${van.titel.toLowerCase()}`, 'opendoc', { soort: 'tekst', data: { id: van.id } }) : knop('‹ Alle documenten', 'sluitdoc', { soort: 'tekst' })}</p>
  ${post ? berichtBalk(doc) : `<div class="docbalk">${env.download ? knop('Opslaan als Word', 'word', { soort: 'hoofd' }) : ''}${knop('Kopieer tekst', 'kopieer')}${env.ai ? knop('Controleer', 'aidoc', { uit: !!scherm.bezig }) : ''}${doc.vast ? knop('Weer openzetten', 'docopen') : knop('Definitief maken', 'docvast')}${zekerknop('Verwijderen', 'docweg', { id: doc.id })}</div>`}
  ${post ? verstuurVak(doc) : ''}
  ${oud ? `<p class="melding">Het dossier is gewijzigd nadat dit document ${doc.vast ? 'definitief is gemaakt. Zet het weer open om het bij te werken.' : 'is gemaakt.'}${doc.vast ? '' : ` ${knop('Opnieuw opbouwen', 'herbouw', { soort: 'klein' })} Eigen aanpassingen in de tekst vervallen dan.`}</p>` : ''}
  ${scherm.terug?.id === doc.id ? `<p class="melding">De tekst is vervangen. ${knop('Vorige versie terugzetten', 'terugdoc', { soort: 'klein' })}</p>` : ''}
  ${env.ai && !dicht ? `<form class="rij" id="pasaan"><div class="veld"><label for="wens">Laat de assistent iets aanpassen</label><input id="wens" required autocomplete="off" placeholder="Bijvoorbeeld: maak artikel 2 eenvoudiger"></div><button class="knop"${scherm.bezig ? ' disabled' : ''}>Pas aan</button></form>${wachten('pasaan', 'De assistent past het document aan.')}` : ''}${wachten('check', 'De assistent controleert het document.')}${fout()}${scherm.klaar ? `<p class="melding" role="status">${esc(scherm.klaar)}</p>` : ''}
  ${d.bevindingen.some((b) => b.stuk === doc.titel) ? `<ul class="punten">${d.bevindingen.filter((b) => b.stuk === doc.titel).map((b) => bevinding(b, true)).join('')}</ul>` : ''}
  <p class="stil" id="gaten">${doc.verstuurd ? 'Dit bericht is verstuurd. De tekst verandert niet meer.' : doc.vast ? 'Dit document is definitief. De tekst verandert niet meer.' : `Klik in de tekst om te wijzigen.${onaangeroerd(doc) ? ' Tot die tijd volgt deze tekst het dossier.' : ''}`} ${g ? `Nog ${g} ${g === 1 ? 'plek' : 'plekken'} in te vullen.` : 'Alles is ingevuld.'}</p>${post && !dicht && !praktijk.begeleider ? '<p class="melding">Vul je naam één keer in bij <a href="#praktijk">Mijn praktijk</a>. Dan staat hij onder elk bericht.</p>' : ''}
  <div id="papier">${papier(doc.tekst, dicht)}</div>
  ${dicht || post ? '' : '<p class="stil">Dit is een concept. Lees het na voordat partijen tekenen.</p>'}</section>`;
}

// ---------- dossier aanvullen uit een stuk ----------
const overnemen = () => { const n = scherm.voorstellen.lijst.filter((v) => v.aan).length; return n ? `Neem ${n} ${n === 1 ? 'gegeven' : 'gegevens'} over` : 'Vink aan wat klopt'; };
function aanvulSectie() {
  const v = scherm.voorstellen;
  if (v) return `<section class="aanvul"><h2>Klopt dit?</h2><p class="stil">Gevonden in ${esc(v.naam)}. Alleen wat aangevinkt is, komt in het dossier.</p><ul class="voorstellen">${v.lijst.map((x) => `<li><label><input type="checkbox" data-voorstel="${x.id}"${x.aan ? ' checked' : ''}><span><small>${esc(x.label)}</small><b>${esc(x.toon)}</b>${x.oud ? `<small class="mis">Vervangt: ${esc(x.oud)}</small>` : ''}${x.citaat ? `<small>“${esc(x.citaat)}”</small>` : ''}${x.citaatKlopt ? '' : '<small class="mis">Niet letterlijk teruggevonden in het stuk. Controleer dit zelf.</small>'}</span></label></li>`).join('')}</ul><p class="acties"><button type="button" class="knop hoofd" id="neemover" data-doe="neemover">${overnemen()}</button>${knop('Niets overnemen', 'gooiweg', { soort: 'tekst' })}</p></section>`;
  return `<section class="aanvul"><h2>Laat het dossier zichzelf invullen</h2>${scherm.aangevuld ? `<p class="melding" role="status">${scherm.aangevuld} ${scherm.aangevuld === 1 ? 'gegeven is' : 'gegevens zijn'} overgenomen.</p>` : ''}<p class="stil">Plak een intake, mail of gespreksnotitie, of kies een bestand. Je ziet eerst wat er is gevonden en kiest zelf wat klopt.</p>
  <form id="aanvul"><div class="veld"><label class="sr" for="invtekst">Tekst om te verwerken</label><textarea id="invtekst" rows="4" placeholder="Plak hier je tekst">${esc(scherm.inv.tekst)}</textarea></div><div class="acties"><label class="knop bestandknop">Kies een bestand<input type="file" id="invbestand" class="sr" accept=".pdf,.docx,.txt,.md"></label><button class="knop hoofd"${scherm.bezig ? ' disabled' : ''}>Haal de gegevens eruit</button></div></form>
  ${wachten('aanvul', 'De assistent leest de tekst. Dit duurt meestal een halve minuut.')}${scherm.invFout ? fout() : ''}<p class="stil klein">Namen die al in het dossier staan worden vervangen voordat de tekst wordt verstuurd. Nieuwe namen en adressen niet.</p></section>`;
}

// ---------- mijn praktijk ----------
const velden = (doel) => `<details class="invulvelden"><summary>Gegevens uit het dossier invoegen</summary><p class="stil">Klik op een gegeven. Elk dossier vult het zelf in.</p><div class="toevoegen">${Object.entries(INVULVELDEN).map(([k, [n]]) => knop(n, 'invulveld', { soort: 'klein', data: { veld: k, voor: doel } })).join('')}</div></details>`;
const voorproefTekst = () => { const v = scherm.vb ??= voorbeeld(), o = ONDERWERPEN.find((x) => x.id === scherm.ptekst); return scherm.pbericht ? maakDocument(v, scherm.pbericht, { gesprek: v.gesprekken[0] }) : o ? standaardtekst(v, o) : scherm.sjab !== null && praktijk.sjablonen[scherm.sjab] ? vul(v, praktijk.sjablonen[scherm.sjab].tekst) : ''; };
const voorproefHtml = () => markeer(voorproefTekst().replace(/^#+ /gm, '')) || '<span class="stil">Nog geen tekst.</span>';
function praktijkVoorproef() { for (const el of document.querySelectorAll('.voorproef')) el.innerHTML = voorproefHtml(); }
const voorproef = () => `<details><summary>Zo staat het in een dossier</summary><div class="voorproef">${voorproefHtml()}</div></details>`;
function maaktOpties(nu) {
  const o = (k, t) => `<option value="${esc(k)}"${k === nu ? ' selected' : ''}>${esc(t)}</option>`, eigen = praktijk.sjablonen.filter((s) => s.tekst.trim());
  return `${o('', 'Alleen een taak')}${o('gesprek', 'Gesprek plannen')}<optgroup label="Bericht">${Object.entries(BERICHTEN).filter(([k]) => !['uitnodiging', 'verzet', 'afzegging', 'herinnering'].includes(k)).map(([k, b]) => o(k, b.naam)).join('')}</optgroup><optgroup label="Document">${Object.entries(SOORTEN_DOC).map(([k, n]) => o(k, n)).join('')}</optgroup>${eigen.length ? `<optgroup label="Eigen document">${eigen.map((s) => o(`eigen-${s.id}`, s.naam || 'Eigen document')).join('')}</optgroup>` : ''}`;
}
function praktijkScherm() {
  const P = praktijk;
  return `<div class="smal praktijk"><header class="kop"><h1>Mijn praktijk</h1></header><p class="stil">Eén keer instellen. Elk dossier en elk document gebruikt het.</p>${fout()}
  <section><h2>Gegevens en huisstijl</h2><div class="velden">${veld('Naam van je praktijk', 'praktijk.naam')}${veld('Jouw naam', 'praktijk.begeleider')}${veld('Adres', 'praktijk.adres', { plek: 'Straat 1, 1234 AB Plaats' })}${veld('Uurtarief', 'praktijk.uurtarief', { type: 'geld' })}${veld('Btw', 'praktijk.btw', { opties: { exclusief: 'Exclusief btw', inclusief: 'Inclusief btw' } })}${veld('Tekst onderaan elke pagina', 'praktijk.voettekst', { plek: 'Bijvoorbeeld: telefoon en website' })}</div>
    <div class="logo"><div>${P.logo ? `<img src="${esc(P.logo)}" alt="Je logo">` : '<span class="stil">Nog geen logo</span>'}</div><label class="knop klein bestandknop">${P.logo ? 'Ander logo' : 'Logo kiezen'}<input type="file" id="logo" class="sr" accept="image/png,image/jpeg,image/webp"></label>${P.logo ? knop('Verwijderen', 'logoweg', { soort: 'tekst' }) : ''}</div></section>
  <section><h2>Vaste taken</h2><p class="stil">Bereikt een dossier een fase, dan staan deze taken vanzelf klaar met een datum. Kies per taak wat het platform alvast voor je maakt.</p>${FASEN.map((n, f) => `<h3>${n}</h3><ul class="stappen">${P.werkwijze.map((s, i) => (Number(s.fase) !== f ? '' : `<li><input id="${vid(`praktijk.werkwijze.${i}.tekst`)}" data-pad="praktijk.werkwijze.${i}.tekst" value="${esc(s.tekst)}" aria-label="Taak bij ${n}" autocomplete="off"><label class="dagen">na <input type="number" min="0" max="3650" inputmode="numeric" data-pad="praktijk.werkwijze.${i}.dagen" value="${esc(s.dagen)}" aria-label="Aantal dagen"> dagen</label><select class="maakt" data-pad="praktijk.werkwijze.${i}.maakt" id="${vid(`praktijk.werkwijze.${i}.maakt`)}" aria-label="Wat staat er dan klaar">${maaktOpties(s.maakt)}</select><select data-pad="praktijk.werkwijze.${i}.als" id="${vid(`praktijk.werkwijze.${i}.als`)}" aria-label="Wanneer geldt deze taak">${Object.entries({ '': 'Altijd', kinderen: 'Met kinderen', gehuwd: 'Bij huwelijk of partnerschap' }).map(([k, t]) => `<option value="${k}"${s.als === k ? ' selected' : ''}>${t}</option>`).join('')}</select><button type="button" class="kruis" data-doe="stapweg" data-id="${s.id}" aria-label="Taak verwijderen: ${esc(s.tekst)}">×</button></li>`)).join('')}</ul>${knop('Taak toevoegen', 'stapbij', { soort: 'tekst', data: { fase: f } })}`).join('')}<p>${knop('Standaardtaken terugzetten', 'werkterug', { soort: 'tekst' })}</p></section>
  <section><h2>Stukken</h2><div class="velden">${veld('Stukken die je altijd vraagt', 'praktijk.extraStukken', { type: 'tekst', hint: 'Eén per regel. Ze komen bij de lijst die het dossier zelf bepaalt.', klas: 'breed' })}${veld('Dagen om stukken aan te leveren', 'praktijk.stukkendagen', { type: 'number', hint: 'Daarna krijg je een taak om te herinneren.' })}</div></section>
  <section><h2>Standaardteksten</h2><p class="stil">Jouw formulering voor ouderschapsplan en convenant. ${eigenTeksten() ? '' : 'Nu gebruik je overal de modeltekst van het platform.'}</p><div class="onderwerpen">${ONDERWERPEN.map((o) => { const open = scherm.ptekst === o.id, eigen = !!P.teksten[o.id]?.trim() && P.teksten[o.id].trim() !== beginTekst(o), pad = `praktijk.teksten.${o.id}`; return `<article class="${open ? 'uit' : ''}"><h3><button type="button" id="pt-${o.id}" data-doe="ptekst" data-id="${o.id}" aria-expanded="${open}"><span>${esc(o.naam)}</span><em class="chip${eigen ? ' besproken' : ''}">${eigen ? 'Eigen tekst' : 'Modeltekst'}</em></button></h3>${open ? `<div class="binnen">${OPGEBOUWD.includes(o.id) ? '<p class="stil">{modeltekst} is de tekst die het platform uit de bedragen van het dossier opbouwt. Zet jouw vaste zinnen ervoor of erachter.</p>' : ''}<div class="veld"><label for="${vid(pad)}">Tekst</label><textarea id="${vid(pad)}" data-pad="${pad}" rows="7">${esc(P.teksten[o.id] ?? beginTekst(o))}</textarea></div>${velden(vid(pad))}${voorproef()}${eigen ? knop('Terug naar de modeltekst', 'pmodel', { soort: 'tekst', data: { id: o.id } }) : ''}</div>` : ''}</article>`; }).join('')}</div></section>
  <section><h2>Berichten</h2><p class="stil">De mails die bij je taken klaarstaan. Pas ze één keer aan je eigen toon aan.</p><div class="onderwerpen">${Object.entries(BERICHTEN).map(([k, b]) => { const open = scherm.pbericht === k, eigen = berichttekst(k) !== b.tekst, pad = `praktijk.berichten.${k}`; return `<article class="${open ? 'uit' : ''}"><h3><button type="button" id="pb-${k}" data-doe="pbericht" data-id="${k}" aria-expanded="${open}"><span>${esc(b.naam)}</span><em class="chip${eigen ? ' besproken' : ''}">${eigen ? 'Eigen tekst' : 'Standaard'}</em></button></h3>${open ? `<div class="binnen"><div class="veld hoog"><label for="${vid(pad)}">Tekst</label><textarea id="${vid(pad)}" data-pad="${pad}" rows="10" aria-describedby="${vid(pad)}-h">${esc(P.berichten[k] ?? b.tekst)}</textarea><small id="${vid(pad)}-h">De regel met # is het onderwerp van de mail.</small></div>${velden(vid(pad))}${voorproef()}${eigen ? knop('Terug naar de standaard', 'pberichtterug', { soort: 'tekst', data: { id: k } }) : ''}</div>` : ''}</article>`; }).join('')}</div></section>
  <section><h2>Eigen documenten</h2><p class="stil">Vaste brieven, mails en modellen. Ze staan in elk dossier klaar en vullen zichzelf in.</p><div class="onderwerpen">${P.sjablonen.map((s, i) => { const open = scherm.sjab === i, pad = `praktijk.sjablonen.${i}.tekst`; return `<article><h3><button type="button" data-doe="sjab" data-i="${i}" id="sj-${s.id}" aria-expanded="${open}"><span>${esc(s.naam || 'Nieuw document')}</span></button></h3>${open ? `<div class="binnen">${veld('Naam', `praktijk.sjablonen.${i}.naam`, { plek: 'Bijvoorbeeld: Bevestiging eerste gesprek' })}${veld('Tekst', pad, { type: 'tekst', klas: 'hoog', hint: 'Begin een kop met ## en een opsomming met een streepje.' })}<label class="knop klein bestandknop">Tekst uit een Word-bestand halen<input type="file" id="sjabbestand" class="sr" accept=".docx,.txt,.md,.pdf"></label>${velden(vid(pad))}${voorproef()}${zekerknop('Verwijderen', 'sjabweg', { id: s.id })}</div>` : ''}</article>`; }).join('')}</div>${knop('Document toevoegen', 'sjabbij')}</section></div>`;
}

// ---------- assistent ----------
const VOORBEELDVRAGEN = ['Wat moet ik in het volgende gesprek bespreken?', 'Wat zijn de grootste risico’s in dit dossier?', 'Leg de verdeling uit in gewone taal voor de cliënten.'];
function antwoord(t) {
  const regels = esc(t).split('\n'); let uit = '', lijst = false;
  for (const r of regels) { const m = r.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)/); if (m) { uit += (lijst ? '' : '<ul>') + `<li>${m[1]}</li>`; lijst = true; } else { if (lijst) uit += '</ul>'; lijst = false; const k = r.replace(/^#+\s*/, ''); if (k.trim()) uit += k !== r ? `<p><b>${k}</b></p>` : `<p>${r}</p>`; } }
  if (lijst) uit += '</ul>';
  return uit.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[\[(\w+)\]\]/g, (_, k) => (Object.hasOwn(BRONNEN, k) ? `<a class="bron" href="${BRONNEN[k].url}" target="_blank" rel="noopener">${esc(BRONNEN[k].naam.split(': ')[0])}</a>` : ''));
}
const praatHtml = () => `<div class="praatkop"><h2>Vraag het de assistent</h2><button type="button" class="kruis" data-doe="praat" aria-label="Sluiten">×</button></div>
  <div class="gesprek" id="gesprek">${d.vragen.length ? d.vragen.map((v) => `<div class="${v.role}">${v.role === 'user' ? `<p>${esc(v.content)}</p>` : antwoord(v.content)}</div>`).join('') : `<p class="stil">De assistent kent dit dossier. Namen en adressen die in Gegevens staan, worden vervangen voordat er iets wordt verstuurd. Controleer antwoorden voordat je ze gebruikt.</p>${VOORBEELDVRAGEN.map((v) => knop(v, 'voorbeeldvraag', { data: { v } })).join('')}`}
  <div class="assistant" id="stroom" hidden></div>${scherm.praatFout ? `<p class="melding mis" role="alert">${esc(scherm.praatFout)}</p>` : ''}</div>
  <form id="vraag"><label class="sr" for="vraagtekst">Je vraag</label><textarea id="vraagtekst" rows="2" required placeholder="Stel je vraag"></textarea><div>${scherm.praatBezig ? knop('Stop', 'stoppraat') : '<button class="knop hoofd">Vraag</button>'}${d.vragen.length && !scherm.praatBezig ? knop('Gesprek wissen', 'wispraat', { soort: 'tekst' }) : ''}</div></form>`;
function toonPraat() { const p = $('#praat'); if (!p) return; const concept = $('#vraagtekst')?.value || ''; p.hidden = !scherm.praat; p.innerHTML = scherm.praat ? praatHtml() : ''; if (scherm.praat) { $('#vraagtekst').value = concept; const g = $('#gesprek'); g.scrollTop = g.scrollHeight; } }

let stopPraat;
async function stelVraag(tekst) {
  const dos = d, a = afschermer(dos), ctl = stopPraat = new AbortController();
  dos.vragen.push({ role: 'user', content: tekst }); scherm.praatFout = null; scherm.praatBezig = true; $('#vraagtekst').value = ''; toonPraat();
  const toon = (t) => { const s = $('#stroom'); if (!s || d !== dos) return; s.hidden = false; s.innerHTML = t ? antwoord(a.terug(t)) : '<p class="denkt"><span class="stip"></span>Even nadenken…</p>'; const g = $('#gesprek'); g.scrollTop = g.scrollHeight; };
  toon('');
  try {
    const berichten = [{ role: 'user', content: a.weg(opdracht.vraag(dos)) }, ...dos.vragen.slice(-13).map((v) => ({ role: v.role, content: a.weg(v.content) }))];
    const t = await env.vraag(berichten, { signal: ctl.signal, opTekst: toon });
    dos.vragen.push({ role: 'assistant', content: a.terug(t) }); wijzig(dos);
  } catch (e) { dos.vragen.pop(); if (d === dos) { scherm.praatFout = ctl.signal.aborted ? null : e.message; } scherm.praatBezig = false; toonPraat(); if ($('#vraagtekst')) $('#vraagtekst').value = tekst; return; }
  scherm.praatBezig = false; toonPraat(); $('#vraagtekst')?.focus();
}

/** Voert een AI-opdracht uit met wachtmelding, stopknop en foutmelding. */
async function metAi(sleutel, werk) {
  if (scherm.bezig) return;
  const ctl = new AbortController(), dos = d; scherm.bezig = { sleutel, ctl }; scherm.fout = scherm.klaar = null; scherm.stukFout = false; teken();
  try { await werk(afschermer(dos), dos, ctl.signal); } catch (e) { if (!ctl.signal.aborted && d === dos) { scherm.fout = e instanceof Fout || e instanceof Error ? e.message : 'Er ging iets mis.'; scherm.stukFout = sleutel === 'stuk'; } }
  scherm.bezig = null; if (d === dos) teken();
}
const aiCheck = (sleutel, stuk, titel) => metAi(sleutel, async (a, dos, signal) => {
  if (stuk && stuk.length > 150000) throw new Fout('Dit stuk is te lang om in één keer te controleren. Knip het in delen.');
  const ruw = await env.json([{ role: 'user', content: a.weg(opdracht.check(dos, stuk, titel)) }], { signal });
  const l = toetsBevindingen(JSON.parse(a.terug(JSON.stringify(ruw)).replace(/[\u0000-\u001f]/g, ' ')), (stuk || '') + samenvatting(dos));
  dos.bevindingen = [...dos.bevindingen.filter((b) => (b.stuk || '') !== (titel || '')), ...l.map((b) => ({ ...b, id: nieuwId(), stuk: titel || '' }))]; wijzig(dos);
  scherm.klaar = l.length ? `De assistent heeft ${l.length} ${l.length === 1 ? 'punt' : 'punten'} gevonden.` : 'De assistent heeft geen extra punten gevonden.';
});

// ---------- dossier aanvullen ----------
/** Leest een bestand in een tekstveld. soort bepaalt waar een fout verschijnt. */
async function leesIn(f, veldId, klaar, soort) {
  const dos = d; scherm.fout = null; scherm.stukFout = scherm.invFout = false; $(veldId).value = 'Bestand lezen…';
  try { const t = await leesBestand(f, env.pdf); if (d !== dos) return; klaar({ naam: f.name, tekst: t }); if ($(veldId)) $(veldId).value = t; } catch (x) {
    klaar({ naam: '', tekst: '' }); scherm.fout = /^[A-Z]/.test(x.message) && !/fetch|import|module|Invalid/i.test(x.message) ? x.message : 'Dit bestand kan niet worden gelezen. Plak de tekst in het veld.';
    scherm.stukFout = soort === 'stuk'; scherm.invFout = soort === 'inv'; teken();
  }
}
async function vulAan() {
  const { naam, tekst } = scherm.inv;
  await metAi('aanvul', async (a, dos, signal) => {
    if (tekst.trim().length < 20) throw new Fout('Kies eerst een bestand of plak de tekst.');
    if (tekst.length > 150000) throw new Fout('Dit stuk is te lang om in één keer te verwerken. Knip het in delen.');
    const ruw = await env.json([{ role: 'user', content: a.weg(opdrachtAanvullen(dos, tekst)) }], { signal });
    const lijst = toetsVoorstellen(JSON.parse(a.terug(JSON.stringify(ruw)).replace(/[\u0000-\u001f]/g, ' ')), dos, tekst);
    if (!lijst.length) throw new Fout('De assistent vond niets nieuws voor dit dossier.');
    if (d === dos) scherm.voorstellen = { naam: naam || `Notitie van ${datumNL(vandaag())}`, lijst };
  });
  if (scherm.fout) { scherm.invFout = true; teken(); }
}
async function leesLogo(f) {
  try {
    const b = await createImageBitmap(f), k = Math.min(1, 600 / b.width, 180 / b.height), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    praktijk.logo = c.toDataURL('image/png'); scherm.fout = null; wijzig(praktijk);
  } catch { scherm.fout = 'Dit bestand is geen afbeelding die we kunnen lezen. Gebruik een png of jpg.'; }
  teken();
}
async function logoVoorWord() {
  if (!praktijk.logo.startsWith('data:image/png;base64,')) return null;
  const bytes = Uint8Array.from(atob(praktijk.logo.split(',')[1]), (x) => x.charCodeAt(0)), v = new DataView(bytes.buffer);
  return { bytes, breed: v.getUint32(16), hoog: v.getUint32(20) };
}
// Een tekst die gelijk is aan het model hoeft niet als eigen tekst te worden bewaard.
function ruimTeksten() { for (const o of ONDERWERPEN) if (o.id !== scherm.ptekst && praktijk.teksten[o.id] !== undefined && [beginTekst(o), ''].includes(praktijk.teksten[o.id].trim())) delete praktijk.teksten[o.id]; for (const [k, b] of Object.entries(BERICHTEN)) if (k !== scherm.pbericht && praktijk.berichten[k] !== undefined && [b.tekst, ''].includes(praktijk.berichten[k].trim())) delete praktijk.berichten[k]; }

// ---------- tekenen ----------
function kader(inhoud) {
  const label = env.ai ? 'Proefversie. Werk alleen met verzonnen gegevens.' : 'Proefversie zonder assistent. Werk alleen met verzonnen gegevens.';
  return `<header class="top"><a class="merk" href="#dossiers">Scheidingsplatform</a><span id="status" role="status"></span><a class="instel" href="#praktijk"${scherm.praktijk ? ' aria-current="page"' : ''}>Mijn praktijk</a></header><p class="proef">${label}</p>${inhoud}`;
}
/** Velden die nog niet zijn opgeslagen blijven staan als het scherm opnieuw wordt getekend. */
const LOS = ['t-tekst', 't-datum', 'g-datum', 'g-tijd', 'g-plaats', 'n-a', 'n-b'];
const losSleutel = (id) => `${d?.id || ''}|${tab}|${id.startsWith('g-') ? scherm.plan : ''}`;
let getekend = {};
function teken() {
  const app = $('#app'), actief = document.activeElement?.id, y = scrollY;
  const los = LOS.map((id) => [id, document.getElementById(id)]).filter(([id, el]) => el && el.value !== el.defaultValue && getekend[id] === losSleutel(id)).map(([id, el]) => [id, el.value]);
  if (d && automatiseer(d)) wijzig();
  if (scherm.praktijk) app.innerHTML = kader(`<main>${praktijkScherm()}</main>`);
  else if (!d) app.innerHTML = kader(`<main>${lijstScherm()}</main>`);
  else {
    app.innerHTML = kader(`<div class="dossier"><nav aria-label="Dossier">${live('nav')}</nav><main><header class="kop"><h1 data-live="naam">${LIVE.naam()}</h1>${env.ai ? knop('Vraag het de assistent', 'praat', { id: 'praatknop' }) : ''}</header>${SCHERM[tab]()}</main></div><aside id="praat" aria-label="Assistent" hidden></aside>`);
    toonPraat();
  }
  document.title = scherm.praktijk ? 'Mijn praktijk | Scheidingsplatform' : d ? `${dossiernaam(d)} | Scheidingsplatform` : 'Scheidingsplatform';
  const nu = $('nav [aria-current]'), balk = nu?.parentElement; if (balk && balk.scrollWidth > balk.clientWidth) balk.scrollLeft = nu.offsetLeft - 60;
  for (const [id, w] of los) { const el = document.getElementById(id); if (el) el.value = w; }
  getekend = Object.fromEntries(LOS.map((id) => [id, losSleutel(id)]));
  if (actief) document.getElementById(actief)?.focus({ preventScroll: true });
  scrollTo(0, y);
}
let ingedrukt = false, liveTimer;
addEventListener('pointerdown', () => { ingedrukt = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { ingedrukt = false; }, 60), true);
function ververs() { clearTimeout(liveTimer); liveTimer = setTimeout(function doe() { if (ingedrukt) return void (liveTimer = setTimeout(doe, 80)); if (!d) return; for (const el of document.querySelectorAll('[data-live]')) { const [naam, i] = el.dataset.live.split(':'), h = LIVE[naam](i), open = !!el.querySelector('details[open]'); if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; if (open && $('details', el)) $('details', el).open = true; } } }, 200); }

function route() {
  scherm.praktijk = location.hash === '#praktijk';
  const m = location.hash.slice(1).match(/^(\w+)-(\w+)$/), x = m && dossiers.find((y) => y.id === m[1]);
  const nieuweTab = x && TABS[m[2]] ? m[2] : 'overzicht';
  if (x !== d || nieuweTab !== tab) { scherm.fout = scherm.klaar = scherm.zeker = scherm.gevuld = null; scherm.invFout = false; scherm.doc = scherm.volgdoc || null; scherm.zend = scherm.vanbericht = null; if (x !== d) scherm.plan = scherm.volgplan ?? null; scherm.volgplan = null; scherm.volgdoc = null; if (x !== d) { scherm.bezig?.ctl.abort(); scherm.bezig = null; stopPraat?.abort(); scherm.praat = false; scherm.praatFout = null; scherm.terug = null; scherm.voorstellen = null; scherm.inv = { naam: '', tekst: '' }; scherm.onderwerp = null; scherm.stuk = { naam: '', tekst: '' }; } }
  d = x || null; tab = nieuweTab; teken(); scrollTo(0, 0);
}
const ga = (h) => { if (location.hash === `#${h}`) teken(); else location.hash = h; };

// ---------- bediening ----------
const huidigDoc = () => d.documenten.find((x) => x.id === scherm.doc);
const vervangAfspraak = (dos, id, tekst) => { const a = dos.afspraken[id] ??= {}; if (a.tekst) scherm.terug = { id, tekst: a.tekst }; a.tekst = tekst; if (!a.status || a.status === 'open') a.status = 'besproken'; wijzig(dos); };
const DOE = {
  ganaar: (b) => { scherm.onderwerp = b.dataset.onderwerp || null; ga(`${d.id}-${b.dataset.naar}`); if (scherm.onderwerp) setTimeout(() => $(`#o-${scherm.onderwerp}`)?.scrollIntoView({ block: 'start' }), 50); },
  kies: (b) => { zet(b.dataset.pad, b.dataset.w); if (b.dataset.pad.startsWith('stukken.')) lees(b.dataset.pad.slice(0, -7)).gevraagdOp = b.dataset.w === 'gevraagd' ? vandaag() : ''; teken(); },
  alles: () => { scherm.alles = true; teken(); },
  stukweg: (b) => { d.eigenStukken = d.eigenStukken.filter((x) => x !== b.dataset.naam); wijzig(); teken(); },
  vulalles: () => { scherm.gevuld = vulAfspraken(d); wijzig(); teken(); },
  vulterug: () => { for (const id of scherm.gevuld) if ((d.afspraken[id]?.status || 'open') === 'open') d.afspraken[id].tekst = ''; scherm.gevuld = null; wijzig(); teken(); },
  klaarzetten: () => { zetKlaar(d); wijzig(); teken(); },
  docvast: (b) => { const x = d.documenten.find((y) => y.id === b.dataset.id) || huidigDoc(); x.vast = true; x.gewijzigd = vandaag(); scherm.terug = null; wijzig(); teken(); },
  docopen: () => { huidigDoc().vast = false; wijzig(); teken(); },
  verstuurd: () => {
    const x = huidigDoc(), voor = JSON.stringify({ taken: d.taken, stukken: d.stukken, automatisch: d.automatisch }), had = new Set(d.taken.map((t) => t.id));
    verstuurd(d, x); automatiseer(d);
    const nieuw = d.taken.filter((t) => !had.has(t.id) && !t.klaar);
    scherm.zend = { id: x.id, voor, bijlagen: x.bijlagen || [], gevolg: nieuw.length ? `Nieuwe taak: ${nieuw.map((t) => `${t.tekst} (${datumNL(t.datum)})`).join(', ')}.` : 'De taak is afgevinkt.' };
    wijzig(); teken(); scrollTo(0, 0);
  },
  zendterug: () => { const x = huidigDoc(); Object.assign(d, JSON.parse(scherm.zend.voor)); delete x.verstuurd; for (const y of d.documenten) if (scherm.zend.bijlagen.includes(y.id)) delete y.gestuurd; scherm.zend = null; wijzig(); teken(); },
  pakop: (b) => {
    const x = d || dossiers.find((y) => y.id === b.dataset.dossier), t = x.taken.find((y) => y.id === b.dataset.id);
    if (maaktVan(t) === 'gesprek') { scherm[d === x ? 'plan' : 'volgplan'] = komende(x).length ? 'nieuw' : null; ga(`${x.id}-overzicht`); setTimeout(() => { const el = $('#g-datum'); el?.scrollIntoView({ block: 'center' }); el?.focus({ preventScroll: true }); }, 60); return; }
    const doc = pakOp(x, t); if (!doc) return;
    wijzig(x); scherm.volgdoc = doc.id; ga(`${x.id}-documenten`);
  },
  planbij: () => { scherm.plan = 'nieuw'; teken(); $('#g-datum').focus(); },
  verzet: (b) => { scherm.plan = b.dataset.id; teken(); $('#g-datum').focus(); },
  planweg: () => { scherm.plan = null; teken(); },
  schrap: (b) => { schrapGesprek(d, b.dataset.id); wijzig(); teken(); },
  async agenda(b) { try { await env.download('Gesprek.ics', new Blob([agendabestand(d, d.gesprekken.find((g) => g.id === b.dataset.id))], { type: 'text/calendar' })); } catch { toonStatus('Het agendabestand kan hier niet worden opgeslagen.', true); } },
  gedaan: () => { scherm.gedaan = !scherm.gedaan; },
  pbericht: (b) => { scherm.pbericht = scherm.pbericht === b.dataset.id ? null : b.dataset.id; scherm.ptekst = scherm.sjab = null; ruimTeksten(); teken(); },
  pberichtterug: (b) => { delete praktijk.berichten[b.dataset.id]; scherm.pbericht = null; wijzig(praktijk); teken(); },
  neemover: () => { const { lijst, naam } = scherm.voorstellen, n = lijst.filter((v) => v.aan).length; neemOver(d, lijst, naam); scherm.voorstellen = null; scherm.inv = { naam: '', tekst: '' }; scherm.aangevuld = n; wijzig(); teken(); scherm.aangevuld = 0; },
  gooiweg: () => { scherm.voorstellen = null; teken(); },
  ptekst: (b) => { scherm.ptekst = scherm.ptekst === b.dataset.id ? null : b.dataset.id; scherm.pbericht = scherm.sjab = null; ruimTeksten(); teken(); },
  pmodel: (b) => { delete praktijk.teksten[b.dataset.id]; scherm.ptekst = null; wijzig(praktijk); teken(); },
  invulveld: (b) => { const el = document.getElementById(b.dataset.voor), p = scherm.plek?.id === el.id ? scherm.plek : { van: el.value.length, tot: el.value.length }; el.focus(); el.setRangeText(`{${b.dataset.veld}}`, p.van, p.tot, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); scherm.plek = { id: el.id, van: el.selectionStart, tot: el.selectionStart }; },
  sjabbij: () => { praktijk.sjablonen.push({ id: nieuwId(), naam: '', tekst: '' }); scherm.sjab = praktijk.sjablonen.length - 1; scherm.pbericht = scherm.ptekst = null; wijzig(praktijk); teken(); $(`#v-praktijk-sjablonen-${scherm.sjab}-naam`).focus(); },
  sjab: (b) => { scherm.sjab = scherm.sjab === Number(b.dataset.i) ? null : Number(b.dataset.i); scherm.pbericht = scherm.ptekst = null; ruimTeksten(); teken(); },
  sjabweg: (b) => { praktijk.sjablonen = praktijk.sjablonen.filter((s) => s.id !== b.dataset.id); scherm.sjab = null; wijzig(praktijk); teken(); },
  stapbij: (b) => { praktijk.werkwijze.push({ id: nieuwId(), fase: Number(b.dataset.fase), tekst: '', dagen: 7, als: '', maakt: '' }); wijzig(praktijk); teken(); $(`#v-praktijk-werkwijze-${praktijk.werkwijze.length - 1}-tekst`).focus(); },
  stapweg: (b) => { praktijk.werkwijze = praktijk.werkwijze.filter((s) => s.id !== b.dataset.id); wijzig(praktijk); teken(); },
  werkterug: () => { praktijk.werkwijze = nieuwePraktijk().werkwijze; wijzig(praktijk); teken(); },
  logoweg: () => { praktijk.logo = ''; wijzig(praktijk); teken(); },
  vraagzeker: (b) => { scherm.zeker = b.dataset.na + (b.dataset.id || ''); teken(); },
  onderwerp: (b) => { scherm.onderwerp = scherm.onderwerp === b.dataset.id ? null : b.dataset.id; scherm.fout = null; teken(); },
  model: (b) => { vervangAfspraak(d, b.dataset.id, standaardtekst(d, ONDERWERPEN.find((o) => o.id === b.dataset.id))); teken(); },
  terug: () => { d.afspraken[scherm.terug.id].tekst = scherm.terug.tekst; scherm.terug = null; wijzig(); teken(); },
  aiafspraak: (b) => metAi('afspraak', async (a, dos, signal) => { const o = ONDERWERPEN.find((x) => x.id === b.dataset.id); const t = await env.vraag([{ role: 'user', content: a.weg(opdracht.afspraak(dos, o)) }], { signal }); vervangAfspraak(dos, o.id, a.terug(t).replace(/\s*\[\[\w+\]\]/g, '').trim()); }),
  post: (b) => { scherm.post = scherm.post === b.dataset.id ? null : b.dataset.id; teken(); },
  kindbij: () => { d.kinderen.push({ id: nieuwId(), naam: '', geboren: '', betrokken: '' }); wijzig(); teken(); $(`#v-kinderen-${d.kinderen.length - 1}-naam`).focus(); },
  kindweg: (b) => { d.kinderen = d.kinderen.filter((k) => k.id !== b.dataset.id); wijzig(); teken(); },
  postbij: (b) => { scherm.post = nieuwId(); d.vermogen.push({ id: scherm.post, soort: b.dataset.soort, omschrijving: '', waarde: '', schuld: '', eigendom: 'samen', naar: '', bron: '' }); wijzig(); teken(); $(`#v-vermogen-${d.vermogen.length - 1}-omschrijving`).focus(); },
  postweg: (b) => { d.vermogen = d.vermogen.filter((v) => v.id !== b.dataset.id); wijzig(); teken(); },
  taakweg: (b) => { d.taken = d.taken.filter((t) => t.id !== b.dataset.id); wijzig(); teken(); },
  afgehandeld: (b) => { d.bevindingen = d.bevindingen.filter((x) => x.id !== b.dataset.id); scherm.klaar = null; wijzig(); teken(); },
  async dossierweg() {
    const x = d; wachtrij.delete(x.id);
    try { if (x.voorbeeld) await env.bewaar({ ...voorbeeld(), verwijderd: true }); else await env.verwijder(x.id); } catch (e) { return toonStatus(e.message || 'Verwijderen is niet gelukt.', true); }
    dossiers = dossiers.filter((y) => y !== x); location.hash = 'dossiers';
  },
  maakdoc: (b) => { const s = b.dataset.soort, x = (isVastBericht(s) && d.documenten.find((y) => y.soort === s && !y.verstuurd && onaangeroerd(y))) || nieuwDocument(d, s, { gesprek: s === 'uitnodiging' ? komende(d)[0] : ['verslag', 'verslagmail'].includes(s) ? laatsteGesprek(d) : undefined }); werkBijlagenBij(d, x); wijzig(); scherm.fout = scherm.klaar = null; if (tab === 'documenten') { scherm.doc = x.id; teken(); scrollTo(0, 0); } else { scherm.volgdoc = x.id; ga(`${d.id}-documenten`); } },
  opendoc: (b) => { const was = huidigDoc(); if (was && isBericht(was)) scherm.vanbericht = was.id; else if (!was) scherm.vanbericht = null; scherm.doc = b.dataset.id; const nu = huidigDoc(), voor = String(nu.bijlagen); if (String(werkBijlagenBij(d, nu).bijlagen) !== voor) wijzig(); scherm.klaar = scherm.fout = null; teken(); scrollTo(0, 0); },
  sluitdoc: () => { scherm.doc = null; scherm.klaar = scherm.fout = null; teken(); },
  docweg: (b) => { d.documenten = d.documenten.filter((x) => x.id !== b.dataset.id); scherm.doc = null; wijzig(); teken(); },
  herbouw: () => { const x = huidigDoc(); scherm.terug = { id: x.id, tekst: x.tekst, bron: x.bron, eigen: true }; const g = d.gesprekken.find((y) => y.id === x.gesprek); x.tekst = maakDocument(d, x.soort, { gesprek: g }); x.bron = afdruk(d, x.soort, g); x.eigen = false; x.gewijzigd = vandaag(); wijzig(); teken(); },
  terugdoc: () => { const x = huidigDoc(); x.tekst = scherm.terug.tekst; x.bron = scherm.terug.bron; x.eigen = true; scherm.terug = null; wijzig(); teken(); },
  async word(b) { const x = d.documenten.find((y) => y.id === b.dataset.id) || huidigDoc(); try { await env.download(`${x.titel}${x.vast ? '' : ' concept'}.docx`, naarWord(x.tekst, { naam: praktijk.naam, voettekst: praktijk.voettekst, concept: !x.vast, logo: await logoVoorWord() })); } catch (e) { scherm.fout = e.message; teken(); } },
  async kopieer(b) { try { await navigator.clipboard.writeText(isBericht(huidigDoc()) ? alsMail(huidigDoc().tekst).tekst : huidigDoc().tekst.replace(/^#+ /gm, '')); b.textContent = 'Gekopieerd'; } catch { b.textContent = 'Kopiëren lukt hier niet'; } },
  aicheck: () => aiCheck('check'),
  aidoc: () => { const x = huidigDoc(); aiCheck('check', x.tekst, x.titel); },
  aistuk: () => { if (scherm.stuk.tekst.trim().length < 20) { scherm.fout = 'Kies eerst een bestand of plak de tekst.'; scherm.stukFout = true; return teken(); } aiCheck('stuk', scherm.stuk.tekst, scherm.stuk.naam || 'Geplakte tekst'); },
  stop: () => scherm.bezig?.ctl.abort(), stoppraat: () => stopPraat?.abort(),
  praat: () => { scherm.praat = !scherm.praat; toonPraat(); (scherm.praat ? $('#vraagtekst') : $('#praatknop'))?.focus(); },
  voorbeeldvraag: (b) => stelVraag(b.dataset.v),
  wispraat: () => { d.vragen = []; wijzig(); toonPraat(); },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-doe]'); if (!b) { const m = e.target.closest('#papier mark'); if (m) getSelection().selectAllChildren(m); return; } if (b.type === 'checkbox') return; if (b.dataset.doe !== 'vraagzeker' && scherm.zeker) scherm.zeker = null; DOE[b.dataset.doe]?.(b); });

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'zoek') { scherm.zoek = el.value; const z = el.value.toLowerCase(); $('#dossierlijst').innerHTML = dossierRijen(dossiers.filter((x) => dossiernaam(x).toLowerCase().includes(z))); return; }
  if (el.id === 'invtekst') { scherm.inv = { naam: scherm.inv.naam, tekst: el.value }; return; }
  if (el.id === 'stuktekst') { scherm.stuk = { naam: 'Geplakte tekst', tekst: el.value }; return; }
  if (el.closest('#papier')) { const x = huidigDoc(); x.tekst = vanPapier(); x.eigen = true; x.gewijzigd = vandaag(); const g = x.tekst.split(GAT).length - 1; $('#gaten').textContent = g ? `Nog ${g} in te vullen.` : 'Alles is ingevuld.'; if (isBericht(x)) { const u = maillink(d, x), k = $('#mailknop'); k.href = u; k.hidden = !u; $('#onderwerpregel').textContent = alsMail(x.tekst).onderwerp; } return wijzig(); }
  const p = el.dataset.pad; if (!p || el.tagName === 'SELECT') return;
  if (el.type === 'checkbox') zet(p, el.checked);
  else if ('geld' in el.dataset) { const w = leesGeld(el.value); if (w === null) return; el.removeAttribute('aria-invalid'); $(`#${el.id}-f`)?.remove(); zet(p, w); } else zet(p, el.value);
  if (p.startsWith('praktijk.')) return praktijkVoorproef();
  ververs();
});
document.addEventListener('change', async (e) => {
  const el = e.target, p = el.dataset.pad;
  if (el.dataset.doe === 'taak') { const x = d || dossiers.find((y) => y.id === el.dataset.dossier); x.taken.find((t) => t.id === el.dataset.id).klaar = el.checked; wijzig(x); if (!d) teken(); return; }
  if (el.dataset.voorstel) { scherm.voorstellen.lijst.find((v) => v.id === el.dataset.voorstel).aan = el.checked; $('#neemover').textContent = overnemen(); return; }
  if (el.id === 'invbestand' && el.files[0]) return leesIn(el.files[0], '#invtekst', (x) => { scherm.inv = x; }, 'inv');
  if (el.id === 'sjabbestand' && el.files[0]) { const i = scherm.sjab; return leesIn(el.files[0], `#${vid(`praktijk.sjablonen.${i}.tekst`)}`, (x) => { if (x.tekst) zet(`praktijk.sjablonen.${i}.tekst`, x.tekst); }, 'sjab'); }
  if (el.id === 'logo' && el.files[0]) return leesLogo(el.files[0]);
  if (el.id === 'bestand' && el.files[0]) {
    leesIn(el.files[0], '#stuktekst', (x) => { scherm.stuk = x; }, 'stuk');
    return;
  }
  if (!p) return;
  if (p.startsWith('praktijk.sjablonen.')) for (const s of document.querySelectorAll('select.maakt')) s.innerHTML = maaktOpties(lees(s.dataset.pad));
  if (el.tagName === 'SELECT') { zet(p, el.value); teken(); } else if ('geld' in el.dataset) {
    const w = leesGeld(el.value);
    if (w === null) { el.setAttribute('aria-invalid', 'true'); if (!$(`#${el.id}-f`)) el.closest('.veld').insertAdjacentHTML('beforeend', `<small class="mis" id="${el.id}-f" role="alert">Vul een bedrag in, zoals 1.250 of 1250,50. Dit bedrag is nog niet opgeslagen.</small>`); } else el.value = toonGeld(w);
  }
});
document.addEventListener('focusout', (e) => { if (e.target.tagName === 'TEXTAREA') scherm.plek = { id: e.target.id, van: e.target.selectionStart, tot: e.target.selectionEnd }; });
document.addEventListener('paste', (e) => { if (!e.target.closest?.('#papier')) return; e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && scherm.praat) DOE.praat(); if (e.target.id === 'vraagtekst' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!scherm.praatBezig) $('#vraag').requestSubmit(); } });
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const w = (s) => $(s).value.trim();
  if (e.target.id === 'nieuw') { const x = nieuwDossier(w('#n-a'), w('#n-b')); dossiers.push(x); wijzig(x); location.hash = `${x.id}-gegevens`; }
  if (e.target.id === 'plangesprek') { planGesprek(d, { datum: $('#g-datum').value, tijd: $('#g-tijd').value, plaats: w('#g-plaats') }, scherm.plan); e.target.reset(); scherm.plan = null; wijzig(); teken(); }
  if (e.target.id === 'taak') { d.taken.push({ id: nieuwId(), tekst: w('#t-tekst'), datum: $('#t-datum').value, klaar: false }); wijzig(); e.target.reset(); teken(); $('#t-tekst').focus(); }
  if (e.target.id === 'vraag' && !scherm.praatBezig && w('#vraagtekst')) stelVraag(w('#vraagtekst'));
  if (e.target.id === 'vrijdoc') { const wens = w('#vrij'); metAi('vrij', async (a, dos, signal) => { const t = a.terug(await env.vraag([{ role: 'user', content: a.weg(opdracht.document(dos, wens)) }], { signal })).replace(/\s*\[\[\w+\]\]/g, '').replace(/\*\*/g, '').trim(); const x = { id: nieuwId(), soort: 'vrij', titel: (t.match(/^# (.+)/m)?.[1] || wens).slice(0, 80), tekst: t, bron: '', gewijzigd: vandaag() }; dos.documenten.push(x); wijzig(dos); if (d === dos && tab === 'documenten') scherm.doc = x.id; }); }
  if (e.target.id === 'pasaan') { const x = huidigDoc(), wens = w('#wens'); metAi('pasaan', async (a, dos, signal) => { const voor = x.tekst; const t = a.terug(await env.vraag([{ role: 'user', content: a.weg(opdracht.herschrijf(dos, voor, wens)) }], { signal })).replace(/<\/?stuk>/g, '').replace(/\*\*/g, '').trim(); if (x.tekst !== voor) throw new Fout('Je hebt de tekst intussen zelf gewijzigd. De aanpassing is niet doorgevoerd.'); scherm.terug = { id: x.id, tekst: voor, bron: x.bron }; x.tekst = t; x.eigen = true; x.gewijzigd = vandaag(); wijzig(dos); }); }
  if (e.target.id === 'stukbij') { const n = w('#s-naam'); if (!nodigeStukken(d).some((s) => s.naam.toLowerCase() === n.toLowerCase())) (d.eigenStukken ??= []).push(n); wijzig(); teken(); $('#s-naam').value = ''; $('#s-naam').focus(); }
  if (e.target.id === 'aanvul') vulAan();
});
addEventListener('hashchange', route);

async function begin() {
  try {
    env = await start();
    const ruw = await env.lijst(); zetPraktijk(ruw.find((x) => x.id === 'praktijk'));
    const l = ruw.filter((x) => x.id !== 'praktijk').map(normaliseer);
    if (!l.some((x) => x.id === 'voorbeeld')) l.push(voorbeeld());
    dossiers = l.filter((x) => !x.verwijderd); for (const x of dossiers) if (automatiseer(x)) wijzig(x); route();
  } catch (e) { $('#app').innerHTML = `<main class="melder"><h1>Scheidingsplatform</h1><p class="melding mis" role="alert">Je dossiers kunnen nu niet worden geladen. ${esc(e?.message || '')}</p><button class="knop hoofd" id="opnieuw">Probeer opnieuw</button></main>`; $('#opnieuw').onclick = begin; }
}
begin();
