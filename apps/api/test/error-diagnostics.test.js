import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const appUrl = new URL('../src/app.js', import.meta.url).href;

test('los fallos internos registran metadatos seguros y mantienen el HTTP genérico sin base de datos', () => {
  const childEnv = {
    ...process.env,
    NODE_ENV: 'production',
    JWT_SECRET: 'diagnostic-test-secret-only-0123456789abcdef',
    WEB_ORIGIN: 'https://frontend.example.invalid',
    DATABASE_SSL: 'false',
  };
  delete childEnv.DATABASE_URL;
  delete childEnv.WEB_ORIGINS;
  delete childEnv.SUPABASE_URL;
  delete childEnv.SUPABASE_SERVICE_ROLE_KEY;

  const script = `
    import assert from 'node:assert/strict';
    const { createApp } = await import(process.argv[1]);
    const { pool } = await import(new URL('./db.js', process.argv[1]).href);
    const { env } = await import(new URL('./config/env.js', process.argv[1]).href);
    const logs = [];
    console.error = (...args) => logs.push(args);
    const server = createApp().listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    try {
      const courses = await fetch(base + '/courses?email=private@example.test');
      assert.equal(courses.status, 500);
      assert.deepEqual(await courses.json(), { error: 'Error interno del servidor' });

      const login = await fetch(base + '/auth/login', {
        method: 'POST',
        headers: { Origin: 'https://frontend.example.invalid', 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'private@example.test', password: 'private-password' }),
      });
      assert.equal(login.status, 500);
      assert.deepEqual(await login.json(), { error: 'Error interno del servidor' });

      // Sustituye el método del pool dentro de este proceso aislado: no se abre
      // ninguna conexión y se comprueba que un SQLSTATE útil llega al log.
      env.DATABASE_URL = 'postgresql://example.invalid/unused';
      pool.query = async () => {
        throw Object.assign(new Error('private-password'), { name: 'DatabaseError', code: '42P01' });
      };
      const sqlError = await fetch(base + '/courses');
      assert.equal(sqlError.status, 500);
      assert.deepEqual(await sqlError.json(), { error: 'Error interno del servidor' });

      assert.deepEqual(logs, [
        ['Error interno del servidor', { name: 'Error', code: 'unknown', method: 'GET', route: '/courses', databaseUrlPresent: false, databaseSslFlag: false }],
        ['Error interno del servidor', { name: 'Error', code: 'unknown', method: 'POST', route: '/auth/login', databaseUrlPresent: false, databaseSslFlag: false }],
        ['Error interno del servidor', { name: 'DatabaseError', code: '42P01', method: 'GET', route: '/courses', databaseUrlPresent: true, databaseSslFlag: false }],
      ]);
      const serialized = JSON.stringify(logs);
      assert.doesNotMatch(serialized, /private@example|private-password|DATABASE_URL|postgresql:/);
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script, appUrl], {
    env: childEnv, encoding: 'utf8', timeout: 10000,
  });
  assert.equal(result.status, 0, result.stderr);
});
