import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

/**
 * Kontrola veřejného docrootu.
 *
 * Ověřuje, že build vytvořil kompletní `public/assets/` (všechna témata
 * včetně ikon), že produkční bundle neobsahuje odkaz na source mapu
 * a že v docrootu neleží žádné PHP kromě dvou povolených vstupů.
 */

const failures = [];

async function files(root, base = root) {
  const out = [];

  for (const entry of await readdir(root, { withFileTypes: true })) {
    const full = join(root, entry.name);

    if (entry.isDirectory()) {
      out.push(...(await files(full, base)));
    } else {
      out.push(relative(base, full).replaceAll('\\', '/'));
    }
  }

  return out.sort();
}

try {
  const sourceThemes = await files('Texyla/themes');
  const publicThemes = await files('public/assets/themes');

  for (const file of sourceThemes) {
    if (!publicThemes.includes(file)) {
      failures.push(`chybí public/assets/themes/${file}`);
    }
  }

  for (const file of publicThemes) {
    if (!sourceThemes.includes(file)) {
      failures.push(`v public/assets/themes přebývá ${file}`);
    }
  }
} catch (err) {
  failures.push(`témata nejdou porovnat: ${err.message}`);
}

try {
  const bundle = await readFile('public/assets/texyla.js', 'utf8');

  if (!bundle.includes('window.Texyla')) {
    failures.push('public/assets/texyla.js nevypadá jako bundle Texyly');
  }

  if (bundle.includes('sourceMappingURL')) {
    failures.push('public/assets/texyla.js obsahuje odkaz na source mapu');
  }
} catch (err) {
  failures.push(`public/assets/texyla.js nejde přečíst: ${err.message}`);
}

try {
  await readFile('public/assets/texyla.png');
} catch {
  failures.push('chybí public/assets/texyla.png');
}

try {
  const publicPhp = (await files('public')).filter(
    (file) => file.endsWith('.php') && file !== 'index.php' && file !== 'endpoint.php'
  );

  for (const file of publicPhp) {
    failures.push(`v docrootu je neočekávané PHP: public/${file}`);
  }
} catch (err) {
  failures.push(`public/ nejde přečíst: ${err.message}`);
}

for (const entry of ['public/index.php', 'public/endpoint.php']) {
  try {
    await readFile(entry);
  } catch {
    failures.push(`chybí ${entry}`);
  }
}

if (failures.length > 0) {
  console.error('Kontrola veřejných assetů selhala:');

  for (const failure of failures) {
    console.error('  ' + failure);
  }

  process.exit(1);
}

console.log('Veřejné assety jsou kompletní a docroot obsahuje jen povolené PHP.');
