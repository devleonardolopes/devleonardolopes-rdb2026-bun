import type { DataStore } from './types';

const DIMS = 14;
const CLUSTERS_BIN = `${import.meta.dir}/../resources/clusters.bin`;

export async function loadDataStore(): Promise<DataStore> {
  console.log('[data] Loading clusters.bin...');

  const buf = await Bun.file(CLUSTERS_BIN).arrayBuffer();
  const view = new DataView(buf);
  let offset = 0;

  const K = view.getUint32(offset, true); offset += 4;
  const centroids = new Float32Array(buf, offset, K * DIMS); offset += K * DIMS * 4;

  const sizes = new Uint32Array(buf, offset, K); offset += K * 4;

  // Cumulative sums for cluster start positions
  const cumsum = new Uint32Array(K + 1);
  let total = 0;
  for (let k = 0; k < K; k++) {
    cumsum[k] = total;
    total += sizes[k]!;
  }
  cumsum[K] = total;

  // Vectors block: count*DIMS Int16 values, 2-byte aligned (offset is always even here)
  const vecBlockOffset = offset;
  offset += total * DIMS * 2;
  // Labels block: count Uint8 values
  const lblBlockOffset = offset;

  // Create per-cluster typed array views (zero-copy, aligned)
  const clusterVectors: Int16Array[] = new Array(K);
  const clusterLabels: Uint8Array[] = new Array(K);
  for (let k = 0; k < K; k++) {
    const start = cumsum[k]!;
    const size = sizes[k]!;
    clusterVectors[k] = new Int16Array(buf, vecBlockOffset + start * DIMS * 2, size * DIMS);
    clusterLabels[k] = new Uint8Array(buf, lblBlockOffset + start, size);
  }

  console.log(`[data] Loaded K=${K} clusters, ${total} vectors`);
  return { clusterVectors, clusterLabels, centroids, K, count: total };
}
