import type { DataStore } from './types';
import { M } from './metrics';

const DIMS = 14;
const K_RESULT = 5;

// Reusable buffers — allocated once, never GC'd
const _topDists = new Float64Array(32); // max C
const _topIds   = new Int32Array(32);

// Find the C nearest centroids — single-pass, no heap allocation
function nearestCentroidIds(q: Int16Array, centroids: Float32Array, K: number, C: number): Int32Array {
  const q0=q[0]!,q1=q[1]!,q2=q[2]!,q3=q[3]!,q4=q[4]!,q5=q[5]!,q6=q[6]!;
  const q7=q[7]!,q8=q[8]!,q9=q[9]!,q10=q[10]!,q11=q[11]!,q12=q[12]!,q13=q[13]!;

  _topDists.fill(Infinity, 0, C);

  for (let k = 0, o = 0; k < K; k++, o += DIMS) {
    let diff: number, d: number;
    diff = q0  - centroids[o]!;    d  = diff*diff;
    diff = q1  - centroids[o+1]!;  d += diff*diff;
    diff = q2  - centroids[o+2]!;  d += diff*diff;
    diff = q3  - centroids[o+3]!;  d += diff*diff;
    diff = q4  - centroids[o+4]!;  d += diff*diff;
    diff = q5  - centroids[o+5]!;  d += diff*diff;
    diff = q6  - centroids[o+6]!;  d += diff*diff;
    diff = q7  - centroids[o+7]!;  d += diff*diff;
    diff = q8  - centroids[o+8]!;  d += diff*diff;
    diff = q9  - centroids[o+9]!;  d += diff*diff;
    diff = q10 - centroids[o+10]!; d += diff*diff;
    diff = q11 - centroids[o+11]!; d += diff*diff;
    diff = q12 - centroids[o+12]!; d += diff*diff;
    diff = q13 - centroids[o+13]!; d += diff*diff;

    if (d >= _topDists[C - 1]!) continue;

    // Insertion sort into sorted top-C window (C is tiny: 5–10)
    let j = C - 1;
    while (j > 0 && _topDists[j - 1]! > d) {
      _topDists[j] = _topDists[j - 1]!;
      _topIds[j]   = _topIds[j - 1]!;
      j--;
    }
    _topDists[j] = d;
    _topIds[j]   = k;
  }

  return _topIds.subarray(0, C);
}

// IVF search: probe C nearest clusters, return fraud_score (0–1)
export function ivfKNN(q: Int16Array, store: DataStore, C: number): number {
  const { clusterVectors, clusterLabels, centroids, K } = store;
  const t0 = performance.now();
  const cids = nearestCentroidIds(q, centroids, K, C);
  M.centroid.record((performance.now() - t0) * 1000);
  const t1 = performance.now();

  // Maintain top-5 sorted by distance (inline, no heap)
  let d0 = Infinity, d1 = Infinity, d2 = Infinity, d3 = Infinity, d4 = Infinity;
  let l0 = 0, l1 = 0, l2 = 0, l3 = 0, l4 = 0;

  const q0 = q[0]!, q1 = q[1]!, q2 = q[2]!, q3 = q[3]!, q4 = q[4]!;
  const q5 = q[5]!, q6 = q[6]!, q7 = q[7]!, q8 = q[8]!, q9 = q[9]!;
  const q10 = q[10]!, q11 = q[11]!, q12 = q[12]!, q13 = q[13]!;

  for (let ci = 0; ci < cids.length; ci++) {
    const k = cids[ci]!;
    const cv = clusterVectors[k]!;
    const cl = clusterLabels[k]!;
    const sz = cl.length;

    for (let j = 0, o = 0; j < sz; j++, o += DIMS) {
      // Early termination: compute partial distance and bail if already >= d4
      let diff: number, dist: number;

      diff = q0 - cv[o]!;     dist  = diff * diff;
      diff = q1 - cv[o+1]!;   dist += diff * diff;
      diff = q2 - cv[o+2]!;   dist += diff * diff;
      diff = q3 - cv[o+3]!;   dist += diff * diff;
      if (dist >= d4) continue;

      diff = q4 - cv[o+4]!;   dist += diff * diff;
      diff = q5 - cv[o+5]!;   dist += diff * diff;
      diff = q6 - cv[o+6]!;   dist += diff * diff;
      if (dist >= d4) continue;

      diff = q7 - cv[o+7]!;   dist += diff * diff;
      diff = q8 - cv[o+8]!;   dist += diff * diff;
      diff = q9 - cv[o+9]!;   dist += diff * diff;
      if (dist >= d4) continue;

      diff = q10 - cv[o+10]!; dist += diff * diff;
      diff = q11 - cv[o+11]!; dist += diff * diff;
      diff = q12 - cv[o+12]!; dist += diff * diff;
      diff = q13 - cv[o+13]!; dist += diff * diff;

      if (dist >= d4) continue;

      const lbl = cl[j]!;
      if (dist < d0) {
        d4 = d3; l4 = l3;
        d3 = d2; l3 = l2;
        d2 = d1; l2 = l1;
        d1 = d0; l1 = l0;
        d0 = dist; l0 = lbl;
      } else if (dist < d1) {
        d4 = d3; l4 = l3;
        d3 = d2; l3 = l2;
        d2 = d1; l2 = l1;
        d1 = dist; l1 = lbl;
      } else if (dist < d2) {
        d4 = d3; l4 = l3;
        d3 = d2; l3 = l2;
        d2 = dist; l2 = lbl;
      } else if (dist < d3) {
        d4 = d3; l4 = l3;
        d3 = dist; l3 = lbl;
      } else {
        d4 = dist; l4 = lbl;
      }
    }
  }

  M.search.record((performance.now() - t1) * 1000);
  return (l0 + l1 + l2 + l3 + l4) / K_RESULT;
}
