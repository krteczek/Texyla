import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

/**
 * Veřejné soubory (JS, motivy, endpoint) do `public/texyla/` nekopíruje build,
 * ale příkaz `php bin/texyla publish` – stejný, který používají klienti.
 * Ve vývojovém režimu (`--watch`) se spustí po každém sestavení.
 */
function publishDemo() {
  return new Promise((resolve) => {
    execFile('php', ['bin/texyla', 'publish'], (error, stdout, stderr) => {
      if (error) {
        console.warn(
          `⚠️  Publikace dema se nepovedla (je PHP v PATH?): ${stderr || error.message}`
        );
      } else {
        console.log(stdout.trim().split('\n').at(-1));
      }

      resolve();
    });
  });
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
  const publishOnEnd = {
    name: 'publish-demo',
    setup(build) {
      build.onEnd(async (result) => {
        if (result.errors.length === 0) {
          await publishDemo();
        }
      });
    }
  };

  const ctx = await esbuild.context({
    ...options,
    plugins: [...options.plugins, publishOnEnd]
  });
  await ctx.watch();
  console.log('👀 Sleduji změny… (Ctrl+C pro ukončení)');
} else {
  await esbuild.build(options);
  console.log('✅ Build hotov: Texyla/Js/texyla.js (demo: php bin/texyla publish)');
}