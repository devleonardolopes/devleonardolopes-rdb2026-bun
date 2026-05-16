// Build-time script: converts references.json.gz → resources/references.bin
// Binary format: [Uint32 count][Int16 vectors count*14][Uint8 labels count]
// Run with: bun scripts/preprocess.ts

import { gunzipSync } from 'bun';

const DIMS = 14;
const SCALE = 10000;
const INPUT = `${import.meta.dir}/../resources/references.json.gz`;
const OUTPUT = `${import.meta.dir}/../resources/references.bin`;

console.log('[preprocess] Reading compressed dataset...');
const gz = await Bun.file(INPUT).arrayBuffer();

console.log('[preprocess] Decompressing...');
const decompressed = gunzipSync(new Uint8Array(gz));
const json = new TextDecoder().decode(decompressed);

console.log('[preprocess] Parsing JSON...');
const records = JSON.parse(json) as Array<{ vector: number[]; label: string }>;

const count = records.length;
console.log(`[preprocess] Converting ${count} records to binary...`);

const vectors = new Int16Array(count * DIMS);
const labels = new Uint8Array(count);

for (let i = 0; i < count; i++) {
  const rec = records[i]!;
  const offset = i * DIMS;
  for (let d = 0; d < DIMS; d++) {
    // Scale floats: [0,1] → [0,10000], sentinel -1 → -10000
    vectors[offset + d] = Math.round(rec.vector[d]! * SCALE);
  }
  labels[i] = rec.label === 'fraud' ? 1 : 0;
}

// Write binary: header (Uint32 count) + Int16 vectors + Uint8 labels
const header = new Uint8Array(new Uint32Array([count]).buffer);
const totalSize = 4 + count * DIMS * 2 + count;
const out = new Uint8Array(totalSize);
out.set(header, 0);
out.set(new Uint8Array(vectors.buffer), 4);
out.set(labels, 4 + count * DIMS * 2);

await Bun.write(OUTPUT, out);
console.log(`[preprocess] Written ${(totalSize / 1024 / 1024).toFixed(1)} MB to ${OUTPUT}`);
