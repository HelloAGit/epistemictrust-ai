import { expect, test } from '@playwright/test';

test('question builder, checks and completion progress work across reloads', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutorials', exact: true }).click();
  await expect(page.locator('.pill.demo')).toHaveText('LEARNING WORKSPACE');
  await page.getByLabel('Topic', { exact: true }).fill('an AI support assistant');
  await page.getByLabel('Population or setting', { exact: true }).fill('a fictional retail team');
  await expect(page.getByLabel('Your scoped question', { exact: true })).toHaveValue(/fictional retail team/);
  await page.getByLabel('Which question gives an evaluator a clearer task?', { exact: true }).selectOption('1');
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.locator('#tutorialQuizFeedback')).toContainText('Correct.');
  await page.getByRole('button', { name: 'Mark lesson complete', exact: true }).click();
  await expect(page.locator('#tutorialProgress')).toHaveText('1 of 8 lessons marked complete on this device.');
  await page.reload();
  await page.getByRole('button', { name: 'Tutorials', exact: true }).click();
  await expect(page.locator('#tutorialProgress')).toContainText('1 of 8');
  await page.getByRole('button', { name: 'Clear tutorial progress', exact: true }).click();
  await expect(page.locator('#tutorialProgress')).toContainText('0 of 8');
});

test('practice lessons open validated examples and never start a billable agent call', async ({ page }) => {
  let billableRequests = 0;
  page.on('request', request => {
    if (request.url().endsWith('/api/trust/adjudicate') || request.url().endsWith('/api/evaluations')) billableRequests++;
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutorials', exact: true }).click();
  await page.getByRole('button', { name: 'Review your first evidence packet', exact: true }).click();
  await page.getByRole('button', { name: 'Load fictional remote-work lesson', exact: true }).click();
  await expect(page.locator('#trustStatus')).toContainText('Analysis complete');
  await expect(page.locator('#trustEditor')).toHaveValue(/remote-work pilot/);
  await expect(page.locator('#trustOutput')).toContainText('coverage 90%');
  await page.getByRole('button', { name: 'Tutorials', exact: true }).click();
  await page.getByRole('button', { name: 'Inspect sources and contradictions', exact: true }).click();
  await page.getByRole('button', { name: 'Open Knowledge graph', exact: true }).click();
  await expect(page.locator('#trustOutput svg [role="button"]')).toHaveCount(5);
  await page.getByRole('button', { name: 'Tutorials', exact: true }).click();
  await page.getByRole('button', { name: 'Practice in your field', exact: true }).click();
  await page.getByLabel('Practice scenario', { exact: true }).selectOption('healthcare');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download selected packet', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('epistemictrust-tutorial-healthcare.json');
  await page.getByRole('button', { name: 'Load selected fictional case', exact: true }).click();
  await expect(page.locator('#trustStatus')).toContainText('Analysis complete');
  await expect(page.locator('#trustEditor')).toHaveValue(/fictional six-participant trial/);
  await page.getByRole('button', { name: 'Tutorials', exact: true }).click();
  await page.getByRole('button', { name: 'Understand the five agent roles', exact: true }).click();
  await page.getByRole('button', { name: 'Open Specialist agents', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Run or resume five agents', exact: true })).toBeVisible();
  expect(billableRequests).toBe(0);
  expect(errors).toEqual([]);
});
