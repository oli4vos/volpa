// Documenten opbouwen uit het dossier. Opmaak: '# titel', '## kop', '- opsomming', verder alinea's.
import { datumNL, euro, vandaag, verdeling, plusDagen } from './reken.js';
import { praktijk, vul, standaardtekst, termijnStukken } from './praktijk.js';
import { relevante, nodigeStukken, minderjarig, volledig, voornaam, gehuwd, VORMEN, FASEN, SOORTEN, berekenKinderen, berekenDuur, fase } from './model.js';

export const GAT = '[NOG INVULLEN';
const gat = (t) => `${GAT}: ${t}]`;
export const SOORTEN_DOC = {
  overeenkomst: 'Overeenkomst van opdracht',
  plan: 'Ouderschapsplan',
  convenant: 'Echtscheidingsconvenant',
  overzicht: 'Financieel overzicht',
  verslag: 'Gespreksverslag',
  stukkenbrief: 'Verzoek om ontbrekende stukken',
};
const sjabloon = (soort) => (soort.startsWith('eigen-') ? praktijk.sjablonen.find((s) => `eigen-${s.id}` === soort) : null);
export const docnaam = (d, soort) => (sjabloon(soort) ? sjabloon(soort).naam || 'Eigen document' : soort === 'convenant' && !gehuwd(d) ? 'Convenant beëindiging samenleving' : soort === 'convenant' && d.relatie.vorm === 'gp' ? 'Convenant beëindiging partnerschap' : SOORTEN_DOC[soort] || 'Document');

const partijblok = (d) => [0, 1].map((i) => { const p = d.partijen[i]; return `- ${volledig(d, i)}, geboren op ${datumNL(p.geboren) || gat('geboortedatum')} te ${p.geboorteplaats || gat('geboorteplaats')}, wonende te ${p.adres || gat('adres')}, hierna: ${voornaam(d, i)}`; }).join('\n');
const tekening = (d) => `## Ondertekening\nAldus overeengekomen en ondertekend:\n\n${voornaam(d, 0)}: ______________________ Plaats en datum: ______________________\n\n${voornaam(d, 1)}: ______________________ Plaats en datum: ______________________`;
const relatie = (d) => {
  const { vorm, datum, plaats } = d.relatie, wanneer = `${datumNL(datum) || gat('datum')} te ${plaats || gat('plaats')}`;
  if (vorm === 'samen') return `Partijen hebben samengewoond sinds ${datumNL(datum) || gat('datum')}.`;
  if (vorm === 'gp') return `Partijen zijn op ${wanneer} een geregistreerd partnerschap aangegaan.`;
  return `Partijen zijn op ${wanneer} met elkaar gehuwd. ${{ gemeenschap: 'Tussen hen bestaat een gemeenschap van goederen.', beperkt: 'Tussen hen bestaat een beperkte gemeenschap van goederen.', voorwaarden: `Zij hebben huwelijkse voorwaarden gemaakt bij akte van ${gat('datum en notaris')}.` }[vorm]}`;
};
// Wat nog niet akkoord is, staat zichtbaar gemarkeerd in het document.
const artikel = (d, o) => { const a = d.afspraken[o.id] || {}, t = a.tekst?.trim(); return !t ? `${gat('nog geen afspraak, dit is modeltekst')}\n${standaardtekst(d, o)}` : a.status === 'akkoord' ? t : `${gat('nog geen akkoord op deze tekst')}\n${t}`; };
const artikelen = (d, deel, eerste) => relevante(d).filter((o) => o.deel === deel).map((o, i) => `## Artikel ${i + eerste}. ${o.naam}\n${artikel(d, o)}`).join('\n\n');

const MAAK = {
  convenant: (d) => `# ${docnaam(d, 'convenant')}

De ondergetekenden:
${partijblok(d)}

## Overwegingen
- ${relatie(d)}
- ${minderjarig(d).length ? `Uit de relatie zijn geboren: ${minderjarig(d).map((k) => `${k.naam || gat('naam')} op ${datumNL(k.geboren) || gat('geboortedatum')}`).join('; ')}. De afspraken over de kinderen staan in een apart ouderschapsplan, dat bij dit convenant hoort.` : 'Partijen hebben geen minderjarige kinderen samen.'}
- ${gehuwd(d) ? `De relatie is duurzaam ontwricht. Partijen willen ${d.relatie.vorm === 'gp' ? 'het partnerschap beëindigen' : 'scheiden'} en regelen in dit convenant de gevolgen.` : 'Partijen beëindigen hun samenleving en regelen in dit convenant de gevolgen.'}

Partijen spreken het volgende af:

${artikelen(d, 'convenant', 1)}

${tekening(d)}`,

  plan: (d) => `# Ouderschapsplan

De ouders:
${partijblok(d)}

van de kinderen:
${minderjarig(d).map((k) => `- ${k.naam || gat('naam')}, geboren op ${datumNL(k.geboren) || gat('geboortedatum')}`).join('\n') || gat('kinderen')}

De ouders blijven samen verantwoordelijk voor de kinderen. Zij gunnen de kinderen een goede band met hen allebei en leggen daarom de volgende afspraken vast.

${artikelen(d, 'plan', 1)}

${tekening(d)}`,

  overeenkomst: (d) => `# Overeenkomst van opdracht

Partijen:
${partijblok(d)}

en

- ${praktijk.naam || praktijk.begeleider ? [praktijk.naam, praktijk.begeleider && `vertegenwoordigd door ${praktijk.begeleider}`, praktijk.adres && `gevestigd te ${praktijk.adres}`].filter(Boolean).join(', ') : gat('naam en adres van de praktijk')}, hierna: de begeleider

## Artikel 1. Opdracht
Partijen vragen de begeleider hen samen te begeleiden bij hun scheiding. De begeleider is onpartijdig en werkt voor beide partijen.

## Artikel 2. Werkwijze
Partijen geven alle informatie die nodig is, volledig en eerlijk. Deelname is vrijwillig. Ieder van hen en de begeleider kan de opdracht op elk moment beëindigen.

## Artikel 3. Vertrouwelijkheid
Wat in de gesprekken wordt besproken en gedeeld, blijft vertrouwelijk, tenzij de wet anders bepaalt of partijen schriftelijk iets anders afspreken.

## Artikel 4. Gegevens en hulpmiddelen
De begeleider verwerkt persoonsgegevens alleen voor deze opdracht. De begeleider kan software met kunstmatige intelligentie gebruiken om teksten voor te bereiden en het dossier te controleren. De begeleider beoordeelt iedere uitkomst zelf.

## Artikel 5. Kosten
Het tarief is ${d.uurtarief || praktijk.uurtarief ? euro(Number(d.uurtarief || praktijk.uurtarief)) : gat('uurtarief')} per uur, ${praktijk.btw} btw. Partijen dragen de kosten ${gat('verhouding')}.

${tekening(d)}

Begeleider: ______________________ Plaats en datum: ______________________`,

  overzicht: (d, vast) => {
    const r = verdeling(d.vermogen), ka = berekenKinderen(d), du = berekenDuur(d);
    return `# Financieel overzicht

${volledig(d, 0)} en ${volledig(d, 1)}, opgesteld op ${vast ? 'vandaag' : datumNL(vandaag())}.

## Bezittingen en schulden
Peildatum: ${datumNL(d.relatie.peildatum) || gat('peildatum')}.
${d.vermogen.map((v) => `- ${v.omschrijving || SOORTEN[v.soort]}: waarde ${euro(Number(v.waarde) || 0)}, schuld ${euro(Number(v.schuld) || 0)}. ${String(v.eigendom).startsWith('prive') ? `Privé van ${voornaam(d, Number(v.eigendom.slice(-1)))}.` : v.naar === 'helft' ? 'Ieder de helft.' : v.naar ? `Naar ${voornaam(d, Number(v.naar))}.` : 'Nog niet toebedeeld.'}${v.bron ? ` Bron: ${v.bron}.` : ''}`).join('\n') || gat('posten')}

## Verdeling
Het gezamenlijke vermogen is ${euro(r.totaal)}. Ieders helft is ${euro(r.helft)}. ${r.compleet ? (r.overbedeling ? `${voornaam(d, r.overbedeling.van)} krijgt meer dan de helft en betaalt ${euro(r.overbedeling.bedrag)} aan ${voornaam(d, 1 - r.overbedeling.van)}.` : 'De verdeling is gelijk.') : 'Er zijn nog posten niet toebedeeld, dus de verrekening staat nog niet vast.'}
${minderjarig(d).length ? `\n## Kosten van de kinderen\n${ka ? `Eigen aandeel van de ouders volgens de tabel van ${ka.normjaar}: ${euro(ka.aandeel)} per maand. Draagkracht: ${voornaam(d, 0)} ${euro(ka.draagkracht[0])}, ${voornaam(d, 1)} ${euro(ka.draagkracht[1])}. Zorgkorting: ${euro(ka.korting)}. Berekende bijdrage van ${voornaam(d, Number(d.kosten.betaler))}: ${euro(ka.bedrag)} per maand.` : gat('inkomens voor de berekening')}${d.kosten.bedrag !== '' ? ` Afgesproken: ${euro(Number(d.kosten.bedrag))} per maand.` : ''}\n` : ''}${d.partner.bedrag !== '' && gehuwd(d) ? `\n## Partneralimentatie\nAfgesproken: ${euro(Number(d.partner.bedrag))} bruto per maand. ${du ? `Wettelijke termijn: ${du.voorlopig ? 'naar schatting ' : ''}tot ${datumNL(du.tot)}.` : ''}\n` : ''}
De alimentatieberekening is een indicatie op basis van opgegeven netto inkomens.`;
  },

  verslag: (d) => {
    const lijst = (s) => relevante(d).filter((o) => (d.afspraken[o.id]?.status || 'open') === s);
    return `# Gespreksverslag

Dossier: ${volledig(d, 0)} en ${volledig(d, 1)}
Datum gesprek: ${gat('datum')}
Aanwezig: ${gat('aanwezigen')}

## Waar staan we
Fase: ${FASEN[fase(d)]}.

## Akkoord
${lijst('akkoord').map((o) => `- ${o.naam}: ${d.afspraken[o.id].tekst || gat('tekst')}`).join('\n') || 'Nog geen onderwerpen.'}

## Besproken, nog geen akkoord
${lijst('besproken').map((o) => `- ${o.naam}${d.afspraken[o.id].tekst ? `: ${d.afspraken[o.id].tekst}` : ''}`).join('\n') || 'Geen.'}

## Nog te bespreken
${lijst('open').map((o) => `- ${o.naam}`).join('\n') || 'Geen.'}

## Actiepunten
${d.taken.filter((t) => !t.klaar).map((t) => `- ${t.tekst}${t.datum ? ` (voor ${datumNL(t.datum)})` : ''}`).join('\n') || 'Geen.'}`;
  },

  stukkenbrief: (d) => `# Welke stukken hebben we nog nodig

Beste ${voornaam(d, 0)} en ${voornaam(d, 1)},

Voor een volledig dossier ontbreken nog de volgende stukken:
${nodigeStukken(d).filter((s) => s.status !== 'binnen').map((s) => `- ${s.naam}`).join('\n') || '- Geen, alles is binnen.'}

Willen jullie deze uiterlijk op ${datumNL(plusDagen(vandaag(), termijnStukken()))} aanleveren? Lukt iets niet, of weten jullie niet waar je het vindt, laat het dan weten.

Met vriendelijke groet,

${praktijk.begeleider || gat('naam')}${praktijk.naam ? `
${praktijk.naam}` : ''}`,
};
export const maakDocument = (d, soort, { vast = false } = {}) => { const s = sjabloon(soort); return (s ? vul(d, s.tekst, { vast }) : MAAK[soort] ? MAAK[soort](d, vast) : '').replace(/\n{3,}/g, '\n\n'); };

// ---- Word-bestand, zonder externe bibliotheek ----
const esc = (s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let tabel;
function crc32(b) {
  tabel ||= Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  let c = ~0; for (const x of b) c = tabel[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0;
}
function zip(bestanden) {
  const te = new TextEncoder(), delen = [], index = []; let pos = 0;
  for (const [naam, inhoud] of Object.entries(bestanden)) {
    const n = te.encode(naam), b = typeof inhoud === 'string' ? te.encode(inhoud) : inhoud, crc = crc32(b);
    const kop = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let o = 0; const u16 = (x) => { v.setUint16(o, x, true); o += 2; }, u32 = (x) => { v.setUint32(o, x, true); o += 4; };
      u32(sig); if (extra) u16(20); u16(20); u16(0x800); u16(0); u16(0); u16(33); u32(crc); u32(b.length); u32(b.length); u16(n.length); u16(0); if (extra) { u16(0); u16(0); u16(0); u32(0); u32(pos); } return new Uint8Array(v.buffer); };
    index.push(kop(0x02014b50, true), n); const l = kop(0x04034b50); delen.push(l, n, b); pos += l.length + n.length + b.length;
  }
  const grootte = index.reduce((s, x) => s + x.length, 0), aantal = Object.keys(bestanden).length, e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, aantal, true); e.setUint16(10, aantal, true); e.setUint32(12, grootte, true); e.setUint32(16, pos, true);
  return new Blob([...delen, ...index, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
/** huisstijl: { naam, voettekst, concept, logo: { bytes, breed, hoog } } */
export function naarWord(tekst, { naam = '', voettekst = '', concept = false, logo = null } = {}) {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', kop = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const run = (t) => t.split(/(\[NOG INVULLEN[^\]]*\])/).filter(Boolean).map((s) => `<w:r>${s.startsWith(GAT) ? '<w:rPr><w:highlight w:val="yellow"/></w:rPr>' : ''}<w:t xml:space="preserve">${esc(s.replace(/€ (?=\d)/g, '€\u00a0'))}</w:t></w:r>`).join('');
  const p = (stijl, t) => `<w:p>${stijl ? `<w:pPr><w:pStyle w:val="${stijl}"/></w:pPr>` : ''}${run(t)}</w:p>`;
  const body = tekst.split('\n').filter((r) => r.trim()).map((r) => r.startsWith('## ') ? p('Heading1', r.slice(3)) : r.startsWith('# ') ? p('Title', r.slice(2)) : r.startsWith('- ') ? p('ListBullet', r.slice(2)) : p('', r)).join('');
  const stijl = (id, naam, ppr, rpr) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${naam}"/><w:basedOn w:val="Normal"/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const ct = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', grijs = (t) => `<w:r><w:rPr><w:color w:val="6D5D54"/><w:sz w:val="18"/></w:rPr>${t}</w:r>`, woord = (t) => grijs(`<w:t xml:space="preserve">${esc(t)}</w:t>`);
  const emu = logo && [logo.breed, logo.hoog].map((x) => Math.round(x * Math.min(1, 200 / logo.breed, 60 / logo.hoog) * 9525));
  const plaatje = logo ? `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu[0]}" cy="${emu[1]}"/><wp:docPr id="1" name="Logo" descr="${esc(naam || 'Logo').replace(/"/g, '&quot;')}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="Logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="r1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu[0]}" cy="${emu[1]}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>` : '';
  const rechts = '<w:pPr><w:tabs><w:tab w:val="right" w:pos="9072"/></w:tabs></w:pPr>', tab = grijs('<w:tab/>');
  const boven = `<w:p>${rechts}${plaatje || (naam ? woord(naam) : '')}${concept ? tab + woord('Concept') : ''}</w:p>`;
  const nummer = (veld) => `<w:fldSimple w:instr=" ${veld} ">${woord('1')}</w:fldSimple>`;
  const onder = `<w:p>${rechts}${voettekst ? woord(voettekst) : ''}${tab}${woord('Pagina ')}${nummer('PAGE')}${woord(' van ')}${nummer('NUMPAGES')}</w:p>`;
  return zip({
    'word/header1.xml': `${kop}<w:hdr ${W} ${R}>${boven}</w:hdr>`, 'word/footer1.xml': `${kop}<w:ftr ${W} ${R}>${onder}</w:ftr>`,
    ...(logo ? { 'word/media/logo.png': logo.bytes, 'word/_rels/header1.xml.rels': `${kop}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${rel}/image" Target="media/logo.png"/></Relationships>` } : {}),
    '[Content_Types].xml': `${kop}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${ct}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${ct}styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${ct}numbering+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/header1.xml" ContentType="${ct}header+xml"/><Override PartName="/word/footer1.xml" ContentType="${ct}footer+xml"/></Types>`,
    '_rels/.rels': `${kop}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${kop}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${rel}/styles" Target="styles.xml"/><Relationship Id="r2" Type="${rel}/numbering" Target="numbering.xml"/><Relationship Id="r3" Type="${rel}/header" Target="header1.xml"/><Relationship Id="r4" Type="${rel}/footer" Target="footer1.xml"/></Relationships>`,
    'word/document.xml': `${kop}<w:document ${W} ${R}><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="r3"/><w:footerReference w:type="default" r:id="r4"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': `${kop}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="nl-NL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${stijl('Title', 'Title', '<w:spacing w:after="280"/>', '<w:b/><w:sz w:val="36"/>')}${stijl('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="280" w:after="80"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="25"/>')}${stijl('ListBullet', 'List Bullet', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/>', '')}</w:styles>`,
    'word/numbering.xml': `${kop}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="425" w:hanging="425"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
  });
}

/** Leest platte tekst uit .txt, .docx of .pdf, in de browser zelf. */
export async function leesBestand(file, pdfBasis) {
  const naam = file.name.toLowerCase();
  if (/\.(txt|md|csv)$/.test(naam)) return file.text();
  if (naam.endsWith('.docx')) {
    const b = new Uint8Array(await file.arrayBuffer()), v = new DataView(b.buffer);
    let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Dit is geen leesbaar Word-bestand.');
    let p = v.getUint32(e + 16, true);
    for (let n = v.getUint16(e + 10, true); n > 0; n--) {
      const nl = v.getUint16(p + 28, true), start = v.getUint32(p + 42, true);
      if (new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)) === 'word/document.xml') {
        const van = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true), ruw = b.subarray(van, van + v.getUint32(p + 20, true));
        const xml = v.getUint16(p + 10, true) === 0 ? new TextDecoder().decode(ruw) : await new Response(new Blob([ruw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
        const dom = new DOMParser().parseFromString(xml, 'application/xml');
        return [...dom.getElementsByTagName('w:p')].map((a) => [...a.getElementsByTagName('*')].map((x) => (x.nodeName === 'w:t' ? x.textContent : x.nodeName === 'w:tab' || x.nodeName === 'w:br' ? ' ' : '')).join('')).join('\n');
      }
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    throw new Error('In dit Word-bestand staat geen tekst.');
  }
  if (naam.endsWith('.pdf')) {
    const pdf = await import(`${pdfBasis}/pdf.min.mjs`);
    pdf.GlobalWorkerOptions.workerSrc = `${pdfBasis}/pdf.worker.min.mjs`;
    const doc = await pdf.getDocument({ data: await file.arrayBuffer() }).promise, paginas = [];
    for (let i = 1; i <= doc.numPages; i++) paginas.push((await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str + (x.hasEOL ? '\n' : '')).join(''));
    const t = paginas.join('\n\n');
    if (t.replace(/\s/g, '').length < 30) throw new Error('Deze pdf is een scan zonder tekst. Plak de tekst in het veld of gebruik een doorzoekbare pdf.');
    return t;
  }
  throw new Error('Gebruik een pdf-, Word- of tekstbestand.');
}
