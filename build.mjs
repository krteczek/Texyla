import { readFile } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

/**
 * Source mapa vkládá zdroje doslova (`sourcesContent`), takže by se do ní
 * dostaly konce řádků z pracovního stromu – na Windows CRLF, na CI LF.
 * Stejný commit by pak vyrobil jinou mapu a CI by hlásilo rozdíl.
 * Plugin proto soubory načítá sám a esbuildu je předá s LF.
 */
const normalizeLineEndings = {
  name: 'normalize-line-endings',
  setup(build) {
    build.onLoad({ filter: /\.(ts|json)$/ }, async (args) => ({
      contents: (await readFile(args.path, 'utf8')).replace(/\r\n/g, '\n'),
      loader: args.path.endsWith('.json') ? 'json' : 'ts'
    }));
  }
};

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: ['Texyla/Js/index.ts'],
  bundle: true,
  format: 'iife',
  // Bez globalName: IIFE se jen spustí a nezanechá žádnou globální
  // proměnnou. Jediným globálem knihovny je window.Texyla.
  outfile: 'Texyla/Js/texyla.js',
  target: 'es2020',
  sourcemap: true,
  plugins: [normalizeLineEndings],
  minify: false,
  banner: {
    // Statický banner – build musí být reprodukovatelný, aby CI poznalo
    // rozdíl mezi zdroji a commitnutým balíčkem.
    js: '/* Texyla – generováno z Texyla/Js/*.ts, neupravujte ručně. */'
  }
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('👀 Sleduji změny… (Ctrl+C pro ukončení)');
} else {
  await esbuild.build(options);
  console.log('✅ Build hotov: Texyla/Js/texyla.js');
}