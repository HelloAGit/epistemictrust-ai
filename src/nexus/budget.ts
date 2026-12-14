export function estimateMaximumCost(inputBytes: number, inputRate: number, outputRate: number, limit: number) {
  if (![inputBytes, inputRate, outputRate, limit].every(Number.isFinite) || inputBytes < 0 || inputRate <= 0 || outputRate <= 0 || limit <= 0 || limit > .10) throw new Error('Invalid cost configuration.');
  const reserved = (inputBytes * inputRate + 2500 * outputRate) / 1e6;
  if (reserved > limit) throw new Error('Maximum possible request cost exceeds task budget.');
  return reserved;
}
export async function reserveDailyBudget(cost: number, signal: AbortSignal) {
  if (!Number.isFinite(cost) || cost < 0 || cost > .10) throw new Error('Invalid cost reservation.');
  const { BUDGET_REDIS_REST_URL: url, BUDGET_REDIS_REST_TOKEN: token } = process.env;
  const count = Number(process.env.MAX_DAILY_REQUESTS ?? 100), spend = Number(process.env.MAX_DAILY_SPEND_GBP ?? 1);
  if (!url || !token || new URL(url).protocol !== 'https:' || !Number.isInteger(count) || count < 1 || count > 100 || !Number.isFinite(spend) || spend <= 0 || spend > 30) throw new Error('Durable daily budget controls are unavailable.');
  const script = "local n=tonumber(redis.call('HGET',KEYS[1],'n') or '0'); local c=tonumber(redis.call('HGET',KEYS[1],'c') or '0'); if n>=tonumber(ARGV[1]) or c+tonumber(ARGV[2])>tonumber(ARGV[3]) then return 0 end; redis.call('HINCRBY',KEYS[1],'n',1); redis.call('HINCRBYFLOAT',KEYS[1],'c',ARGV[2]); redis.call('EXPIRE',KEYS[1],172800); return 1";
  const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(['EVAL', script, '1', `nexus:budget:${new Date().toISOString().slice(0, 10)}`, String(count), String(cost), String(spend)]), signal });
  if (!response.ok || (await response.json() as { result?: number }).result !== 1) throw new Error('Daily budget exhausted or unavailable.');
}
