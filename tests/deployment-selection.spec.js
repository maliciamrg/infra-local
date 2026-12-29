import { test, expect } from '@playwright/test';

test('deployment selection defaults to all and is shared with run all', async ({ page }) => {
  await page.route('**/api/status', (route) => route.fulfill({ json: {} }));
  await page.route('**/api/setup/preflight', (route) => route.fulfill({ json: { ready: true } }));
  await page.route('**/api/setup/steps', (route) => route.fulfill({ json: {
    running: null,
    deployableApps: [{ name: 'frigate', label: 'Frigate' }, { name: 'paperless', label: 'Paperless-ngx' }, { name: 'jenkins', label: 'Jenkins' }],
    steps: [{ id: 'deploy-apps', label: '2. Deploy applications', target: 'ubuntu', description: 'Deploy selected' }]
  } }));
  const requests = [];
  await page.route('**/api/setup/deploy-apps/run', (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ status: 412, json: { error: 'Test refusal' } });
  });
  await page.route('**/api/setup/run-all', (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ status: 412, json: { error: 'Test refusal' } });
  });
  const confirmations = [];
  page.on('dialog', (dialog) => { confirmations.push(dialog.message()); return dialog.accept(); });
  await page.goto('/');
  await page.getByRole('button', { name: /Setup & Tests/ }).click();
  const appList = page.getByRole('group', { name: 'Applications to deploy' });
  await expect(appList.getByRole('checkbox', { name: 'Frigate' })).toBeChecked();
  await expect(appList.getByRole('checkbox', { name: 'Paperless-ngx' })).toBeChecked();
  await expect(appList.getByRole('checkbox', { name: 'Jenkins' })).toBeChecked();
  await appList.getByRole('checkbox', { name: 'Paperless-ngx' }).uncheck();
  await page.getByRole('button', { name: /Dashboard/ }).click();
  await page.getByRole('button', { name: /Setup & Tests/ }).click();
  await expect(appList.getByRole('checkbox', { name: 'Paperless-ngx' })).not.toBeChecked();
  const deployButton = page.locator('.app-card').filter({ has: page.getByRole('heading', { name: '2. Deploy applications' }) }).getByRole('button', { name: /Dry-run/ });
  await deployButton.click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]).toEqual({ check: true, apps: ['frigate', 'jenkins'] });
  expect(confirmations[0]).toContain('Frigate, Jenkins');
  expect(confirmations[0]).not.toContain('Paperless-ngx');
  await page.getByRole('button', { name: /Dry-run all steps/ }).click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1]).toEqual({ check: true, apps: ['frigate', 'jenkins'] });
  await appList.getByRole('checkbox', { name: 'Frigate' }).uncheck();
  await deployButton.click();
  await expect.poll(() => requests.length).toBe(3);
  expect(requests[2]).toEqual({ check: true, apps: ['jenkins'] });
  await appList.getByRole('checkbox', { name: 'Jenkins' }).uncheck();
  await expect(page.getByRole('button', { name: /Dry-run all steps/ })).toBeDisabled();
  await expect(deployButton).toBeDisabled();
});

test('deployment API rejects missing or invalid application selections before starting', async ({ request }) => {
  for (const body of [{ check: true }, { apps: [] }, { apps: ['frigate', 'frigate'] }, { apps: ['../jenkins'] }]) {
    expect((await request.post('/api/setup/deploy-apps/run', { data: body })).status()).toBe(400);
    expect((await request.post('/api/setup/run-all', { data: body })).status()).toBe(400);
  }
});
