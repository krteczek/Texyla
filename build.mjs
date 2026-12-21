import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

/**
 * Public files (JS, themes, endpoint) are not copied into `public/texyla/`
 * by the build, but by the `php bin/texyla publish` command – the same one
 * clients use. In development mode (`--watch`) it runs after every build.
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
 * The source map embeds sources verbatim (`sourcesContent`), so the line endings
 * from the working tree would end up in it – CRLF on Windows, LF on CI. The same
 * commit would then produce a different map and CI would report a difference. The
 * plugin therefore loads the files itself and passes them to esbuild with LF.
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
  // Without globalName: the IIFE only runs and leaves no global
  // variable behind. The library's only global is window.Texyla.
  outfile: 'Texyla/Js/texyla.js',
  target: 'es2020',
  sourcemap: true,
  plugins: [normalizeLineEndings],
  minify: false,
  banner: {
    // Static banner – the build must be reproducible so that CI can
    // detect a difference between the sources and the committed bundle.
    js: '/* Texyla – generated from Texyla/Js/*.ts, do not edit manually. */'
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