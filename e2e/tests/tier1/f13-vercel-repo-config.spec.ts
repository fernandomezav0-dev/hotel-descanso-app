import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { E2E_ROOT, REPO_ROOT } from '../../config/targets.js';

interface VercelConfig {
  outputDirectory?: string;
  rewrites?: Array<{ source: string; destination: string }>;
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

test.describe('Tier 1 — F13: Dual Independent Vercel Config & Clean Repo', () => {
  test('T1-F13-01: react/vercel.json parses cleanly and excludes /api/ from SPA fallback', async () => {
    const cfgPath = path.join(REPO_ROOT, 'react', 'vercel.json');
    expect(fs.existsSync(cfgPath)).toBe(true);
    const cfg = readJson<VercelConfig>(cfgPath);
    expect(Array.isArray(cfg.rewrites)).toBe(true);
    expect(cfg.rewrites!.length).toBeGreaterThan(0);

    const spaRewrite = cfg.rewrites!.find((r) => r.destination === '/index.html');
    expect(spaRewrite, 'react/vercel.json must define an SPA rewrite to /index.html').toBeDefined();
    expect(
      spaRewrite!.source,
      'react/vercel.json SPA rewrite must explicitly exclude /api/',
    ).toMatch(/\(\?!api|!.*api/);
  });

  test('T1-F13-02: angular/vercel.json parses cleanly, sets outputDirectory, and excludes /api/', async () => {
    const cfgPath = path.join(REPO_ROOT, 'angular', 'vercel.json');
    expect(fs.existsSync(cfgPath)).toBe(true);
    const cfg = readJson<VercelConfig>(cfgPath);
    expect(typeof cfg.outputDirectory).toBe('string');
    expect(cfg.outputDirectory!.length).toBeGreaterThan(0);
    expect(Array.isArray(cfg.rewrites)).toBe(true);

    const spaRewrite = cfg.rewrites!.find((r) => r.destination === '/index.html');
    expect(spaRewrite).toBeDefined();
    expect(spaRewrite!.source).toMatch(/\(\?!api|!.*api/);
  });

  test('T1-F13-03: Root .gitignore + e2e/.gitignore cover build, env, and Playwright artifact paths', async () => {
    const rootIgnore = fs.readFileSync(path.join(REPO_ROOT, '.gitignore'), 'utf8');
    const e2eIgnore = fs.readFileSync(path.join(E2E_ROOT, '.gitignore'), 'utf8');
    const combined = `${rootIgnore}\n${e2eIgnore}`;

    for (const requiredPattern of [
      'node_modules/',
      'dist/',
      '.angular/',
      '.vite/',
      '.vercel/',
      '.env',
      '.env.*',
      '!.env.example',
      '*.log',
      'test-results/',
      'playwright-report/',
    ]) {
      expect(combined, `Missing ignore pattern '${requiredPattern}'`).toContain(requiredPattern);
    }
  });

  test('T1-F13-04: Git tracks zero node_modules/ files and zero real .env secret files', async () => {
    const trackedNodeModules = execFileSync(
      'git',
      ['-C', REPO_ROOT, 'ls-files', '--', '*node_modules*'],
      { encoding: 'utf8' },
    ).trim();
    expect(trackedNodeModules).toBe('');

    const trackedEnv = execFileSync(
      'git',
      ['-C', REPO_ROOT, 'ls-files', '--', '*.env', '*.env.*'],
      { encoding: 'utf8' },
    )
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.endsWith('.env.example'));
    expect(trackedEnv).toEqual([]);
  });

  test('T1-F13-05: .env.example files and DEPLOYMENT_GUIDE.md exist without real secrets', async () => {
    for (const relPath of [
      '.env.example',
      'react/.env.example',
      'angular/.env.example',
      'e2e/.env.example',
      'DEPLOYMENT_GUIDE.md',
    ]) {
      const full = path.join(REPO_ROOT, relPath);
      expect(fs.existsSync(full), `Missing ${relPath}`).toBe(true);
      const content = fs.readFileSync(full, 'utf8');
      expect(content.length).toBeGreaterThan(40);
      expect(content).not.toMatch(/postgres:\/\/[^:\s]+:[^@\s<]{8,}@/i);
    }
  });
});
