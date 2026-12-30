// Borgt dat de Volpa-website en het platform naast elkaar blijven bestaan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const platform = fileURLToPath(new URL('..', import.meta.url)), site = path.dirname(path.resolve(platform));
const lees = (...p) => readFileSync(path.join(...p), 'utf8');

test('De Volpa-website staat er nog, met alle pagina’s uit de sitemap', () => {
  assert.match(lees(site, 'index.html'), /<title>Volpa/, 'index.html in de hoofdmap is niet meer de homepage van Volpa');
  const paginas = [...lees(site, 'sitemap.xml').matchAll(/<loc>https:\/\/oli4vos\.github\.io\/volpa\/([^<]*)<\/loc>/g)].map((m) => decodeURI(m[1]));
  assert.ok(paginas.length > 0, 'geen pagina’s gevonden in sitemap.xml');
  const weg = paginas.filter((p) => !existsSync(path.join(site, p.split(/[?#]/)[0] || 'index.html')));
  assert.deepEqual(weg, [], 'pagina’s uit de sitemap ontbreken; zie WEBSITE-TERUGZETTEN.md');
});

test('Het platform gebruikt geen bestanden van de website', () => {
  const bestanden = ['index.html', 'app.css', ...readdirSync(path.join(platform, 'js')).map((f) => `js/${f}`)];
  const wortel = path.resolve(platform) + path.sep;
  for (const f of bestanden) {
    const verwijzingen = [...lees(platform, f).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\b(?:src|href)=)["']([^"'$]+)["']|url\(["']?([^"')$]+)["']?\)/g)].map((m) => m[1] || m[2]);
    for (const v of verwijzingen.filter((x) => !/^(https?:|data:|blob:|#|mailto:)/.test(x))) {
      const doel = path.resolve(platform, path.dirname(f), v);
      assert.ok(!v.startsWith('/') && doel.startsWith(wortel), `${f} verwijst buiten platform/: ${v}`);
    }
  }
});

test('Het platform bewaart gegevens onder een eigen naam en wist geen andere', () => {
  // Website en platform delen op GitHub Pages dezelfde browseropslag.
  assert.match(lees(platform, 'js/opslag.js'), /const S = 'scheidingsplatform:'/);
  for (const f of readdirSync(path.join(platform, 'js'))) assert.doesNotMatch(lees(platform, 'js', f), /(local|session)Storage\.clear\(/, f);
});
