// Verify vectorization against known examples from DETECTION_RULES.md
import { vectorize } from '../src/vectorize';

const SCALE = 10000;

const example1 = {
  id: 'tx-1329056812',
  transaction: { amount: 41.12, installments: 2, requested_at: '2026-03-11T18:45:53Z' },
  customer: { avg_amount: 82.24, tx_count_24h: 3, known_merchants: ['MERC-003', 'MERC-016'] },
  merchant: { id: 'MERC-016', mcc: '5411', avg_amount: 60.25 },
  terminal: { is_online: false, card_present: true, km_from_home: 29.23 },
  last_transaction: null,
};

// Expected: [0.0041, 0.1667, 0.05, 0.7826, 0.3333, -1, -1, 0.0292, 0.15, 0, 1, 0, 0.15, 0.006]
const expected1 = [0.0041, 0.1667, 0.05, 0.7826, 0.3333, -1, -1, 0.0292, 0.15, 0, 1, 0, 0.15, 0.006];

const v1 = vectorize(example1);
console.log('Example 1 (legit tx, last_tx=null):');
console.log('Expected:', expected1.map(x => x.toFixed(4)));
console.log('Got:     ', Array.from(v1).map(x => (x / SCALE).toFixed(4)));

const tol = 0.001;
let ok = true;
for (let i = 0; i < 14; i++) {
  const got = v1[i]! / SCALE;
  const exp = expected1[i]!;
  if (Math.abs(got - exp) > tol) {
    console.error(`  MISMATCH at dim ${i}: expected ${exp}, got ${got}`);
    ok = false;
  }
}
if (ok) console.log('  ✓ PASS\n');

const example2 = {
  id: 'tx-3330991687',
  transaction: { amount: 9505.97, installments: 10, requested_at: '2026-03-14T05:15:12Z' },
  customer: { avg_amount: 81.28, tx_count_24h: 20, known_merchants: ['MERC-008', 'MERC-007', 'MERC-005'] },
  merchant: { id: 'MERC-068', mcc: '7802', avg_amount: 54.86 },
  terminal: { is_online: false, card_present: true, km_from_home: 952.27 },
  last_transaction: null,
};

// Expected: [0.9506, 0.8333, 1.0, 0.2174, 0.8333, -1, -1, 0.9523, 1.0, 0, 1, 1, 0.75, 0.0055]
const expected2 = [0.9506, 0.8333, 1.0, 0.2174, 0.8333, -1, -1, 0.9523, 1.0, 0, 1, 1, 0.75, 0.0055];

const v2 = vectorize(example2);
console.log('Example 2 (fraud tx, last_tx=null):');
console.log('Expected:', expected2.map(x => x.toFixed(4)));
console.log('Got:     ', Array.from(v2).map(x => (x / SCALE).toFixed(4)));

let ok2 = true;
for (let i = 0; i < 14; i++) {
  const got = v2[i]! / SCALE;
  const exp = expected2[i]!;
  if (Math.abs(got - exp) > tol) {
    console.error(`  MISMATCH at dim ${i}: expected ${exp}, got ${got}`);
    ok2 = false;
  }
}
if (ok2) console.log('  ✓ PASS\n');
