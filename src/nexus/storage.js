const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open('agenttrust-nexus-v1', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('state');
  request.onsuccess = () => resolve(request.result); request.onerror = () => reject(new Error('Local history storage is unavailable.'));
});
export async function readState() {
  const db = await open();
  return new Promise((resolve, reject) => { const tx = db.transaction('state'); const q = tx.objectStore('state').get('workspace'); q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error); tx.oncomplete = () => db.close(); });
}
export async function writeState(value) {
  const db = await open();
  return new Promise((resolve, reject) => { const tx = db.transaction('state', 'readwrite'); tx.objectStore('state').put(value, 'workspace'); tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error); });
}
export function sanitiseEvent(e, workflowId) {
  // Strict allowlist: raw request, prompt, sly_data, tool arguments and model text never persist.
  const fields = ['kind', 'phase', 'status', 'agent', 'network', 'origin', 'peerOrigin', 'tool', 'decision', 'durationMs'];
  return { id: crypto.randomUUID(), workflowId, timestamp: new Date(e.wall ?? Date.now()).toISOString(), ...Object.fromEntries(fields.filter(k => e[k] !== undefined).map(k => [k, e[k]])), reasons: Array.isArray(e.reasons) ? e.reasons.map(s => String(s).slice(0, 200)) : undefined, error: e.error ? 'Execution failed; inspect the current session for details.' : undefined, estimatedCostGBP: 0, inputSummary: 'Synthetic financial assumptions; raw payload omitted', outputSummary: e.kind === 'tool_call' && e.phase === 'end' && e.status === 'ok' ? 'Tool returned structured synthetic output' : undefined };
}
export function csv(rows) {
  const fields = ['timestamp', 'workflowId', 'agent', 'network', 'origin', 'kind', 'phase', 'status', 'decision', 'durationMs'];
  const quote = v => '"' + String(v ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"';
  return [fields, ...rows.map(r => fields.map(f => r[f]))].map(r => r.map(quote).join(',')).join('\r\n');
}
