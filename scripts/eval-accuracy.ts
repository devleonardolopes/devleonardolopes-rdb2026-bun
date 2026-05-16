// Evaluate accuracy against the official test dataset
import { loadDataStore } from '../src/data';
import { vectorize } from '../src/vectorize';
import { ivfKNN } from '../src/knn';

const TEST_DATA_PATH = `${import.meta.dir}/../../rinha-de-backend-2026/test/test-data.json`;

console.log('[eval] Loading data store...');
const store = await loadDataStore();

console.log('[eval] Loading test data...');
const testFile = await Bun.file(TEST_DATA_PATH).json() as {
  entries: Array<{ request: unknown; expected_approved: boolean }>;
  stats: unknown;
};
const entries = testFile.entries;
console.log(`[eval] Testing ${entries.length} entries...\n`);

for (const C of [3, 5, 8, 10]) {
  let tp = 0, tn = 0, fp = 0, fn = 0;

  for (const entry of entries) {
    const vec = vectorize(entry.request as Parameters<typeof vectorize>[0]);
    const score = ivfKNN(vec, store, C);
    const approved = score < 0.6;
    const expected = entry.expected_approved;

    if (approved && expected) tn++;        // legit → approved ✓
    else if (!approved && !expected) tp++; // fraud → denied ✓
    else if (approved && !expected) fn++;  // fraud → approved ✗ (missed fraud)
    else fp++;                             // legit → denied ✗ (false block)
  }

  const N = entries.length;
  const E = fp * 1 + fn * 3;
  const failures = fp + fn;
  const failure_rate = (failures / N * 100).toFixed(2);
  const epsilon = E / N;
  const detection_score = 1000 * Math.log10(1 / Math.max(epsilon, 0.001)) - 300 * Math.log10(1 + E);

  console.log(`C_PROBES=${C}: TP=${tp} TN=${tn} FP=${fp} FN=${fn}`);
  console.log(`  failure_rate=${failure_rate}% E=${E} ε=${epsilon.toFixed(4)}`);
  console.log(`  detection_score=${detection_score.toFixed(1)}\n`);
}
