import { test, expect, type Page } from '@playwright/test';
async function discover(page: Page, port: number) {
  await page.locator('nav').getByRole('button', { name: 'Agent Explorer' }).click();
  await page.getByLabel('Website base URL or exact network URL').fill(`http://127.0.0.1:${port}`);
  await page.getByRole('button', { name: 'Discover website', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible(); await page.getByRole('button', { name: 'Approve contact' }).click();
  await expect(page.locator('#notice')).toContainText('Completed');
}
test('consent rejection prevents all external requests; legacy dashboard remains accessible', async ({ page }) => {
  const requests: string[] = []; page.on('request', r => { if (r.url().includes(':3101')) requests.push(r.url()); });
  await page.goto('/nexus/'); await page.locator('nav').getByRole('button', { name: 'Agent Explorer' }).click();
  await page.getByLabel('Website base URL or exact network URL').fill('http://127.0.0.1:3101'); await page.getByRole('button', { name: 'Discover website', exact: true }).click();
  await page.getByRole('button', { name: 'Decline', exact: true }).click(); await expect(page.locator('#notice')).toContainText('Consent declined'); expect(requests).toHaveLength(0);
  await page.goto('/'); await expect(page).toHaveTitle(/EpistemicTrust/); await expect(page.getByText('Model trust at a glance')).toBeVisible();
});
test('cross-origin discovery, real worker benchmarks, policy exclusion, alternative execution and report', async ({ page }) => {
  const errors: string[] = []; const mcpCalls: string[] = []; page.on('request', r => { if (r.url().endsWith('/api/nexus/mcp')) mcpCalls.push(r.postData() ?? ''); }); page.on('pageerror', e => errors.push(e.message));
  await page.goto('/nexus/'); for (const port of [3101, 3102, 3103]) await discover(page, port);
  await expect(page.locator('#agents-table')).toContainText('ExternalForecastAgent');
  await page.locator('.compare-agent').nth(0).check(); await page.locator('.compare-agent').nth(1).check(); await page.getByRole('button', { name: 'Compare selected agents' }).click(); await expect(page.locator('#comparison')).toContainText('Identity / provenance unverified');
  await page.locator('nav').getByRole('button', { name: 'Trust Lab' }).click(); await page.getByRole('button', { name: 'Evaluate all synthetic agents' }).click(); await expect(page.locator('#notice')).toContainText('Completed', { timeout: 45000 });
  await expect(page.locator('#content')).toContainText('50/50 passed');
  await page.locator('nav').getByRole('button', { name: 'Governance', exact: true }).click(); await expect(page.locator('#content')).toContainText('Policy prohibits or exceeds retention');
  await page.locator('#p-allowExternalRetention').check(); await page.getByRole('button', { name: 'Save and reassess' }).click(); await expect(page.locator('#content')).not.toContainText('Policy prohibits or exceeds retention');
  await page.locator('#p-allowExternalRetention').uncheck(); await page.getByRole('button', { name: 'Save and reassess' }).click();
  await page.locator('nav').getByRole('button', { name: 'Financial Workspace' }).click(); await page.getByRole('button', { name: 'Run governed financial analysis' }).click();
  await expect(page.locator('#notice')).toContainText('Completed', { timeout: 30000 }); await expect(page.locator('.result')).toContainText('£2,000.00 reserve shortfall'); await expect(page.locator('.result')).toContainText('CashFlowAgent');
  await expect(page.locator('.result')).toContainText('ExternalForecastAgent');
  await page.screenshot({ path: 'test-results/financial-workspace.png', fullPage: true });
  expect(mcpCalls.some(c => c.includes('tools/call'))).toBe(true);
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download decision report' }).click(); expect((await download).suggestedFilename()).toBe('nexus-decision-report.json');
  await page.locator('nav').getByRole('button', { name: 'Audit Trail' }).click(); await expect(page.locator('#audit-events')).toContainText('workflow_outcome');
  const before = []; page.on('request', r => before.push(r.url())); await page.getByRole('button', { name: 'Replay recorded events' }).click(); await page.waitForTimeout(300); expect(before).toHaveLength(0); expect(errors).toEqual([]);
});
test('peer execution inherits caller router and receives no private context or credentials', async ({ page }) => {
  const external: { url: string; headers: Record<string, string> }[] = []; page.on('request', r => { if (r.url().includes(':3101')) external.push({ url: r.url(), headers: r.headers() }); });
  await page.goto('/nexus/');
  const observed = await page.evaluate(async () => {
    const { NexusRuntime } = await import('/nexus/runtime.js');
    const r = new NexusRuntime({ consent: async () => true }); await r.loadTop();
    r.top.network.getAgentSpec('FinancialCoordinator').tools = ['http://127.0.0.1:3101/ledger'];
    await r.run(JSON.stringify({ operation: 'forecast' }), { slyData: { provider_key: 'test-private-secret', financial_note: 'do-not-forward' } });
    const event = r.trace.events.find(e => e.kind === 'remote_call' && e.phase === 'start');
    const peer = [...r.registry.cache.values()][0]; r.sandbox.dispose();
    return { privateContext: event.requestPayload.sly_data, router: peer.llm.baseUrl, tools: r.trace.events.filter(e => e.kind === 'tool_call' && e.phase === 'end').length };
  });
  expect(observed.privateContext).toEqual({}); expect(observed.router).toBe('browser://mock'); expect(observed.tools).toBeGreaterThan(0);
  expect(external.length).toBeGreaterThan(0); for (const r of external) { expect(r.headers.authorization).toBeUndefined(); expect(JSON.stringify(r)).not.toContain('test-private-secret'); }
});
test('invalid external manifests produce clear errors and mobile layout fits', async ({ page }) => {
  await page.route('http://127.0.0.1:3101/agent-manifest.json', route => route.fulfill({ json: { networks: [] }, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.goto('/nexus/'); await page.locator('nav').getByRole('button', { name: 'Agent Explorer' }).click(); await page.getByLabel('Website base URL or exact network URL').fill('http://127.0.0.1:3101'); await page.getByRole('button', { name: 'Discover website', exact: true }).click(); await page.getByRole('button', { name: 'Approve contact' }).click(); await expect(page.locator('#notice')).toContainText('Invalid manifest');
  await page.setViewportSize({ width: 390, height: 844 }); await page.locator('nav').getByRole('button', { name: 'Financial Workspace' }).click(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('all three independent agent websites run their own functional browser interface', async ({ page }) => {
  for (const port of [3101, 3102, 3103]) {
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.getByRole('button', { name: 'Run synthetic analysis' }).click();
    await expect(page.locator('#result')).toContainText('"shortfall": 2000');
  }
  await page.getByLabel('Network').selectOption('external-forecast'); await page.getByRole('button', { name: 'Run synthetic analysis' }).click(); await expect(page.locator('#result')).toContainText('ExternalForecastAgent');
});

test('purchase question previews locally and needs explicit application', async ({ page }) => {
  await page.goto('/nexus/');
  await page.locator('nav').getByRole('button', { name: 'Financial Workspace' }).click();
  const task = page.locator('#task');
  await task.fill('Can we afford £22,000 with a £16,000 reserve?');
  await task.press('Enter');
  await expect(page.locator('#review')).toContainText('shortfall £0.00');
  await expect(page.locator('#s-equipmentPurchase')).toHaveValue('25000');
  await page.locator('#apply-task').click();
  await expect(page.locator('#s-minimumCashReserve')).toHaveValue('16000');
  await expect(page.getByRole('heading', { name: /Can we afford £22,000/ })).toBeVisible();
  await task.fill('Can we afford £1,00 with a £2 reserve?');
  await task.press('Enter');
  await expect(page.locator('#apply-task')).toBeHidden();
  await expect(page.locator('#s-equipmentPurchase')).toHaveValue('22000');
});
