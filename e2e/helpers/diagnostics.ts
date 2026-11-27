import { expect, type Page } from '@playwright/test';

export interface RuntimeGuard {
  pageErrors: string[];
  consoleErrors: string[];
  allowConsolePattern: (pattern: RegExp) => void;
  assertClean: () => void;
}

export function attachRuntimeGuard(page: Page): RuntimeGuard {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const allowlist: RegExp[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!allowlist.some((re) => re.test(text))) {
        consoleErrors.push(text);
      }
    }
  });

  return {
    pageErrors,
    consoleErrors,
    allowConsolePattern(pattern: RegExp) {
      allowlist.push(pattern);
    },
    assertClean() {
      expect(pageErrors, `Unexpected uncaught pageerror(s): ${pageErrors.join(' | ')}`).toEqual([]);
      expect(
        consoleErrors,
        `Unexpected console.error(s): ${consoleErrors.join(' | ')}`,
      ).toEqual([]);
    },
  };
}
