import { lstat, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

/**
 * Check of the public docroot `public/`.
 *
 * Texyla's public files are created by the `php bin/texyla publish` command only
 * in the `public/texyla/` directory. This check makes sure nothing from the old
 * layout (`public/index.php`, `public/endpoint.php`, `public/assets/`) remains
 * in the docroot and that there is no PHP there other than the demo, its
 * admin-profile demo endpoint and the published endpoint. The demo files
 * are excluded from the Composer package via export-ignore.
 */

const ALLOWED_PHP = new Set([
  'texyla/index.php',
  'texyla/demo-admin-endpoint.php',
  'texyla/texyla-endpoint.php',
]);
const LEGACY = ['index.php', 'endpoint.php', 'assets'];

const failures = [];

async function files(root, base = root) {
  const out = [];

  for (const entry of await readdir(root, { withFileTypes: true })) {
    const full = join(root, entry.name);

    if (entry.isSymbolicLink()) {
      failures.push(
        `v docrootu je symbolický odkaz: ${relative(base, full).replaceAll('\\', '/')}`,
      );
    } else if (entry.isDirectory()) {
      out.push(...(await files(full, base)));
    } else {
      out.push(relative(base, full).replaceAll('\\', '/'));
    }
  }

  return out.sort();
}

try {
  if ((await lstat('public')).isSymbolicLink()) {
    failures.push('public/ je symbolický odkaz');
  }

  const top = (await readdir('public')).sort();

  for (const name of top) {
    if (LEGACY.includes(name)) {
      failures.push(`v docrootu zůstalo staré uspořádání: public/${name}`);
    } else if (name !== 'texyla') {
      failures.push(`v docrootu je neočekávaná položka: public/${name}`);
    }
  }

  for (const file of await files('public')) {
    if (file.endsWith('.php') && !ALLOWED_PHP.has(file)) {
      failures.push(`v docrootu je neočekávané PHP: public/${file}`);
    }
  }
} catch (err) {
  failures.push(`public/ nejde přečíst: ${err.message}`);
}

if (failures.length > 0) {
  console.error('Kontrola docrootu selhala:');

  for (const failure of failures) {
    console.error('  ' + failure);
  }

  process.exit(1);
}

console.log('Docroot obsahuje jen public/texyla/ a povolené PHP.');
