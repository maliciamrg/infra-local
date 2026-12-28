import { test, expect } from '@playwright/test';
import axios from 'axios';
import https from 'https';

// Read-only suite: it never starts, stops or restarts a service.
const BASE_URL = process.env.MANAGER_TEST_BASE_URL || 'http://localhost:3000';
const APPS = [
  { name: 'frigate', label: 'Frigate', port: '8971', protocol: 'https', login: true },
  { name: 'ollama', label: 'Ollama', port: '11434', protocol: 'http', login: false },
  { name: 'paperless', label: 'Paperless', port: '8010', protocol: 'http', login: true },
  { name: 'portainer', label: 'Portainer', port: '9443', protocol: 'https', login: false }
];

const insecure = new https.Agent({ rejectUnauthorized: false });

const openDashboard = async (page) => {
  await page.goto('/');
  await page.locator('button.tab:has-text("Dashboard")').click();
  // Status is read over SSH and can take a while
  await expect(page.locator('.app-card')).toHaveCount(APPS.length, { timeout: 30000 });
};

test.describe('API', () => {
  test('health and config expose the Ubuntu host', async () => {
    const health = await axios.get(`${BASE_URL}/api/health`);
    expect(health.data.status).toBe('ok');

    const config = await axios.get(`${BASE_URL}/api/config`);
    expect(config.data.ubuntu_host).toBeTruthy();
  });

  test('status reports every managed app as a boolean', async () => {
    const { data } = await axios.get(`${BASE_URL}/api/status`);
    for (const app of APPS) {
      expect(typeof data[app.name]).toBe('boolean');
    }
  });

  test('credentials endpoint only serves known apps', async () => {
    const res = await axios.get(`${BASE_URL}/api/app/unknown/credentials`, { validateStatus: () => true });
    expect(res.status).toBe(404);
  });

  test('unknown app actions are rejected', async () => {
    const res = await axios.post(`${BASE_URL}/api/app/unknown/start`, {}, { validateStatus: () => true });
    expect(res.status).toBe(404);
  });

  test('Continue is registered as a Windows controller setup step', async () => {
    const { data } = await axios.get(`${BASE_URL}/api/setup/steps`);
    const step = data.steps.find(item => item.id === 'continue-windows');
    expect(step).toMatchObject({ file: 'configure-continue-windows.yml', target: 'localhost', windowsController: true });
  });

  test('Continue connection endpoint returns a bounded status', async () => {
    const { data, headers } = await axios.get(`${BASE_URL}/api/ollama/continue-check`);
    expect(headers['cache-control']).toContain('no-store');
    expect(typeof data.ok).toBe('boolean');
    if (data.ok) {
      expect(typeof data.modelPresent).toBe('boolean');
      expect(typeof data.modelCount).toBe('number');
    } else {
      expect(['refused', 'timeout', 'connection', 'response']).toContain(data.reason);
    }
  });
});

test.describe('Dashboard', () => {
  test('page loads with all tabs', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1:has-text("Home Lab Manager")')).toBeVisible();
    for (const tab of ['Prerequisites', 'Setup', 'Dashboard', 'Tests', 'Console']) {
      await expect(page.locator(`button.tab:has-text("${tab}")`)).toBeVisible();
    }
  });

  test('shows one card per app with status and controls', async ({ page }) => {
    await openDashboard(page);
    for (const app of APPS) {
      const card = page.locator(`.app-card:has-text("${app.label}")`).first();
      await expect(card.locator('.status-badge')).toBeVisible();
      await expect(card.locator('.btn-start')).toBeVisible();
      await expect(card.locator('.btn-restart')).toBeVisible();
      await expect(card.locator('.btn-stop')).toBeVisible();
    }
    await page.screenshot({ path: 'reports/screenshots/dashboard.png' });
  });

  test('Open links use the server host, never localhost', async ({ page }) => {
    await openDashboard(page);
    const { data: status } = await axios.get(`${BASE_URL}/api/status`);
    const { data: config } = await axios.get(`${BASE_URL}/api/config`);

    for (const app of APPS) {
      // The link is only rendered while the app is running
      if (!status[app.name]) continue;
      const link = page.locator(`.app-card:has-text("${app.label}") a.app-link`).first();
      const href = await link.getAttribute('href');
      expect(href).toBe(`${app.protocol}://${config.ubuntu_host}:${app.port}`);
      expect(href).not.toContain('localhost');
    }
  });

  test('login controls match the apps that expose credentials', async ({ page }) => {
    await openDashboard(page);
    for (const app of APPS) {
      const card = page.locator(`.app-card:has-text("${app.label}")`).first();
      const button = card.locator('button:has-text("Show login")');
      await expect(button).toHaveCount(app.login ? 1 : 0);
    }
  });

  test('refresh button keeps the cards displayed', async ({ page }) => {
    await openDashboard(page);
    await page.locator('button:has-text("Refresh")').click();
    await expect(page.locator('.app-card')).toHaveCount(APPS.length);
  });

  test('server statistics show partial results and unavailable metrics', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    await page.route('**/api/server-stats', route => route.fulfill({ json: {
      collectedAt: '2026-01-01T12:00:00Z',
      servers: [
        { name: 'ubuntu', stats: { os: 'Ubuntu 24.04 LTS', kernel: 'Linux 6.8.0', cpuPercent: 12.5, memory: { used: 1073741824, total: 2147483648 }, disk: null, gpus: [] } },
        { name: 'printer', stats: { os: null, kernel: null, cpuPercent: null, memory: null, disk: null, gpus: [] } },
        { name: 'nas', error: 'SSH connection failed. Check connectivity.' }
      ]
    } }));
    await openDashboard(page);
    await page.getByRole('button', { name: 'Get server statistics' }).click();
    const ubuntu = page.locator('.server-stats-card').filter({ hasText: 'ubuntu' });
    await expect(ubuntu).toContainText('Ubuntu 24.04 LTS');
    await expect(ubuntu).toContainText('Linux 6.8.0');
    await expect(ubuntu).toContainText('12.5%');
    await expect(ubuntu).toContainText('1.0 GiB / 2.0 GiB (50.0%)');
    await expect(ubuntu).toContainText('Unavailable');
    await expect(page.locator('.server-stats-card').filter({ hasText: 'printer' }).locator('dd').first()).toHaveText('Unavailable');
    await expect(page.locator('.server-stats-card').filter({ hasText: 'nas' })).toContainText('SSH connection failed');
  });

  test('server statistics show actionable API errors', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    await page.route('**/api/server-stats', route => route.fulfill({ status: 503, json: { error: 'Inventory missing. Configure your servers.' } }));
    await openDashboard(page);
    await page.getByRole('button', { name: 'Get server statistics' }).click();
    await expect(page.getByRole('alert')).toContainText('Inventory missing');
  });

  test('Ollama card distinguishes defaults from installed models', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    await page.route('**/api/ollama/models', route => route.fulfill({ json: { models: ['qwen3:8b', 'custom:latest'] } }));
    await openDashboard(page);
    const models = page.getByRole('region', { name: 'Ollama models' });
    await expect(models).toContainText('qwen2.5-coder:7b');
    await expect(models).toContainText('qwen3:8b');
    await models.getByRole('button', { name: 'List installed models' }).click();
    await expect(models.locator('li')).toHaveText(['qwen3:8b', 'custom:latest']);
  });

  test('Ollama model list reports empty and unavailable results', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    let available = true;
    await page.route('**/api/ollama/models', route => available
      ? route.fulfill({ json: { models: [] } })
      : route.fulfill({ status: 503, json: { error: 'Check Ollama and SSH, then try again.' } }));
    await openDashboard(page);
    const models = page.getByRole('region', { name: 'Ollama models' });
    await models.getByRole('button', { name: 'List installed models' }).click();
    await expect(models).toContainText('No models installed');
    available = false;
    await models.getByRole('button', { name: 'List installed models' }).click();
    await expect(models.getByRole('alert')).toContainText('Check Ollama and SSH');
    await expect(models).not.toContainText('No models installed');
  });

  test('Ollama local check reports success, failure and retry', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    let response = { ok: false, reason: 'refused' };
    await page.route('**/api/ollama/local-check', route => route.fulfill({ json: response }));
    await openDashboard(page);
    const models = page.getByRole('region', { name: 'Ollama models' });
    await expect(models).toContainText('directly from the manager computer');
    await models.getByRole('button', { name: 'Check Ollama connection' }).click();
    await expect(models.getByRole('alert')).toContainText('refused the connection');
    await expect(models.getByRole('alert')).toContainText('UBUNTU_HOST');
    response = { ok: true, modelCount: 2 };
    await models.getByRole('button', { name: 'Check Ollama connection' }).click();
    await expect(models.getByRole('status')).toContainText('2 installed models');
    await expect(models.getByRole('status')).toContainText("does not verify Continue");
    await expect(models.getByRole('alert')).toHaveCount(0);
  });

  test('Ubuntu mounts check lists unmounted shares', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    let response = { ok: false, reason: 'unmounted', missingCount: 1, mounts: [
      { path: '/srv/Photo', source: '//nas/Photo', fstype: 'cifs', mounted: true },
      { path: '/srv/Home', source: '//nas/Home', fstype: 'cifs', mounted: false }
    ] };
    await page.route('**/api/mounts/check', route => route.fulfill({ json: response }));
    await openDashboard(page);
    const section = page.getByRole('region', { name: 'Ubuntu mounts test' });
    await section.getByRole('button', { name: 'Test Ubuntu network mounts' }).click();
    await expect(section.getByRole('alert')).toContainText('1 of 2 mounts are not mounted');
    await expect(section).toContainText('/srv/Home');
    response = { ok: false, reason: 'ssh' };
    await section.getByRole('button', { name: 'Test Ubuntu network mounts' }).click();
    await expect(section.getByRole('alert')).toContainText('SSH');
    response = { ok: true, mounts: [{ path: '/srv/Photo', source: '//nas/Photo', fstype: 'cifs', mounted: true }] };
    await section.getByRole('button', { name: 'Test Ubuntu network mounts' }).click();
    await expect(section.getByRole('status')).toContainText('All 1 network mounts are mounted');
  });

  test('TrueNAS NFS mapping check reports mismatch, errors and success on dashboard and Tests', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    await page.route('**/api/prereqs', route => route.fulfill({ json: { checks: [] } }));
    await page.route('**/api/server-stats', route => route.fulfill({ json: { servers: [] } }));
    let response = { ok: false, expectedUser: 'root', expectedGroup: 'wheel', exports: [
      { path: '/mnt/pool/data', ok: false, user: null, group: null, missing: false }
    ] };
    await page.route('**/api/nfs/maproot-check', route => route.fulfill({ json: response }));
    await openDashboard(page);
    let section = page.getByRole('region', { name: 'TrueNAS NFS Maproot test' });
    await section.getByRole('button', { name: 'Test TrueNAS NFS Maproot' }).click();
    await expect(section.getByRole('alert')).toContainText('missing or differ');
    await expect(section).toContainText('/mnt/pool/data');
    response = { ok: false, reason: 'ssh' };
    await section.getByRole('button', { name: 'Test TrueNAS NFS Maproot' }).click();
    await expect(section.getByRole('alert')).toContainText('SSH');
    response = { ok: true, expectedUser: 'root', expectedGroup: 'wheel', exports: [
      { path: '/mnt/pool/data', ok: true, user: 'root', group: 'wheel' }
    ] };
    await section.getByRole('button', { name: 'Test TrueNAS NFS Maproot' }).click();
    await expect(section.getByRole('status')).toContainText('root:wheel');
    await page.locator('button.tab:has-text("Tests")').click();
    section = page.getByRole('region', { name: 'TrueNAS NFS Maproot test' });
    await section.getByRole('button', { name: 'Test TrueNAS NFS Maproot' }).click();
    await expect(section.getByRole('status')).toContainText('All managed NFS mappings match');
  });

  test('Setup run-all starts the server-side chain without a typed confirmation', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    await page.route('**/api/setup/preflight', route => route.fulfill({ json: { ready: true, mode: 'wsl' } }));
    await page.route('**/api/setup/steps', route => route.fulfill({ json: {
      running: null,
      steps: [{ id: 'truenas-maintenance', label: '0. Configure TrueNAS', icon: 'x', description: 'Additive', target: 'truenas', mutating: true }]
    } }));
    const bodies = [];
    await page.route('**/api/setup/run-all', route => {
      bodies.push(route.request().postDataJSON());
      return route.fulfill({ json: { started: true } });
    });
    page.on('dialog', dialog => { expect(dialog.type()).toBe('confirm'); return dialog.accept(); });
    await openDashboard(page);
    await page.locator('button.tab:has-text("Setup")').click();
    await page.getByRole('button', { name: 'Dry-run all steps' }).click();
    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0]).toEqual({ check: true });
  });

  test('Ollama local check distinguishes manager connection failures', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    await page.route('**/api/ollama/local-check', route => route.abort());
    await openDashboard(page);
    const models = page.getByRole('region', { name: 'Ollama models' });
    await models.getByRole('button', { name: 'Check Ollama connection' }).click();
    await expect(models.getByRole('alert')).toContainText('Could not contact the manager');
  });

  test('Ollama card links to the Windows controller setup and starts a dry run', async ({ page }) => {
    await page.route('**/api/status', route => route.fulfill({ json: {} }));
    await page.route('**/api/setup/preflight', route => route.fulfill({ json: { ready: true, mode: 'wsl' } }));
    await page.route('**/api/setup/steps', route => route.fulfill({ json: {
      running: null,
      steps: [{ id: 'continue-windows', label: 'Configure Continue on this Windows PC', icon: '💻', description: 'Optional local setup', target: 'localhost', windowsController: true }]
    } }));
    let requestBody;
    await page.route('**/api/setup/continue-windows/run', route => {
      requestBody = route.request().postDataJSON();
      return route.fulfill({ json: { started: true } });
    });
    await openDashboard(page);
    await page.getByRole('button', { name: 'Set up Continue on the manager PC' }).click();
    const card = page.locator('.app-card').filter({ hasText: 'Configure Continue on this Windows PC' });
    await expect(card).toBeVisible();
    page.once('dialog', async dialog => {
      expect(dialog.message()).toContain('Windows PC running the manager');
      await dialog.accept();
    });
    await card.getByRole('button', { name: 'Dry-run' }).click();
    await expect.poll(() => requestBody).toEqual({ check: true });
    await expect(page.locator('button.tab.active')).toContainText('Console');
  });

  test('Continue setup is confirmed and defaults to dry run', async ({ page }) => {
      await page.route('**/api/status', route => route.fulfill({ json: {} }));
      await page.route('**/api/setup/preflight', route => route.fulfill({ json: { ready: true, mode: 'wsl' } }));
      await page.route('**/api/setup/steps', route => route.fulfill({ json: {
        running: null,
        steps: [{ id: 'continue-windows', label: 'Configure Continue on this Windows PC', icon: '💻', description: 'Optional local setup', target: 'localhost', windowsController: true }]
      } }));
      let requestBody;
      await page.route('**/api/setup/continue-windows/run', route => {
        requestBody = route.request().postDataJSON();
        return route.fulfill({ json: { started: true } });
      });
      await openDashboard(page);
      await page.getByRole('button', { name: 'Set up Continue on the manager PC' }).click();
      const card = page.locator('.app-card').filter({ hasText: 'Configure Continue on this Windows PC' });
      await expect(card).toBeVisible();
      page.once('dialog', async dialog => {
        expect(dialog.message()).toContain('Windows PC running the manager');
        expect(dialog.message()).toContain('install the IntelliJ plugin separately');
        await dialog.accept();
      });
      await card.getByRole('button', { name: 'Dry-run' }).click();
      await expect.poll(() => requestBody).toEqual({ check: true });
      await expect(page.locator('button.tab.active')).toContainText('Console');
    });

  test('Continue connection test handles missing model, success and manager failure on both tabs', async ({ page }) => {
      await page.route('**/api/status', route => route.fulfill({ json: {} }));
      let response = { ok: true, modelCount: 1, modelPresent: false };
      await page.route('**/api/ollama/continue-check', route => response
        ? route.fulfill({ json: response })
        : route.abort());
      await page.route('**/api/test/results', route => route.fulfill({ status: 404, json: {} }));
      await page.route('**/api/test/status', route => route.fulfill({ json: { running: false } }));
      await openDashboard(page);
      let check = page.getByRole('region', { name: 'Continue connection test' });
      await check.getByRole('button', { name: 'Test Continue connection' }).click();
      await expect(check.getByRole('alert')).toContainText('qwen3:8b is not installed');
      response = { ok: true, modelCount: 1, modelPresent: true };
      await check.getByRole('button', { name: 'Test Continue connection' }).click();
      await expect(check.getByRole('status')).toContainText('qwen3:8b is installed');
      await page.locator('button.tab:has-text("Tests")').click();
      check = page.getByRole('region', { name: 'Continue connection test' });
      await expect(check).toContainText('does not inspect Continue');
      response = null;
      await check.getByRole('button', { name: 'Test Continue connection' }).click();
      await expect(check.getByRole('alert')).toContainText('Could not contact the manager');
      response = { ok: false, reason: 'refused' };
      await check.getByRole('button', { name: 'Test Continue connection' }).click();
      await expect(check.getByRole('alert')).toContainText('Check UBUNTU_HOST');
  });

  test('Windows controller setup explains when it is unavailable', async ({ page }) => {
    await page.route('**/api/setup/preflight', route => route.fulfill({ json: { ready: true, mode: 'native' } }));
    await page.route('**/api/setup/steps', route => route.fulfill({ json: {
      running: null,
      steps: [{ id: 'continue-windows', label: 'Configure Continue on this Windows PC', icon: '💻', description: 'Optional local setup', target: 'localhost', windowsController: true, unavailable: 'Requires the manager on Windows with WSL.' }]
    } }));
    await page.goto('/');
    await page.locator('button.tab:has-text("Setup")').click();
    const card = page.locator('.app-card').filter({ hasText: 'Configure Continue on this Windows PC' });
    await expect(card).toContainText('Requires the manager on Windows with WSL');
    await expect(card.getByRole('button', { name: 'Dry-run' })).toBeDisabled();
  });
});

test.describe('Other tabs', () => {
  test('test runner restores running state after changing tabs', async ({ page }) => {
    await page.route('**/api/test/results', route => route.fulfill({ json: { stats: {}, suites: [] } }));
    await page.route('**/api/test/status', route => route.fulfill({ json: { running: true, lastError: null } }));
    await page.goto('/');
    await page.locator('button.tab:has-text("Tests")').click();
    await expect(page.getByRole('button', { name: 'Running Tests' })).toBeDisabled();
    await expect(page.getByRole('status')).toContainText('Tests are running');
    await page.locator('button.tab:has-text("Console")').click();
    await page.locator('button.tab:has-text("Tests")').click();
    await expect(page.getByRole('button', { name: 'Running Tests' })).toBeDisabled();
  });

  test('test runner shows a duplicate-run error and resynchronizes', async ({ page }) => {
    await page.route('**/api/test/results', route => route.fulfill({ json: { stats: {}, suites: [] } }));
    let active = false;
    await page.route('**/api/test/status', route => route.fulfill({ json: { running: active, lastError: null } }));
    await page.route('**/api/test/run', route => {
      active = true;
      return route.fulfill({ status: 409, json: { error: 'Tests are already running. Wait for them to finish.' } });
    });
    await page.goto('/');
    await page.locator('button.tab:has-text("Tests")').click();
    await page.getByRole('button', { name: 'Run All Tests' }).click();
    await expect(page.getByRole('alert')).toContainText('Tests are already running');
    await expect(page.getByRole('button', { name: 'Running Tests' })).toBeDisabled();
  });

  test('test runner shows failures and permits a retry', async ({ page }) => {
    await page.route('**/api/test/results', route => route.fulfill({ status: 404, json: {} }));
    await page.route('**/api/test/status', route => route.fulfill({ json: { running: false, lastError: null } }));
    await page.route('**/api/test/run', route => route.fulfill({ status: 500, json: { error: 'Check the manager logs, then try again.' } }));
    await page.goto('/');
    await page.locator('button.tab:has-text("Tests")').click();
    await page.getByRole('button', { name: 'Run All Tests' }).click();
    await expect(page.getByRole('alert')).toContainText('Check the manager logs');
    await expect(page.getByRole('button', { name: 'Run All Tests' })).toBeEnabled();
  });

  test('tests tab is accessible', async ({ page }) => {
    await page.goto('/');
    await page.locator('button.tab:has-text("Tests")').click();
    await expect(page.locator('button.tab.active:has-text("Tests")')).toBeVisible();
  });

  test('console tab is accessible', async ({ page }) => {
    await page.goto('/');
    await page.locator('button.tab:has-text("Console")').click();
    await expect(page.locator('.console')).toBeVisible();
  });
});

test.describe('Running apps are reachable on the LAN', () => {
  for (const app of APPS) {
    test(`${app.name} answers on its dashboard URL`, async () => {
      const { data: status } = await axios.get(`${BASE_URL}/api/status`);
      test.skip(!status[app.name], `${app.name} is not running`);

      const { data: config } = await axios.get(`${BASE_URL}/api/config`);
      const response = await axios.get(`${app.protocol}://${config.ubuntu_host}:${app.port}/`, {
        httpsAgent: insecure,
        maxRedirects: 0,
        timeout: 10000,
        validateStatus: () => true
      });
      expect([200, 301, 302, 303, 307, 308]).toContain(response.status);
    });
  }
});
