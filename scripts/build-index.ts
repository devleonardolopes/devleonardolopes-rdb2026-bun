// Build-time: K-means on references.bin → clusters.bin
// clusters.bin layout:
//   [Uint32 K][Float32 K*14 centroids][Uint32 K sizes]
//   [Int16 count*14 vectors — all clusters back-to-back]
//   [Uint8 count labels — all clusters back-to-back]
// Run: bun scripts/build-index.ts

const DIMS = 14;
const K = 500;
const ITERATIONS = 10;
const REF_BIN = `${import.meta.dir}/../resources/references.bin`;
const OUT_BIN = `${import.meta.dir}/../resources/clusters.bin`;

console.log('[build-index] Loading reference vectors...');
const refBuf = await Bun.file(REF_BIN).arrayBuffer();
const refView = new DataView(refBuf);
const count = refView.getUint32(0, true);
const vectors = new Int16Array(refBuf, 4, count * DIMS);
const labels = new Uint8Array(refBuf, 4 + count * DIMS * 2, count);

console.log(`[build-index] K-means K=${K}, N=${count}, iterations=${ITERATIONS}`);

// Random init
const centroids = new Float32Array(K * DIMS);
const chosen = new Set<number>();
while (chosen.size < K) chosen.add((Math.random() * count) | 0);
let ci = 0;
for (const idx of chosen) {
  for (let d = 0; d < DIMS; d++) centroids[ci * DIMS + d] = vectors[idx * DIMS + d]!;
  ci++;
}

const assignments = new Uint32Array(count);

for (let iter = 0; iter < ITERATIONS; iter++) {
  const t = Date.now();
  let changed = 0;

  for (let i = 0; i < count; i++) {
    const vBase = i * DIMS;
    let bestDist = Infinity, bestK = 0;
    for (let k = 0; k < K; k++) {
      const cBase = k * DIMS;
      let dist = 0;
      for (let d = 0; d < DIMS; d++) {
        const diff = vectors[vBase + d]! - centroids[cBase + d]!;
        dist += diff * diff;
      }
      if (dist < bestDist) { bestDist = dist; bestK = k; }
    }
    if (assignments[i] !== bestK) { assignments[i] = bestK; changed++; }
  }

  const sums = new Float64Array(K * DIMS);
  const cnts = new Uint32Array(K);
  for (let i = 0; i < count; i++) {
    const k = assignments[i]!;
    const vBase = i * DIMS, sBase = k * DIMS;
    for (let d = 0; d < DIMS; d++) sums[sBase + d]! += vectors[vBase + d]!;
    cnts[k]!++;
  }
  for (let k = 0; k < K; k++) {
    const n = cnts[k]!;
    if (n > 0) {
      const cBase = k * DIMS;
      for (let d = 0; d < DIMS; d++) centroids[cBase + d] = sums[cBase + d]! / n;
    }
  }
  console.log(`[build-index] iter ${iter + 1}/${ITERATIONS}: changed=${changed} (${Date.now()-t}ms)`);
  if (changed === 0) break;
}

// Cluster sizes
const sizes = new Uint32Array(K);
for (let i = 0; i < count; i++) sizes[assignments[i]!]!++;

// Compute cluster order (cumulative sums for offsets)
const cumsum = new Uint32Array(K + 1);
for (let k = 0; k < K; k++) cumsum[k + 1] = cumsum[k]! + sizes[k]!;

// Build output:
// Header: 4 (K) + K*14*4 (centroids) + K*4 (sizes)
// Vectors: count*14*2 (Int16)
// Labels:  count*1 (Uint8)
const headerSize = 4 + K * DIMS * 4 + K * 4;
const totalSize = headerSize + count * DIMS * 2 + count;
console.log(`[build-index] Writing clusters.bin (${(totalSize / 1024 / 1024).toFixed(1)} MB)...`);

const out = new Uint8Array(totalSize);
const outView = new DataView(out.buffer);
let off = 0;

outView.setUint32(off, K, true); off += 4;
out.set(new Uint8Array(centroids.buffer), off); off += K * DIMS * 4;
out.set(new Uint8Array(sizes.buffer), off); off += K * 4;

// All vectors contiguously, ordered by cluster
const vecBlock = new Int16Array(out.buffer, off, count * DIMS);
const lblBlock = new Uint8Array(out.buffer, off + count * DIMS * 2, count);

// Fill pointers per cluster
const fillPtr = new Uint32Array(K);

for (let i = 0; i < count; i++) {
  const k = assignments[i]!;
  const j = cumsum[k]! + fillPtr[k]!;
  fillPtr[k]!++;
  const vSrc = i * DIMS, vDst = j * DIMS;
  for (let d = 0; d < DIMS; d++) vecBlock[vDst + d] = vectors[vSrc + d]!;
  lblBlock[j] = labels[i]!;
}

await Bun.write(OUT_BIN, out);
console.log(`[build-index] Done → ${OUT_BIN}`);
