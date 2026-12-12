import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { requireAllowedOrigin } from './csrf.js';
import { createMvpRouter } from './mvp.js';
import { createChatRouter } from './chat.js';
import { createTeacherRouter } from './teacher.js';

export function createApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.ALLOWED_ORIGINS, credentials: true }));
  app.use(requireAllowedOrigin(env.ALLOWED_ORIGINS));
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_request, response) => {
    response.json({
      status: 'ok',
      service: 'bioquimica-nutricional-api',
      phase: 2,
    });
  });

  app.use('/api', createMvpRouter(options));
  app.use('/api/teacher', createTeacherRouter());
  app.use('/api', createChatRouter(options));

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Recurso no encontrado' });
  });

  app.use((error, request, response, _next) => {
    // Solo metadatos de diagnóstico. Los mensajes, stacks y URLs pueden
    // contener credenciales, parámetros de consulta o datos personales.
    const safeToken = (value) => typeof value === 'string' && /^[A-Za-z0-9_]{1,64}$/.test(value)
      ? value : 'unknown';
    const route = typeof request.route?.path === 'string' ? request.route.path : 'unmatched';
    console.error('Error interno del servidor', {
      name: safeToken(error?.name),
      code: safeToken(error?.code),
      method: safeToken(request.method),
      route,
      databaseUrlPresent: Boolean(env.DATABASE_URL),
      databaseSslFlag: env.DATABASE_SSL,
    });
    response.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

const app = createApp();

export default app;
