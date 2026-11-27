import { defineConfig } from '@playwright/test';
import { TARGETS } from './config/targets.js';

const REACT_URL = TARGETS.react.baseURL;
const ANGULAR_URL = TARGETS.angular.baseURL;

// Windows defaults to preinstalled Microsoft Edge (`channel: 'msedge'`) so tests execute
// without requiring a separate Chromium binary download.
// Override with PW_USE_CHROMIUM=1 (after `npx.cmd playwright install chromium`) or PW_CHANNEL=<channel>.
const browserChannel =
  process.env.PW_USE_CHROMIUM === '1'
    ? undefined
    : process.env.PW_CHANNEL?.trim() || (process.platform === 'win32' ? 'msedge' : undefined);

const parityAndStaticFiles = [
  /f13-vercel-repo-config\.spec\.ts$/,
  /boundaries-vercel-config\.spec\.ts$/,
  /f14-f15-suite-parity\.spec\.ts$/,
  /parity-react-vs-angular\.spec\.ts$/,
];

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 8_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    headless: true,
    channel: browserChannel,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
  },
  projects: [
    {
      name: 'react',
      testIgnore: parityAndStaticFiles,
      use: {
        baseURL: REACT_URL,
      },
    },
    {
      name: 'angular',
      testIgnore: parityAndStaticFiles,
      use: {
        baseURL: ANGULAR_URL,
      },
    },
    {
      name: 'parity',
      testMatch: /f14-f15-suite-parity\.spec\.ts$|parity-react-vs-angular\.spec\.ts$/,
      grepInvert: /T1-F14-05/,
      use: {
        baseURL: REACT_URL,
      },
    },
    {
      name: 'static',
      testMatch:
        /f13-vercel-repo-config\.spec\.ts$|boundaries-vercel-config\.spec\.ts$|f14-f15-suite-parity\.spec\.ts$/,
      grep: /T1-F13-|T1-F14-05|T2-F13-/,
      use: {
        baseURL: REACT_URL,
      },
    },
  ],
});
