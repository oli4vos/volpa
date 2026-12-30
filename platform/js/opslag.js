// Eén ingang voor opslag en AI, met twee omgevingen:
// 'claude'  de klikbare versie op claude.ai, privé per persoon
// 'proef'   losse pagina zonder server: opslag in deze browser, geen AI
import { SYSTEEM } from './ai.js';

export class Fout extends Error { constructor(m, code) { super(m); this.code = code; } }
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/build';

function opslaanAlsBestand(naam, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = naam; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const AIFOUT = {
  not_granted: 'Je hebt de assistent geen toegang gegeven. Ververs de pagina om het opnieuw te proberen.', sampling_disabled: 'De assistent is voor dit account niet beschikbaar.',
  rate_limited: 'Je hebt de assistent even te veel gevraagd. Probeer het over een paar minuten opnieuw.', refused: 'De assistent kan deze vraag niet beantwoorden. Formuleer de vraag anders.',
  prompt_too_large: 'Dit is te veel tekst in één keer. Controleer een korter stuk.', session_expired: 'Log opnieuw in bij Claude.', invalid_json: 'Het antwoord was niet compleet. Probeer het nog eens.', cancelled: 'Gestopt.',
};
const aiFout = (e) => new Fout(AIFOUT[e?.code] || 'De assistent is nu niet bereikbaar. Probeer het zo nog eens.', e?.code === 'cancelled' ? 'stop' : 'ai');

async function claudeOmgeving() {
  const [db, user, sample, downloads] = await Promise.all(['db', 'user', 'sample', 'downloads'].map((n) => window.claude.use(n).catch(() => null)));
  const id = db && user ? await Promise.resolve(user.id()).catch(() => null) : null;
  if (!id) return { ...proef(), soort: 'claude', ai: !!sample, ...aiVan(sample), ...downloadVan(downloads) };
  const map = db.collection(`data/users/${id}`);
  return {
    soort: 'claude', pdf: PDFJS, ai: !!sample, ...aiVan(sample), ...downloadVan(downloads),
    lijst: async () => (await map.get()).docs.map((x) => JSON.parse(JSON.stringify(x.data()))),
    bewaar: async (d) => { await db.doc(`data/users/${id}/${d.id}`).set(d); },
    verwijder: (x) => db.doc(`data/users/${id}/${x}`).delete(),
  };
}
const aiVan = (sample) => ({
  async vraag(berichten, { opTekst, signal } = {}) {
    try { const r = await sample([{ role: 'user', content: SYSTEEM }, ...berichten], { cache: false, signal, onText: ({ text }) => opTekst?.(text) }); return r.text + (r.truncated ? '\n\n(Het antwoord is afgebroken omdat het te lang werd.)' : ''); } catch (e) { throw aiFout(e); }
  },
  async json(berichten, { signal } = {}) { try { return await sample.json([{ role: 'user', content: SYSTEEM }, ...berichten], { cache: false, signal }); } catch (e) { throw aiFout(e); } },
});
const downloadVan = (dl) => ({ download: dl ? async (filename, data) => { try { await dl.save({ filename, data }); } catch (e) { if (e?.code !== 'declined') throw new Fout('Opslaan als Word lukt hier niet. Kopieer de tekst.', 'dl'); } } : null });

function proef() {
  const S = 'scheidingsplatform:';
  return {
    soort: 'proef', pdf: PDFJS, ai: false, download: opslaanAlsBestand,
    lijst: async () => { try { return Object.keys(localStorage).filter((k) => k.startsWith(S)).map((k) => JSON.parse(localStorage[k])); } catch { return []; } },
    bewaar: async (d) => { try { localStorage[S + d.id] = JSON.stringify(d); } catch { throw new Fout('Opslaan in deze browser lukt niet.', 'net'); } },
    verwijder: async (id) => { try { delete localStorage[S + id]; } catch { /* geen opslag */ } },
  };
}

export const start = async () => (window.claude?.use ? claudeOmgeving() : proef());
