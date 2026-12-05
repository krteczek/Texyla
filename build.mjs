import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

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