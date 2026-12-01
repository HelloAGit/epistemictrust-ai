import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Evidence Studio', exact: true }).click();
  await expect(page.locator('#trustEditor')).toHaveValue(/fictional/);
  await page.getByRole('button', { name: 'Analyze packet', exact: true }).click();
  await expect(page.locator('#trustStatus')).toContainText('Analysis complete');
});

test('all evidence views and existing navigation work with accessible controls', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await expect(page.locator('#trustOutput')).toContainText('Source Quality', { ignoreCase: true });
  await expect(page.locator('#trustOutput')).toContainText('1 statements lack');
  await page.getByRole('button', { name: 'Knowledge graph', exact: true }).click();
  await expect(page.locator('#trustOutput svg [role="button"]')).toHaveCount(5);
  await page.getByRole('button', { name: 'source Fictional retail pilot report', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#trustOutput pre')).toContainText('excerpt');
  for (const name of ['Provenance timeline', 'Bias analysis', 'Process replay', 'Counterfactuals', 'Specialist agents', 'Expert review', 'Monitoring']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('#trustOutput h2')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Process replay', exact: true }).click();
  await page.getByLabel('Replay stage').fill('4');
  await expect(page.locator('#trustOutput')).toContainText('Review required');
  for (const tab of ['overview', 'calibration', 'consistency', 'decisions', 'integrity', 'reports', 'analytics', 'arena']) {
    await page.locator('[data-tab="' + tab + '"]').click();
    await expect(page.locator('#' + tab)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('reviews append, snapshots persist locally, and exported records include the audit trail', async ({ page }) => {
  await page.getByRole('button', { name: 'Save snapshot on this device', exact: true }).click();
  await page.getByRole('button', { name: 'Expert review', exact: true }).click();
  await page.getByLabel('Reviewer name', { exact: true }).fill('Demo reviewer');
  await page.getByLabel('Specialty', { exact: true }).fill('Retail evaluation');
  await page.getByLabel('Review rationale', { exact: true }).fill('The pilot excerpt supports this limited claim.');
  await page.getByRole('button', { name: 'Append review and recalculate', exact: true }).click();
  await expect(page.locator('#trustStatus')).toContainText('Review appended');
  await expect(page.locator('#trustOutput')).toContainText('Unverified');
  await page.getByRole('button', { name: 'Save snapshot on this device', exact: true }).click();
  await page.getByRole('button', { name: 'Monitoring', exact: true }).click();
  await expect(page.locator('#trustOutput tbody tr')).toHaveCount(2);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export report', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/epistemictrust-evidence-.*\.json/);
  await page.getByRole('button', { name: 'Delete all saved trust snapshots', exact: true }).click();
  await expect(page.locator('#trustOutput tbody tr')).toHaveCount(0);
});

test('agent orchestration resumes after failure and supplies all specialist reports to synthesis', async ({ page }) => {
  let failed = false;
  const roles: string[] = [];
  await page.route('**/api/trust/adjudicate', async route => {
    const body = route.request().postDataJSON();
    roles.push(body.role);
    if (body.role === 'counterargument' && !failed) {
      failed = true;
      await route.fulfill({ status: 429, json: { error: 'Test rate limit' } });
      return;
    }
    expect(body.previous).toHaveLength(body.role === 'synthesis' ? 4 : 0);
    await route.fulfill({ json: {
      role: body.role, provider: 'anthropic', model: 'browser-fixture', timestamp: new Date().toISOString(),
      packetHash: 'browser-fixture', signature: 'browser-fixture',
      result: { summary: 'Mocked browser contract result.', claims: body.packet.claims.map((claim: { id: string }) => ({
        claimId: claim.id, status: 'unverified', sourceIds: [], rationale: 'Independent check pending.',
      })), agreements: [], disagreements: [], uncertainty: ['Needs checking'], assumptions: [], whatWouldChange: [] },
    } });
  });
  await page.getByRole('button', { name: 'Specialist agents', exact: true }).click();
  await page.locator('#trust').getByLabel('Evaluation bearer token', { exact: true }).fill('browser-test-token');
  await page.getByRole('button', { name: 'Run or resume five agents', exact: true }).click();
  await expect(page.locator('#trustStatus')).toContainText('Test rate limit');
  await expect(page.locator('#trust').getByLabel('Evaluation bearer token', { exact: true })).toHaveValue('');
  await page.locator('#trust').getByLabel('Evaluation bearer token', { exact: true }).fill('browser-test-token');
  await page.getByRole('button', { name: 'Run or resume five agents', exact: true }).click();
  await expect(page.locator('#trustStatus')).toContainText('Five agent reports completed');
  expect(roles).toEqual(['evidence', 'verification', 'counterargument', 'counterargument', 'bias', 'synthesis']);
  await page.getByRole('button', { name: 'Use synthesis as model assessments', exact: true }).click();
  await expect(page.locator('#trustStatus')).toContainText('Recalculated using model-assisted');
  await page.getByRole('button', { name: 'Trust score', exact: true }).click();
  await expect(page.locator('#trustOutput .big-number')).toContainText('Unavailable');
});
