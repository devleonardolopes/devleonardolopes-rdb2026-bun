import { loadDataStore } from './data';
import { vectorize } from './vectorize';
import { ivfKNN } from './knn';
import { M, metricsReport } from './metrics';
import type { DataStore, TransactionPayload, FraudResponse } from './types';

const PORT = parseInt(process.env.PORT ?? '3000');
const C_PROBES = parseInt(process.env.C_PROBES ?? '10'); // number of IVF clusters to probe

let store: DataStore | null = null;
let ready = false;

Bun.serve({
  port: PORT,
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/ready') {
      return ready
        ? new Response('OK', { status: 200 })
        : new Response('Loading', { status: 503 });
    }

    if (req.method === 'GET' && url.pathname === '/metrics') {
      return Response.json(metricsReport());
    }

    if (req.method === 'POST' && url.pathname === '/fraud-score') {
      if (!store) {
        return Response.json({ approved: true, fraud_score: 0 }, { status: 503 });
      }
      const tTotal = performance.now();
      try {
        const tParse = performance.now();
        const payload = await req.json() as TransactionPayload;
        M.parse.record((performance.now() - tParse) * 1000);

        const tVec = performance.now();
        const vec = vectorize(payload);
        M.vectorize.record((performance.now() - tVec) * 1000);

        const fraud_score = ivfKNN(vec, store, C_PROBES);
        M.total.record((performance.now() - tTotal) * 1000);

        const approved = fraud_score < 0.6;
        return Response.json({ approved, fraud_score } satisfies FraudResponse);
      } catch {
        M.total.record((performance.now() - tTotal) * 1000);
        return Response.json({ approved: true, fraud_score: 0 } satisfies FraudResponse);
      }
    }

    return new Response('Not Found', { status: 404 });
  },
});

console.log(`[server] Listening on port ${PORT}`);

// Load data after server is up (so /ready returns 503 until done)
loadDataStore().then((s) => {
  store = s;
  ready = true;
  console.log('[server] Ready to serve requests');
}).catch((err) => {
  console.error('[server] Failed to load data store:', err);
  process.exit(1);
});
