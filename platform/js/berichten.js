// Vaste berichten aan beide partners. Gewone tekst met invulvelden, aan te passen in Mijn praktijk.
import { praktijk, vul } from './praktijk.js';
import { minderjarig, voornaam, dossiernaam } from './model.js';

const brief = (onderwerp, tekst) => `# ${onderwerp}\n\nBeste {partner1} en {partner2},\n\n${tekst}\n\nMet vriendelijke groet,\n\n{ondertekening}`;
/** mee: documenten die als bijlage klaarstaan. daarna: taak die na versturen volgt. */
export const BERICHTEN = {
  uitnodiging: { naam: 'Uitnodiging met agenda', tekst: brief('Uitnodiging voor ons gesprek', 'Ik nodig jullie uit voor een gesprek op {gesprek}.\n\nOp de agenda:\n{agenda}\n\nKan een van jullie niet? Laat het dan zo snel mogelijk weten.') },
  verzet: { naam: 'Gesprek verzet', tekst: brief('Ons gesprek is verzet', 'Ons gesprek is verzet. De nieuwe afspraak is {gesprek}. De eerdere afspraak vervalt.\n\nOp de agenda:\n{agenda}\n\nKan een van jullie niet? Laat het dan zo snel mogelijk weten.') },
  afzegging: { naam: 'Gesprek gaat niet door', tekst: brief('Ons gesprek gaat niet door', 'Ons gesprek op {gesprek} gaat niet door. Ik neem contact op voor een nieuwe afspraak.') },
  opdrachtmail: { naam: 'Overeenkomst toesturen', mee: ['overeenkomst'], daarna: ['Nagaan of de overeenkomst is getekend', 7], tekst: brief('Overeenkomst voor de begeleiding', 'In de bijlage vinden jullie de overeenkomst voor mijn begeleiding. Lees hem rustig door. Klopt alles, stuur hem dan ondertekend terug.\n\nHebben jullie vragen? Neem dan eerst contact op.') },
  stukkenbrief: { naam: 'Verzoek om ontbrekende stukken', tekst: brief('Welke stukken hebben we nog nodig', 'Voor een volledig dossier ontbreken nog de volgende stukken:\n{openstukken}\n\nWillen jullie deze uiterlijk op {uiterstedatum} aanleveren? Lukt iets niet, of weten jullie niet waar je het vindt, laat het dan weten.') },
  herinnering: { naam: 'Herinnering stukken', tekst: brief('Herinnering: we missen nog stukken', 'Eerder vroeg ik jullie om stukken voor het dossier. Deze heb ik nog niet ontvangen:\n{gevraagdestukken}\n\nWillen jullie ze uiterlijk op {uiterstedatum} sturen? Lukt iets niet, laat het dan weten. Dan zoeken we samen naar een oplossing.') },
  verslagmail: { naam: 'Gespreksverslag toesturen', mee: ['verslag'], tekst: brief('Verslag van ons gesprek', 'In de bijlage vinden jullie het verslag van ons gesprek. Klopt er iets niet, of missen jullie iets? Laat het dan binnen een week weten.') },
  conceptmail: { naam: 'Concepten toesturen', mee: ['plan', 'convenant'], daarna: ['Reacties op de concepten ophalen', 7], tekst: brief('Concepten om door te lezen', 'In de bijlage vinden jullie de concepten:\n{bijlagen}\n\nLees ze rustig door en schrijf op wat niet klopt of niet duidelijk is. Gemarkeerde plekken vullen we nog in. Jullie hoeven nog niets te tekenen.') },
  tekenmail: { naam: 'Documenten laten tekenen', mee: ['plan', 'convenant'], daarna: ['Nagaan of alles is getekend', 7], tekst: brief('Documenten om te tekenen', 'De definitieve documenten zijn klaar:\n{bijlagen}\n\nLees alles nog één keer na. Zijn jullie allebei akkoord, stuur de documenten dan ondertekend terug. Klopt er iets niet, teken dan nog niet en neem eerst contact op.') },
  afsluitmail: { naam: 'Dossier afsluiten', tekst: brief('Jullie dossier is afgerond', 'Alles is geregeld en ik sluit jullie dossier. Bewaar de ondertekende documenten goed.\n\nVerandert er later iets in jullie situatie, neem dan gerust weer contact op.') },
};
export const isVastBericht = (soort) => Object.hasOwn(BERICHTEN, soort);
/** Ook een eigen document dat bij een taak hoort, wordt verstuurd. */
export const isBericht = (doc) => isVastBericht(doc.soort) || (doc.soort.startsWith('eigen-') && !!doc.taak);
export const bijlagesoorten = (d, soort) => (BERICHTEN[soort]?.mee || []).filter((s) => s !== 'plan' || minderjarig(d).length);
export const berichttekst = (soort) => praktijk.berichten[soort]?.trim() || BERICHTEN[soort].tekst;
export const maakBericht = (d, soort, { gesprek, naam, vast } = {}) => vul(d, berichttekst(soort), { vast, gesprek, bijlagen: bijlagesoorten(d, soort).map((s) => `- ${naam(d, s)}`).join('\n') });

/** Splitst een bericht in onderwerp en gewone tekst, zoals een mailprogramma het nodig heeft. */
export function alsMail(tekst) {
  const m = tekst.match(/^# (.*)\n*/);
  return { onderwerp: m ? m[1].trim() : '', tekst: (m ? tekst.slice(m[0].length) : tekst).replace(/^#+ /gm, '').trim() };
}
const isAdres = (e) => /^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/.test(e.trim());
export const adressen = (d) => d.partijen.map((p) => p.email.trim()).filter(isAdres);
export const zonderMail = (d) => [0, 1].filter((i) => !isAdres(d.partijen[i].email)).map((i) => voornaam(d, i));
/** Leeg als de tekst te lang is: mailprogramma's kappen lange links af. */
export function maillink(d, doc) {
  const { onderwerp, tekst } = alsMail(doc.tekst), url = `mailto:${adressen(d).map((e) => encodeURIComponent(e).replace('%40', '@')).join(',')}?subject=${encodeURIComponent(onderwerp)}&body=${encodeURIComponent(tekst.replace(/\n/g, '\r\n'))}`;
  return url.length <= 1950 ? url : '';
}
/** Afspraak voor elk agendaprogramma, in lokale tijd. */
export function agendabestand(d, g) {
  const t = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), nu = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  // Een regel in een agendabestand mag niet langer zijn dan 75 tekens; het vervolg begint met een spatie.
  const vouw = (r) => { const uit = []; let x = ''; for (const c of r) { if (new TextEncoder().encode(x + c).length > 73) { uit.push(x); x = ' '; } x += c; } return [...uit, x].join('\r\n'); };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Scheidingsplatform//NL', 'BEGIN:VEVENT', `UID:${g.id}@scheidingsplatform`, `DTSTAMP:${nu}`, `DTSTART:${g.datum.replace(/-/g, '')}T${g.tijd.replace(':', '')}00`, 'DURATION:PT1H30M', `SUMMARY:${t(`Gesprek ${dossiernaam(d)}`)}`, ...(g.plaats ? [`LOCATION:${t(g.plaats)}`] : []), 'END:VEVENT', 'END:VCALENDAR', ''].map(vouw).join('\r\n');
}
