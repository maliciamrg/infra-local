import { test, expect } from '@playwright/test';

test('optional application guidance and read-only check appear in setup, tests and dashboard', async ({ page }) => {
  await page.route('**/api/status', (route) => route.fulfill({ json: {} }));
  await page.route('**/api/config', (route) => route.fulfill({ json: { ubuntu_host: 'ubuntu.example' } }));
  await page.route('**/api/optional-apps', (route) => route.fulfill({ json: {
    apps: [{ name: 'jenkins', label: 'Jenkins' }]
  } }));
  await page.route('**/api/optional-apps/jenkins/check', (route) => route.fulfill({ json: {
    state: 'running', configValid: true, port: 23456, protocol: 'http'
  } }));

  await page.goto('/');
  await page.getByRole('button', { name: /Setup & Tests/ }).click();
  const setup = page.getByRole('region', { name: 'Ordered setup and quality gates' }).getByText('Optional Ubuntu applications');
  await expect(setup).toBeVisible();
  await page.getByText('Individual read-only checks').click();
  await expect(page.getByRole('region', { name: 'Test actions' }).getByText('Optional Ubuntu applications')).toBeVisible();
  await page.getByRole('button', { name: /Dashboard/ }).click();
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Optional Ubuntu applications' }) });
  await section.getByRole('button', { name: 'Check configuration and status' }).click();
  await expect(section.getByText('Compose configuration parses')).toBeVisible();
  await expect(section.getByRole('link', { name: /Open ubuntu/ })).toHaveAttribute('href', 'http://ubuntu.example:23456');
});

test('optional application check reports connection failures', async ({ page }) => {
  await page.route('**/api/status', (route) => route.fulfill({ json: {} }));
  await page.route('**/api/optional-apps', (route) => route.fulfill({ json: { apps: [{ name: 'jenkins', label: 'Jenkins' }] } }));
  await page.route('**/api/optional-apps/jenkins/check', (route) => route.fulfill({ status: 503, json: { error: 'Verify SSH access and retry.' } }));
  await page.goto('/');
  await page.getByRole('button', { name: /Dashboard/ }).click();
  await page.getByRole('button', { name: 'Check configuration and status' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Verify SSH access' })).toBeVisible();
});

test('unknown optional applications are rejected without contacting Ubuntu', async ({ request }) => {
  const response = await request.get('/api/optional-apps/not-registered/check');
  expect(response.status()).toBe(404);
});

test('Paperless-ngx and Paperless AI are separate optional applications', async ({ page, request }) => {
  const response = await request.get('/api/optional-apps');
  const { apps } = await response.json();
  expect(apps.find((app) => app.name === 'paperless')).toMatchObject({ label: 'Paperless-ngx', internalPort: 8000 });
  expect(apps.find((app) => app.name === 'paperless-ai')).toBeTruthy();

  await page.route('**/api/status', (route) => route.fulfill({ json: {} }));
  await page.route('**/api/config', (route) => route.fulfill({ json: { ubuntu_host: 'ubuntu.example' } }));
  await page.route('**/api/optional-apps/paperless/check', (route) => route.fulfill({ json: {
    state: 'running', configValid: true, port: 23457, protocol: 'http'
  } }));
  await page.goto('/');
  await page.getByRole('button', { name: /Setup & Tests/ }).click();
  const section = page.getByRole('region', { name: 'Ordered setup and quality gates' })
    .locator('section').filter({ has: page.getByRole('heading', { name: 'Optional Ubuntu applications' }) });
  await expect(section.getByLabel('Application')).toContainText('Paperless-ngx');
  await section.getByLabel('Application').selectOption('paperless');
  await expect(section.getByText('Paperless-ngx and Paperless AI are separate projects.')).toBeVisible();
  await page.getByText('Individual read-only checks').click();
  const tests = page.getByRole('region', { name: 'Test actions' });
  await tests.getByLabel('Application').selectOption('paperless');
  await tests.getByRole('button', { name: 'Check configuration and status' }).click();
  await expect(tests.getByText('Container: running.', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: /Dashboard/ }).click();
  const dashboard = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Optional Ubuntu applications' }) });
  await dashboard.getByLabel('Application').selectOption('paperless');
  await dashboard.getByRole('button', { name: 'Check configuration and status' }).click();
  await expect(dashboard.getByRole('link', { name: /Open ubuntu/ })).toHaveAttribute('href', 'http://ubuntu.example:23457');
});
