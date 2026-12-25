// No sentence of the interface is written in the code: French is only one of the 10 languages,
// and every text is in the catalogues (src/shared/i18n/locales).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = resolve(dirname(fileURLToPath(import.meta.url)), '../../src');
/** Names of equaliser presets (saved as they are, shown through the catalogues), and a word looked for in titles. */
const IDS = /'(?:Électro|Personnalisé)'|\|paroles\|/g;

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name === 'i18n' ? [] : walk(join(dir, e.name));
    return /\.(tsx?|html)$/.test(e.name) ? [join(dir, e.name)] : [];
  });

/** Comments out, line numbers kept. */
const noComments = (s) =>
  s.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(^|[^:\\])\/\/[^\n]*/g, (m, str, before) => str ?? (m.startsWith('/*') || m.startsWith('<!') ? m.replace(/[^\n]/g, '') : (before ?? '')));

// letters with accents, French quotes, and words that English and code do not have
const FRENCH =
  /[àâäçéèêëîïôöùûüœ«»]|(?<![\w.$-])(?:les?|des|une|du|est|sont|dans|avec|pour|sur|pas|votre|vous|cette|ces|aucune?|morceaux?|fichiers?|lecture|dossiers?|chargement|introuvables?|indisponibles?|erreur|glisser|ouvrir|fermer|paroles|titre|recherche)(?![\w$-])/i;

const files = walk(src);
const found = files.flatMap((file) =>
  noComments(readFileSync(file, 'utf8').replace(/\r/g, ''))
    .split('\n')
    .flatMap((line, i) => (FRENCH.test(line.replace(IDS, '')) ? [`${relative(src, file).replaceAll('\\', '/')}:${i + 1}  ${line.trim().slice(0, 140)}`] : [])),
);
for (const f of found) console.log(`FAIL  ${f}`);
console.log(`${found.length ? 'FAIL' : 'PASS'}  no French text in the code (${files.length} files)`);
process.exit(found.length ? 1 : 0);
