import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { answerEnvironmentalQuestion } from './openaiService.js';
import { validateChatPayload } from './validation.js';

const environmentalDataHosts = [
  'https://api.open-meteo.com',
  'https://air-quality-api.open-meteo.com',
  'https://archive-api.open-meteo.com',
  'https://geocoding-api.open-meteo.com',
  'https://nominatim.openstreetmap.org',
  'https://overpass-api.de',
  'https://overpass.kumi.systems',
  'https://overpass.private.coffee',
  'https://rest.isric.org',
  'https://api.gbif.org'
];

export function createApp({ assistant = answerEnvironmentalQuestion } = {}) {
  const app = express();
  app.disable('x-powered-by');
  const trustProxyHops = process.env.TRUST_PROXY_HOPS?.trim();
  if (trustProxyHops) {
    const hops = Number(trustProxyHops);
    if (!Number.isInteger(hops) || hops < 1 || hops > 5) {
      throw new Error('TRUST_PROXY_HOPS must be an integer from 1 to 5.');
    }
    app.set('trust proxy', hops);
  }
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://server.arcgisonline.com',
          'https://services.arcgisonline.com',
          'https://elevation3d.arcgis.com'
        ],
        connectSrc: [
          "'self'",
          ...environmentalDataHosts,
          'https://services.arcgisonline.com',
          'https://elevation3d.arcgis.com'
        ],
        workerSrc: ["'self'", 'blob:'],
        frameSrc: ['https://www.openstreetmap.org'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"]
      }
    },
    crossOriginEmbedderPolicy: false
  }));
  app.use(express.json({ limit: '48kb', strict: true }));

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.post(
    '/api/ai/chat',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 20,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Too many assistant requests. Please wait before trying again.' }
    }),
    async (request, response, next) => {
      let payload;
      try {
        payload = validateChatPayload(request.body);
      } catch (error) {
        response.status(400).json({ error: error.message });
        return;
      }

      const controller = new AbortController();
      request.on('aborted', () => controller.abort());
      response.on('close', () => {
        if (!response.writableEnded) controller.abort();
      });
      try {
        const result = await assistant(payload, { signal: controller.signal });
        response.json(result);
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error.status === 503) {
          response.status(503).json({ error: error.message });
          return;
        }
        console.error('Environmental assistant request failed:', error.message);
        next(error);
      }
    }
  );

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'API route not found.' });
  });

  app.use(express.static('dist', { index: false, maxAge: '1h' }));
  app.get('*', (_request, response, next) => {
    response.sendFile('index.html', { root: 'dist' }, (error) => {
      if (error) next(error);
    });
  });

  app.use((error, _request, response, _next) => {
    if (response.headersSent) return;
    if (error.type === 'entity.too.large') {
      response.status(413).json({ error: 'Request body is too large.' });
      return;
    }
    if (error instanceof SyntaxError && 'body' in error) {
      response.status(400).json({ error: 'Request body must be valid JSON.' });
      return;
    }
    response.status(error.status && error.status < 500 ? error.status : 502).json({
      error: 'The environmental assistant is temporarily unavailable.'
    });
  });

  return app;
}
