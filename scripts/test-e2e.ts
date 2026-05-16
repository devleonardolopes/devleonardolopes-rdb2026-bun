import { loadDataStore } from '../src/data';
import { vectorize } from '../src/vectorize';
import { ivfKNN } from '../src/knn';

console.log('[e2e] Loading data store...');
const store = await loadDataStore();
console.log('[e2e] Ready.\n');

const examples = [
  {
    name: 'Legit tx (null last_tx)',
    expected: true,
    payload: {
      id: 'tx-1329056812',
      transaction: { amount: 41.12, installments: 2, requested_at: '2026-03-11T18:45:53Z' },
      customer: { avg_amount: 82.24, tx_count_24h: 3, known_merchants: ['MERC-003', 'MERC-016'] },
      merchant: { id: 'MERC-016', mcc: '5411', avg_amount: 60.25 },
      terminal: { is_online: false, card_present: true, km_from_home: 29.23 },
      last_transaction: null,
    },
  },
  {
    name: 'Fraud tx (null last_tx)',
    expected: false,
    payload: {
      id: 'tx-3330991687',
      transaction: { amount: 9505.97, installments: 10, requested_at: '2026-03-14T05:15:12Z' },
      customer: { avg_amount: 81.28, tx_count_24h: 20, known_merchants: ['MERC-008', 'MERC-007', 'MERC-005'] },
      merchant: { id: 'MERC-068', mcc: '7802', avg_amount: 54.86 },
      terminal: { is_online: false, card_present: true, km_from_home: 952.27 },
      last_transaction: null,
    },
  },
];

for (const ex of examples) {
  const vec = vectorize(ex.payload);
  // Warmup
  for (let i = 0; i < 5; i++) ivfKNN(vec, store, 10);

  const t = performance.now();
  const score = ivfKNN(vec, store, 10);
  const elapsed = (performance.now() - t).toFixed(3);
  const approved = score < 0.6;
  const ok = approved === ex.expected;
  console.log(`${ok ? '✓' : '✗'} ${ex.name}: score=${score.toFixed(2)} approved=${approved} time=${elapsed}ms`);
}

// Benchmark
console.log('\n[benchmark] Warming up JIT (1000 queries)...');
const bVec = vectorize(examples[0]!.payload);
for (let i = 0; i < 1000; i++) ivfKNN(bVec, store, 10);

for (const C of [3, 5, 8, 10, 15]) {
  const N = 2000;
  const t = performance.now();
  for (let i = 0; i < N; i++) ivfKNN(bVec, store, C);
  const ms = performance.now() - t;
  console.log(`C_PROBES=${C}: ${N} queries in ${ms.toFixed(0)}ms = ${(ms/N).toFixed(3)}ms/q = ${((N/ms)*1000).toFixed(0)} qps`);
}
