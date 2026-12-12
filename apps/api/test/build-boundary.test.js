import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('../scripts/verify-build.js', import.meta.url));
const envModule = new URL('../src/config/env.js', import.meta.url).href;

test('el build analiza sintaxis sin validar ni conectar una URL remota en development o test', () => {
  for (const mode of ['development', 'test']) {
    const childEnv = {
      ...process.env,
      NODE_ENV: mode,
      VERCEL_ENV: 'preview',
      DATABASE_URL: 'postgresql://postgres:unused@example.invalid:5432/postgres',
    };
    const result = spawnSync(process.execPath, [script], {
      env: childEnv,
      encoding: 'utf8',
      timeout: 10000,
    });
    assert.equal(result.status, 0, `${mode}: ${result.stderr}`);
    assert.match(result.stdout, /sintaxis de módulos verificada/);

    const runtime = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(envModule)})`], {
      env: childEnv,
      encoding: 'utf8',
      timeout: 10000,
    });
    assert.notEqual(runtime.status, 0, `${mode}: una ejecución real no debe aceptar la URL remota`);
  }
});
