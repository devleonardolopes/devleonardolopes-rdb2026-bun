const RING = 8192; // power of 2, last N samples per stage

class RingHistogram {
  private buf = new Float64Array(RING);
  private idx = 0;
  private count = 0;

  record(us: number): void {
    this.buf[this.idx] = us;
    this.idx = (this.idx + 1) & (RING - 1);
    if (this.count < RING) this.count++;
  }

  stats() {
    if (this.count === 0) return { count: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0 };
    const sorted = this.buf.slice(0, this.count).sort();
    let sum = 0;
    for (let i = 0; i < this.count; i++) sum += sorted[i]!;
    return {
      count: this.count,
      mean: +(sum / this.count).toFixed(2),
      p50:  +sorted[Math.floor(this.count * 0.50)]!.toFixed(2),
      p95:  +sorted[Math.floor(this.count * 0.95)]!.toFixed(2),
      p99:  +sorted[Math.floor(this.count * 0.99)]!.toFixed(2),
      max:  +sorted[this.count - 1]!.toFixed(2),
    };
  }
}

export const M = {
  total:    new RingHistogram(), // full request (us)
  parse:    new RingHistogram(), // JSON.parse (us)
  vectorize: new RingHistogram(), // vectorize() (us)
  centroid: new RingHistogram(), // nearest centroid search (us)
  search:   new RingHistogram(), // cluster vector scan (us)
};

export function metricsReport() {
  return {
    note: 'all times in microseconds (µs)',
    total:    M.total.stats(),
    parse:    M.parse.stats(),
    vectorize: M.vectorize.stats(),
    centroid: M.centroid.stats(),
    search:   M.search.stats(),
  };
}
