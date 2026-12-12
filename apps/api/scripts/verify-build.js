import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

function checkDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) checkDirectory(path);
    else if (entry.isFile() && entry.name.endsWith('.js')) {
      // --check analiza la sintaxis sin ejecutar módulos ni leer la configuración.
      execFileSync(process.execPath, ['--check', path], { stdio: 'inherit' });
    }
  }
}

checkDirectory(source);
console.log('API: sintaxis de módulos verificada correctamente.');

