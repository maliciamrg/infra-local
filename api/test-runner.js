export function createTestRunner({ execute, emit }) {
  let running = false;
  let lastError = null;

  return {
    status: () => ({ running, lastError }),
    async run() {
      if (running) return { conflict: true };
      running = true;
      lastError = null;
      emit('test:start');
      try {
        const results = await execute();
        running = false;
        emit('test:complete', { success: true });
        return { results };
      } catch (error) {
        console.error('Test run failed:', error);
        lastError = 'Could not complete the test run. Check the manager logs and Playwright installation, then try again.';
        running = false;
        emit('test:error', { error: lastError });
        return { error: lastError };
      }
    }
  };
}
