// Rekenregels. Zuivere functies, zonder scherm of opslag.
// Bron 2026: Expertgroep Alimentatienormen, behoeftetabel en draagkrachttabel 2026 (rechtspraak.nl).
// Nieuw jaar? Voeg een blok toe aan NORMEN; de rest van het platform volgt vanzelf.

export const NORMEN = {
  2026: {
    inkomens: [2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500],
    eigenAandeel: {
      1: [200, 275, 350, 425, 540, 610, 680, 745, 805, 870, 930, 985],
      2: [345, 475, 605, 735, 905, 1025, 1145, 1260, 1375, 1485, 1590, 1695],
      3: [345, 495, 645, 795, 945, 1080, 1215, 1345, 1470, 1595, 1720, 1835],
      4: [410, 590, 770, 950, 1130, 1295, 1460, 1620, 1775, 1930, 2080, 2230],
    },
    // [NBI vanaf, percentage van de ruimte, noodzakelijke lasten]
    draagkracht: [[1950, 1, 1315], [2000, .9, 1315], [2050, .8, 1315], [2100, .7, 1315], [2150, .7, 1340], [2200, .7, 1365]],
    draagkrachtAow: [[2180, 1, 1475], [2230, .9, 1475], [2280, .8, 1475], [2330, .7, 1475], [2380, .7, 1500], [2430, .7, 1525]],
  },
};

// Wettelijke indexering per 1 januari van het genoemde jaar.
export const INDEXERING = { 2017: 2.1, 2018: 1.5, 2019: 2.0, 2020: 2.5, 2021: 3.0, 2022: 1.9, 2023: 3.4, 2024: 6.2, 2025: 6.5, 2026: 4.6, 2027: 4.1 };

export const ZORGKORTING = { 0: .05, 1: .15, 2: .25, 3: .35 };

export const normjaar = (jaar) => (NORMEN[jaar] ? jaar : Math.max(...Object.keys(NORMEN).map(Number)));

export function eigenAandeel(nbgi, aantalKinderen, jaar) {
  const n = NORMEN[normjaar(jaar)];
  const rij = n.eigenAandeel[Math.min(4, aantalKinderen)];
  if (!rij || !nbgi) return null;
  // De kolom die het dichtst bij het gezinsinkomen ligt.
  let beste = 0;
  n.inkomens.forEach((v, i) => { if (Math.abs(v - nbgi) < Math.abs(n.inkomens[beste] - nbgi)) beste = i; });
  return rij[beste];
}

export function draagkracht(nbi, { jaar, aow = false, aantalKinderen = 1 } = {}) {
  if (!nbi) return null;
  const n = NORMEN[normjaar(jaar)];
  const tabel = aow ? n.draagkrachtAow : n.draagkracht;
  if (nbi < tabel[0][0]) return aantalKinderen > 1 ? 50 : 25;
  const trede = tabel.filter(([van]) => nbi >= van).pop();
  // Binnen de lage treden geldt het vaste tabelbedrag; vanaf de hoogste trede de formule.
  const basis = trede === tabel[tabel.length - 1] ? nbi : trede[0];
  return Math.round(trede[1] * (basis - (0.3 * basis + trede[2])));
}

/** Kinderalimentatie volgens draagkrachtvergelijking en zorgkorting. */
export function kinderalimentatie({ nbgi, nbi, aow = [false, false], aantalKinderen, betaler, zorgdagen, jaar }) {
  if (!aantalKinderen || !nbgi || !nbi[0] || !nbi[1] || (betaler !== 0 && betaler !== 1)) return null;
  const aandeel = eigenAandeel(nbgi, aantalKinderen, jaar);
  const dk = [0, 1].map((i) => draagkracht(nbi[i], { jaar, aow: aow[i], aantalKinderen }));
  const totaal = dk[0] + dk[1];
  const korting = Math.round(aandeel * ZORGKORTING[Math.min(3, Math.floor(zorgdagen || 0))]);
  const eigen = dk[betaler];
  let bedrag, tekort = 0, deel;
  if (totaal > aandeel) {
    deel = Math.round((eigen / totaal) * aandeel);
    bedrag = deel - korting;
  } else {
    tekort = aandeel - totaal;
    deel = eigen;
    bedrag = eigen - Math.max(0, korting - tekort / 2);
  }
  return { aandeel, draagkracht: dk, totaal, korting, tekort, deel, bedrag: Math.max(0, Math.round(bedrag)), normjaar: normjaar(jaar) };
}

/** Bedrag door de jaren heen, met wettelijke indexering vanaf het jaar na het startjaar. */
export function indexeer(bedrag, startjaar, eindjaar) {
  const stappen = [];
  let b = bedrag;
  for (let j = startjaar + 1; j <= eindjaar; j++) {
    if (INDEXERING[j] == null) return { stappen, onbekend: j };
    b = Math.round(b * (1 + INDEXERING[j] / 100) * 100) / 100;
    stappen.push({ jaar: j, percentage: INDEXERING[j], bedrag: b });
  }
  return { stappen };
}

// ---- datums: altijd 'JJJJ-MM-DD', zonder tijdzone ----
const delen = (s) => s.split('-').map(Number);
const isDatum = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const iso = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

export function vandaag() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const plusDagen = (datum, n) => { const [j, m, t] = datum.split('-').map(Number); return new Date(Date.UTC(j, m - 1, t + n)).toISOString().slice(0, 10); };
export function plusMaanden(datum, maanden) {
  const [j, m, d] = delen(datum);
  const laatste = new Date(Date.UTC(j, m - 1 + maanden + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(j, m - 1 + maanden, Math.min(d, laatste))));
}
export const dagenTussen = (van, tot) => Math.round((Date.UTC(...((x) => [x[0], x[1] - 1, x[2]])(delen(tot))) - Date.UTC(...((x) => [x[0], x[1] - 1, x[2]])(delen(van)))) / 864e5);
export function maandenTussen(van, tot) {
  const [a, b, c] = delen(van), [x, y, z] = delen(tot);
  return (x - a) * 12 + (y - b) - (z < c ? 1 : 0);
}
export const leeftijd = (geboren, op = vandaag()) => (isDatum(geboren) ? Math.floor(maandenTussen(geboren, op) / 12) : null);

/**
 * Wettelijke duur partneralimentatie (art. 1:157 BW, verzoeken vanaf 2020).
 * De termijn begint bij inschrijving van de beschikking; zonder die datum geven we alleen de duur.
 */
export function duurPartneralimentatie({ huwelijk, verzoek, inschrijving, geborenOntvanger, kinderen = [], aowDatum }) {
  if (!isDatum(huwelijk) || !isDatum(verzoek) || verzoek <= huwelijk) return null;
  const huwelijksmaanden = maandenTussen(huwelijk, verzoek);
  const start = isDatum(inschrijving) ? inschrijving : null;
  const rekenstart = start || verzoek;
  const opties = [{ regel: 'Helft van de huwelijksduur, maximaal vijf jaar', tot: plusMaanden(rekenstart, Math.min(60, Math.floor(huwelijksmaanden / 2))) }];
  const jongste = kinderen.map((k) => k.geboren).filter(isDatum).sort().pop();
  if (jongste && plusMaanden(jongste, 144) > rekenstart) opties.push({ regel: 'Tot het jongste gezamenlijke kind twaalf is', tot: plusMaanden(jongste, 144) });
  const letOp = [];
  if (huwelijksmaanden > 180) {
    if (isDatum(aowDatum) && aowDatum > verzoek && aowDatum <= plusMaanden(verzoek, 120)) opties.push({ regel: 'Huwelijk langer dan vijftien jaar en AOW binnen tien jaar', tot: aowDatum });
    if (isDatum(geborenOntvanger) && geborenOntvanger <= '1970-01-01') {
      opties.push({ regel: 'Huwelijk langer dan vijftien jaar en ontvanger geboren op of voor 1 januari 1970: tien jaar', tot: plusMaanden(rekenstart, 120) });
      if (verzoek >= '2027-01-01') letOp.push('De tienjaarsregeling voor ontvangers geboren op of voor 1 januari 1970 was tijdelijk bedoeld. Controleer bij een verzoek vanaf 2027 of deze nog geldt.');
    }
    if (!isDatum(aowDatum)) letOp.push('Het huwelijk duurde langer dan vijftien jaar. Vul de AOW-datum van de ontvanger in om die uitzondering mee te nemen.');
  }
  const beste = opties.reduce((a, b) => (b.tot > a.tot ? b : a));
  return { huwelijksmaanden, opties, ...beste, voorlopig: !start, letOp };
}

/** Verdeling bij helft-helft van het gezamenlijke vermogen. */
export function verdeling(posten) {
  const r = { totaal: 0, naar: [0, 0], open: 0, prive: [0, 0], gewaardeerd: 0 };
  for (const p of posten) {
    const netto = (Number(p.waarde) || 0) - (Number(p.schuld) || 0);
    if (p.eigendom === 'prive0' || p.eigendom === 'prive1') { r.prive[Number(p.eigendom.slice(-1))] += netto; continue; }
    r.totaal += netto;
    if (p.naar === '0' || p.naar === '1') r.naar[Number(p.naar)] += netto;
    else if (p.naar === 'helft') { r.naar[0] += netto / 2; r.naar[1] += netto / 2; }
    else r.open++;
  }
  r.helft = r.totaal / 2;
  // Positief: deze partij krijgt meer dan de helft en betaalt het verschil aan de ander.
  const verschil = Math.round((r.naar[0] - r.naar[1]) / 2 * 100) / 100;
  r.compleet = r.open === 0 && posten.length > 0;
  r.overbedeling = r.compleet && Math.abs(verschil) >= 0.01 ? { van: verschil > 0 ? 0 : 1, bedrag: Math.abs(verschil) } : null;
  return r;
}

export const euro = (n, dec = Number.isInteger(n) ? 0 : 2) => (n == null || Number.isNaN(n) ? '' : new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n).replace(/\u00a0/g, ' '));
export function datumNL(s) {
  if (!isDatum(s)) return '';
  const [j, m, d] = delen(s);
  return `${d} ${['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'][m - 1]} ${j}`;
}
