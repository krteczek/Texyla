import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

/** Veřejná kopie assetů, kterou servíruje demo z docrootu `public/`. */
const PUBLIC_ASSETS = 'public/assets';

/**
 * Zkopíruje assety knihovny do `public/assets`.
 *
 * Zdroj pravdy zůstává v `Texyla/`; kopie se nikdy needituje ručně.
 * Ve vývojovém režimu (`--watch`) se kopíruje i source mapa, produkční
 * kopie ji neobsahuje a nemá ani odkaz `sourceMappingURL`.
 */
async function copyPublicAssets({ dev }) {
  await rm(PUBLIC_ASSETS, { recursive: true, force: true });
  await mkdir(PUBLIC_ASSETS, { recursive: true });

  const bundle = await readFile('Texyla/Js/texyla.js', 'utf8');
  const publicBundle = dev
    ? bundle
    : bundle.replace(/\n\/\/# sourceMappingURL=[^\n]*\n?$/, '\n');

  await writeFile(`${PUBLIC_ASSETS}/texyla.js`, publicBundle);

  if (dev) {
    await cp('Texyla/Js/texyla.js.map', `${PUBLIC_ASSETS}/texyla.js.map`);
  }

  await cp('Texyla/themes', `${PUBLIC_ASSETS}/themes`, { recursive: true });
  await cp('Texyla/texyla.png', `${PUBLIC_ASSETS}/texyla.png`);
}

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
  const copyOnEnd = {
    name: 'copy-public-assets',
    setup(build) {
      build.onEnd(async (result) => {
        if (result.errors.length === 0) {
          await copyPublicAssets({ dev: true });
        }
      });
    }
  };

  const ctx = await esbuild.context({
    ...options,
    plugins: [...options.plugins, copyOnEnd]
  });
  await ctx.watch();
  console.log('👀 Sleduji změny… (Ctrl+C pro ukončení)');
} else {
  await esbuild.build(options);
  await copyPublicAssets({ dev: false });
  console.log('✅ Build hotov: Texyla/Js/texyla.js + public/assets/');
}