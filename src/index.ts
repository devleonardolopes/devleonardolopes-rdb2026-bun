import { loadDataStore } from './data';
import { vectorize } from './vectorize';
import { ivfKNN } from './knn';
import { M, metricsReport } from './metrics';
import type { DataStore, TransactionPayload } from './types';

const PORT = parseInt(process.env.PORT ?? '9999');
const C_PROBES = parseInt(process.env.C_PROBES ?? '5');
const WARMUP_ITERATIONS = parseInt(process.env.WARMUP ?? '1000');

const JSON_HEADERS = { 'content-type': 'application/json' } as const;

const RESPONSE_BODIES: Uint8Array[] = (() => {
  const encoder = new TextEncoder();
  const arr: Uint8Array[] = new Array(6);
  for (let i = 0; i <= 5; i++) {
    const fraud_score = i / 5;
    const approved = fraud_score < 0.6;
    arr[i] = encoder.encode(JSON.stringify({ approved, fraud_score }));
  }
  return arr;
})();

const FALLBACK_BODY = RESPONSE_BODIES[0]!;

const READY_OK = new Response('OK', { status: 200 });
const NOT_FOUND = new Response('Not Found', { status: 404 });

function makeWarmupSamples(): TransactionPayload[] {
  const mccs = ['5411', '5812', '7995', '4511', '9999', '5944', '7801', '5311'];
  const samples: TransactionPayload[] = [];

  for (let i = 0; i < 50; i++) {
    const hasLastTx = i % 4 !== 0;
    const zeroAvg   = i % 17 === 0;
    const knownM    = i % 3 === 0;
    const month = String((i % 12) + 1).padStart(2, '0');
    const day   = String((i % 28) + 1).padStart(2, '0');
    const hour  = String(i % 24).padStart(2, '0');
    const min   = String((i * 7) % 60).padStart(2, '0');

    samples.push({
      id: `warm-${i}`,
      transaction: {
        amount: 10 + i * 173,
        installments: (i % 12) + 1,
        requested_at: `2024-${month}-${day}T${hour}:${min}:00Z`,
      },
      customer: {
        avg_amount: zeroAvg ? 0 : 50 + i * 31,
        tx_count_24h: i % 22,
        known_merchants: knownM ? [`m${i % 7}`, `m${(i + 1) % 7}`] : [],
      },
      merchant: {
        id: `m${i % 7}`,
        mcc: mccs[i % mccs.length]!,
        avg_amount: 100 + i * 19,
      },
      terminal: {
        is_online: i % 2 === 0,
        card_present: i % 3 === 0,
        km_from_home: (i * 13) % 1200,
      },
      last_transaction: hasLastTx
        ? {
            timestamp: `2024-${month}-${day}T${String((i * 3) % 24).padStart(2, '0')}:00:00Z`,
            km_from_current: (i * 11) % 1100,
          }
        : null,
    });
  }
  return samples;
}

function warmup(store: DataStore, iterations: number): void {
  const samples = makeWarmupSamples();
  let sink = 0;
  for (let i = 0; i < iterations; i++) {
    const vec = vectorize(samples[i % samples.length]!);
    sink += ivfKNN(vec, store, C_PROBES);
  }
  if (sink === -1) console.log('unreachable');
}

console.log('[server] Loading data store...');
const tLoad = performance.now();
const store = await loadDataStore();
console.log(`[server] Data loaded in ${(performance.now() - tLoad).toFixed(0)}ms`);

console.log(`[server] Warming up (${WARMUP_ITERATIONS} iterations)...`);
const tWarm = performance.now();
warmup(store, WARMUP_ITERATIONS);
console.log(`[server] Warmup done in ${(performance.now() - tWarm).toFixed(0)}ms`);

async function handleFraudScore(req: Request): Promise<Response> {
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

    const idx = Math.round(fraud_score * 5);
    return new Response(RESPONSE_BODIES[idx]!, { status: 200, headers: JSON_HEADERS });
  } catch {
    M.total.record((performance.now() - tTotal) * 1000);
    return new Response(FALLBACK_BODY, { status: 200, headers: JSON_HEADERS });
  }
}

Bun.serve({
  port: PORT,
  fetch(req: Request): Response | Promise<Response> {
    const url = new URL(req.url);

    if (req.method === 'POST' && url.pathname === '/fraud-score') {
      return handleFraudScore(req);
    }

    if (req.method === 'GET') {
      if (url.pathname === '/ready')   return READY_OK;
      if (url.pathname === '/metrics') return Response.json(metricsReport());
    }

    return NOT_FOUND;
  },
});

console.log(`[server] Listening on port ${PORT}`);