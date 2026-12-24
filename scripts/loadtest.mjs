// Tiny dependency-free load test: node scripts/loadtest.mjs [baseUrl] [concurrency] [seconds]
const base = process.argv[2] ?? 'http://localhost', conc = +(process.argv[3] ?? 50), secs = +(process.argv[4] ?? 15);
const paths = ['/api/public/events?size=12', '/api/public/events/2', '/api/public/categories', '/api/public/config'];
const lat = []; let errors = 0; const end = Date.now() + secs * 1000;
async function worker(i) {
  let k = i;
  while (Date.now() < end) {
    const t = performance.now();
    try { const r = await fetch(base + paths[k++ % paths.length]); await r.arrayBuffer(); if (!r.ok) errors++; } catch { errors++; }
    lat.push(performance.now() - t);
  }
}
await Promise.all(Array.from({ length: conc }, (_, i) => worker(i)));
lat.sort((a, b) => a - b); const p = q => lat[Math.min(lat.length - 1, Math.floor(lat.length * q))].toFixed(0);
console.log(`${lat.length} requests in ${secs}s (${(lat.length / secs).toFixed(0)} req/s), concurrency ${conc}, errors ${errors}`);
console.log(`latency ms  p50=${p(0.5)}  p95=${p(0.95)}  p99=${p(0.99)}  max=${lat[lat.length - 1].toFixed(0)}`);
