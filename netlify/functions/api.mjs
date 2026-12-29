import serverless from 'serverless-http';
import { createApp } from '../../apps/api/dist/app.js';

let cachedHandler = null;
let initError = null;

try {
  const app = createApp();
  cachedHandler = serverless(app, {
    binary: [
      'application/zip',
      'application/pdf',
      'application/octet-stream',
      'image/*',
      'font/*',
    ],
    request(req) {
      if (typeof req.url === 'string') {
        if (req.url.startsWith('/.netlify/functions/api')) {
          const rest = req.url.slice('/.netlify/functions/api'.length);
          req.url = `/api${rest.startsWith('/') ? rest : `/${rest}`}`;
        } else if (!req.url.startsWith('/api')) {
          req.url = `/api${req.url.startsWith('/') ? req.url : `/${req.url}`}`;
        }
      }
    },
  });
} catch (err) {
  initError = err;
}

export async function handler(event, context) {
  context.callbackWaitsForEmptyEventLoop = false;
  if (initError) {
    console.error('[Function Init Error]', initError);
    return {
      statusCode: 500,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ok: false,
        error: {
          code: 'FUNCTION_INIT_ERROR',
          message: String(initError?.message ?? initError),
        },
      }),
    };
  }
  return cachedHandler(event, context);
}
