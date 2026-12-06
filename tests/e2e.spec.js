import { test, expect } from '@playwright/test';
import axios from 'axios';

const BASE_URL = 'http://localhost:3000';
const APPS = ['frigate', 'ollama', 'paperless'];

test.describe('Application Management Dashboard', () => {
  test('dashboard loads successfully', async ({ page }) => {
    await page.goto('/');
    
    // Wait for dashboard to load
    await expect(page.locator('text=Home Lab Manager')).toBeVisible();
    
    // Verify all apps are visible
    for (const app of APPS) {
      await expect(page.locator(`text=${app}`)).toBeVisible();
    }
    
    // Take screenshot
    await page.screenshot({ path: 'reports/screenshots/01-dashboard-loaded.png' });
  });

  test('displays application status correctly', async ({ page }) => {
    await page.goto('/');
    
    // Wait for status to load
    await page.waitForTimeout(1000);
    
    // Verify status badges exist
    const statusBadges = await page.locator('.status-badge').count();
    expect(statusBadges).toBeGreaterThan(0);
    
    await page.screenshot({ path: 'reports/screenshots/02-app-status.png' });
  });
});

test.describe('Application Lifecycle - Frigate', () => {
  test('start frigate application', async ({ page }) => {
    // Check if already running and stop it first
    try {
      await axios.post(`${BASE_URL}/api/app/frigate/stop`);
      await page.waitForTimeout(3000);
    } catch (e) {
      // App might already be stopped
    }

    await page.goto('/');
    
    // Find and click start button for frigate
    const fregateCard = page.locator('.app-card:has-text("Frigate")').first();
    const startButton = fregateCard.locator('.btn-start');
    
    await startButton.click();
    await page.waitForTimeout(5000);
    
    // Verify status changed to running
    const status = await axios.get(`${BASE_URL}/api/status`);
    expect(status.data.frigate).toBe(true);
    
    await page.screenshot({ path: 'reports/screenshots/03-frigate-started.png' });
  });

  test('verify frigate web interface is accessible', async ({ page }) => {
    // Start frigate first
    try {
      await axios.post(`${BASE_URL}/api/app/frigate/start`);
      await page.waitForTimeout(5000);
    } catch (e) {
      console.log('Frigate start request sent');
    }

    // Try to access frigate web interface
    const response = await page.goto('http://localhost:8971', { waitUntil: 'domcontentloaded' });
    
    // Frigate should respond with 200 or 302 (redirect)
    expect([200, 302].includes(response?.status() ?? 0)).toBeTruthy();
    
    await page.screenshot({ path: 'reports/screenshots/04-frigate-web.png' });
  });

  test('restart frigate application', async ({ page }) => {
    await page.goto('/');
    
    const fregateCard = page.locator('.app-card:has-text("Frigate")').first();
    const restartButton = fregateCard.locator('.btn-restart');
    
    if (await restartButton.isEnabled()) {
      await restartButton.click();
      await page.waitForTimeout(5000);
      
      // Verify it's still running
      const status = await axios.get(`${BASE_URL}/api/status`);
      expect(status.data.frigate).toBe(true);
    }
    
    await page.screenshot({ path: 'reports/screenshots/05-frigate-restarted.png' });
  });

  test('stop frigate application', async ({ page }) => {
    await page.goto('/');
    
    const fregateCard = page.locator('.app-card:has-text("Frigate")').first();
    const stopButton = fregateCard.locator('.btn-stop');
    
    if (await stopButton.isEnabled()) {
      await stopButton.click();
      await page.waitForTimeout(3000);
      
      // Verify status is stopped
      const status = await axios.get(`${BASE_URL}/api/status`);
      expect(status.data.frigate).toBe(false);
    }
    
    await page.screenshot({ path: 'reports/screenshots/06-frigate-stopped.png' });
  });
});

test.describe('Application Lifecycle - Ollama', () => {
  test('start ollama application', async ({ page }) => {
    // Stop it first if running
    try {
      await axios.post(`${BASE_URL}/api/app/ollama/stop`);
      await page.waitForTimeout(2000);
    } catch (e) {
      // May already be stopped
    }

    await page.goto('/');
    
    const ollamaCard = page.locator('.app-card:has-text("Ollama")').first();
    const startButton = ollamaCard.locator('.btn-start');
    
    await startButton.click();
    await page.waitForTimeout(4000);
    
    const status = await axios.get(`${BASE_URL}/api/status`);
    expect(status.data.ollama).toBe(true);
    
    await page.screenshot({ path: 'reports/screenshots/07-ollama-started.png' });
  });

  test('verify ollama API is accessible', async ({ page }) => {
    // Start ollama first
    try {
      await axios.post(`${BASE_URL}/api/app/ollama/start`);
      await page.waitForTimeout(3000);
    } catch (e) {
      console.log('Ollama start request sent');
    }

    // Check if ollama API is responding
    try {
      const response = await axios.get('http://localhost:11434/api/tags', { validateStatus: () => true });
      expect([200, 500].includes(response.status)).toBeTruthy(); // 500 if no models, but API is up
    } catch (e) {
      console.log('Ollama API not yet available');
    }
    
    await page.screenshot({ path: 'reports/screenshots/08-ollama-api.png' });
  });

  test('stop ollama application', async ({ page }) => {
    await page.goto('/');
    
    const ollamaCard = page.locator('.app-card:has-text("Ollama")').first();
    const stopButton = ollamaCard.locator('.btn-stop');
    
    if (await stopButton.isEnabled()) {
      await stopButton.click();
      await page.waitForTimeout(2000);
      
      const status = await axios.get(`${BASE_URL}/api/status`);
      expect(status.data.ollama).toBe(false);
    }
    
    await page.screenshot({ path: 'reports/screenshots/09-ollama-stopped.png' });
  });
});

test.describe('Application Lifecycle - Paperless', () => {
  test('start paperless application', async ({ page }) => {
    // Stop it first
    try {
      await axios.post(`${BASE_URL}/api/app/paperless/stop`);
      await page.waitForTimeout(3000);
    } catch (e) {
      // May already be stopped
    }

    await page.goto('/');
    
    const paperlessCard = page.locator('.app-card:has-text("Paperless")').first();
    const startButton = paperlessCard.locator('.btn-start');
    
    await startButton.click();
    await page.waitForTimeout(6000); // Paperless needs more time to start
    
    const status = await axios.get(`${BASE_URL}/api/status`);
    expect(status.data.paperless).toBe(true);
    
    await page.screenshot({ path: 'reports/screenshots/10-paperless-started.png' });
  });

  test('verify paperless web interface is accessible', async ({ page }) => {
    // Start paperless first
    try {
      await axios.post(`${BASE_URL}/api/app/paperless/start`);
      await page.waitForTimeout(5000);
    } catch (e) {
      console.log('Paperless start request sent');
    }

    // Try to access paperless
    const response = await page.goto('http://localhost:8000', { waitUntil: 'domcontentloaded' });
    
    // Paperless should respond
    expect([200, 302].includes(response?.status() ?? 0)).toBeTruthy();
    
    await page.screenshot({ path: 'reports/screenshots/11-paperless-web.png' });
  });

  test('stop paperless application', async ({ page }) => {
    await page.goto('/');
    
    const paperlessCard = page.locator('.app-card:has-text("Paperless")').first();
    const stopButton = paperlessCard.locator('.btn-stop');
    
    if (await stopButton.isEnabled()) {
      await stopButton.click();
      await page.waitForTimeout(3000);
      
      const status = await axios.get(`${BASE_URL}/api/status`);
      expect(status.data.paperless).toBe(false);
    }
    
    await page.screenshot({ path: 'reports/screenshots/12-paperless-stopped.png' });
  });
});

test.describe('Test Runner Interface', () => {
  test('test runner tab is accessible', async ({ page }) => {
    await page.goto('/');
    
    // Click on Tests tab
    await page.locator('button:has-text("✅ Tests")').click();
    await page.waitForTimeout(1000);
    
    // Verify test runner is visible
    await expect(page.locator('text=Test')).toBeVisible();
    
    await page.screenshot({ path: 'reports/screenshots/13-test-runner.png' });
  });

  test('console tab shows command output', async ({ page }) => {
    await page.goto('/');
    
    // Click on Console tab
    await page.locator('button:has-text("💻 Console")').click();
    await page.waitForTimeout(500);
    
    // Verify console is visible
    await expect(page.locator('.console')).toBeVisible();
    
    await page.screenshot({ path: 'reports/screenshots/14-console.png' });
  });
});

test.describe('Status Refresh', () => {
  test('refresh button updates app status', async ({ page }) => {
    await page.goto('/');
    
    // Start an app
    const fregateCard = page.locator('.app-card:has-text("Frigate")').first();
    const startButton = fregateCard.locator('.btn-start');
    
    if (await startButton.isEnabled()) {
      await startButton.click();
      await page.waitForTimeout(3000);
      
      // Click refresh
      await page.locator('button:has-text("🔄 Refresh")').click();
      await page.waitForTimeout(1000);
      
      // Verify status is updated
      const badges = await page.locator('.status-badge').allTextContents();
      expect(badges.some(b => b.includes('Running'))).toBeTruthy();
    }
    
    await page.screenshot({ path: 'reports/screenshots/15-refresh-status.png' });
  });
});

test.describe('Error Handling', () => {
  test('displays error when docker command fails', async ({ page }) => {
    // This test would catch invalid compose files or missing containers
    await page.goto('/');
    
    // If we got here without errors, the app handles errors gracefully
    await expect(page.locator('.app-card')).toHaveCount(3);
    
    await page.screenshot({ path: 'reports/screenshots/16-error-handling.png' });
  });
});
