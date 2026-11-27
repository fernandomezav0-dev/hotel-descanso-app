import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { REPO_ROOT } from '../../config/targets.js';

interface VercelConfig {
  outputDirectory?: string;
  rewrites?: Array<{ source: string; destination: string }>;
}

function vercelSourceMatches(sourcePattern: string, pathname: string): boolean {
  // Vercel rewrite sources use path-to-regexp / regex syntax like '/((?!api/).*)' or '/:path((?!api/).*)'
  const normalized = sourcePattern
    .replace(/^\/:[^(/]+\((.*)\)$/, '/$1')
    .replace(/^\^?/, '^')
    .replace(/\$?$/, '$');
  const re = new RegExp(normalized);
  return re.test(pathname);
}

test.describe('Tier 2 — F13 Boundaries: Vercel Rewrites & Clean Packaging', () => {
  test('T2-F13-01: react/vercel.json SPA rewrite matches /ingresar and skips /api/health & /api/admin/metrics', async () => {
    const cfg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'react', 'vercel.json'), 'utf8'),
    ) as VercelConfig;
    const spa = cfg.rewrites?.find((r) => r.destination === '/index.html');
    expect(spa).toBeDefined();

    expect(vercelSourceMatches(spa!.source, '/ingresar')).toBe(true);
    expect(vercelSourceMatches(spa!.source, '/mis-reservas')).toBe(true);
    expect(vercelSourceMatches(spa!.source, '/api/health')).toBe(false);
    expect(vercelSourceMatches(spa!.source, '/api/admin/metrics')).toBe(false);
  });

  test('T2-F13-02: angular/vercel.json SPA rewrite matches /mis-reservas and skips /api/health & /api/my/reservations', async () => {
    const cfg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'angular', 'vercel.json'), 'utf8'),
    ) as VercelConfig;
    const spa = cfg.rewrites?.find((r) => r.destination === '/index.html');
    expect(spa).toBeDefined();

    expect(vercelSourceMatches(spa!.source, '/mis-reservas')).toBe(true);
    expect(vercelSourceMatches(spa!.source, '/nosotros')).toBe(true);
    expect(vercelSourceMatches(spa!.source, '/api/health')).toBe(false);
    expect(vercelSourceMatches(spa!.source, '/api/my/reservations')).toBe(false);
  });

  test('T2-F13-03: .env.example templates contain no real database passwords or secret tokens', async () => {
    for (const rel of ['.env.example', 'react/.env.example', 'angular/.env.example', 'e2e/.env.example']) {
      const full = path.join(REPO_ROOT, rel);
      expect(fs.existsSync(full), `Expected ${rel} to exist`).toBe(true);
      const body = fs.readFileSync(full, 'utf8');
      expect(body).not.toMatch(/postgres:\/\/[a-z0-9_]+:[A-Za-z0-9]{12,}@/i);
      expect(body).not.toMatch(/AUTH_SECRET=[A-Za-z0-9+/=]{24,}/);
    }
  });

  test('T2-F13-04: e2e/ and e2e-artifacts/ are never referenced in react/package.json or angular/package.json', async () => {
    const reactPkg = fs.readFileSync(path.join(REPO_ROOT, 'react', 'package.json'), 'utf8');
    const angularPkg = fs.readFileSync(path.join(REPO_ROOT, 'angular', 'package.json'), 'utf8');

    expect(reactPkg).not.toMatch(/e2e|playwright/i);
    expect(angularPkg).not.toMatch(/e2e|playwright/i);
  });

  test('T2-F13-05: DEPLOYMENT_GUIDE.md documents missing credentials notice and dual Vercel Root Directory setup', async () => {
    const guidePath = path.join(REPO_ROOT, 'DEPLOYMENT_GUIDE.md');
    expect(fs.existsSync(guidePath)).toBe(true);
    const guide = fs.readFileSync(guidePath, 'utf8');
    expect(guide).toMatch(/Root Directory/i);
    expect(guide).toMatch(/react/i);
    expect(guide).toMatch(/angular/i);
    expect(guide).toMatch(/DATABASE_URL|POSTGRES_URL/);
    expect(guide).toMatch(/AUTH_SECRET/);
    expect(guide).toMatch(/ADMIN_PASSWORD/);
  });
});
