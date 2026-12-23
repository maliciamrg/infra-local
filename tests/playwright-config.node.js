import { test } from 'node:test';
import assert from 'node:assert/strict';

test('dashboard tests use the current manager while standalone tests start their own', async () => {
  const previous = process.env.MANAGER_TEST_BASE_URL;
  try {
    delete process.env.MANAGER_TEST_BASE_URL;
    const standalone = (await import('../playwright.config.js?standalone')).default;
    assert.equal(standalone.use.baseURL, 'http://localhost:3000');
    assert.equal(standalone.webServer.reuseExistingServer, false);

    process.env.MANAGER_TEST_BASE_URL = 'http://localhost:39148';
    const dashboard = (await import('../playwright.config.js?dashboard')).default;
    assert.equal(dashboard.use.baseURL, 'http://localhost:39148');
    assert.equal(dashboard.webServer, undefined);
  } finally {
    if (previous === undefined) delete process.env.MANAGER_TEST_BASE_URL;
    else process.env.MANAGER_TEST_BASE_URL = previous;
  }
});
