import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: ['Texyla/Js/index.ts'],
  bundle: true,
  format: 'iife',
  globalName: '__texyla_bundle__',
  outfile: 'Texyla/Js/texyla.js',
  target: 'es2020',
  sourcemap: true,
  minify: false,
  banner: {
    js: '/* Texyla — nová JavaScriptová část. Build: ' + new Date().toISOString() + ' */'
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