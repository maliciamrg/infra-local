import { test, expect } from '@playwright/test';
import axios from 'axios';
import https from 'https';

// Read-only suite: it never starts, stops or restarts a service.
const BASE_URL = 'http://localhost:3000';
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
});

test.describe('Other tabs', () => {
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
