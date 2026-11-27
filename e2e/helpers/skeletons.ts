import { expect, type Page } from '@playwright/test';

export interface SkeletonObservation {
  sawSkeleton: boolean;
  sawBannedLoadingText: boolean;
  skeletonCountDuringLoad: number;
  skeletonCountAfterLoad: number;
}

const BANNED_LOADING_TEXT_RE =
  /cargando\s+(vista|habitaciones|reservas|datos|hu[eé]spedes|panel|informaci[oó]n)/i;

export async function captureSkeletonsDuringNavigation(
  page: Page,
  apiPattern: string | RegExp,
  actionFn: () => Promise<void>,
  delayMs = 700,
): Promise<SkeletonObservation> {
  let held = false;
  let heldAt = 0;
  let releaseRoute!: () => void;
  const routeHeld = new Promise<void>((resolve) => {
    releaseRoute = resolve;
  });

  const handler = async (route: Parameters<Parameters<Page['route']>[1]>[0]) => {
    if (!held) {
      held = true;
      heldAt = Date.now();
    }
    await routeHeld;
    await route.continue();
  };

  await page.route(apiPattern, handler);

  let sawBannedLoadingText = false;
  let maxExplicitSkeletons = 0;
  let maxPulseCandidates = 0;

  try {
    let actionError: unknown = null;
    const actionPromise = actionFn().catch((err) => {
      actionError = err;
    });

    const holdWaitDeadline = Date.now() + 15_000;
    while (true) {
      if (actionError) break;
      const now = Date.now();
      if (!held && now >= holdWaitDeadline) break;
      if (held && now >= heldAt + delayMs + 1_000) break;

      const snapshot = await page
        .evaluate(() => {
          const text = document.body?.innerText || '';
          const hasBanned =
            /cargando\s+(vista|habitaciones|reservas|datos|hu[eé]spedes|panel|informaci[oó]n)/i.test(
              text,
            ) || /^\s*cargando\.{0,3}\s*$/im.test(text);

          const isVisible = (el: Element): boolean => {
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
              return false;
            }
            const rect = el.getBoundingClientRect();
            return rect.width > 20 && rect.height > 8;
          };

          const explicit = Array.from(
            document.querySelectorAll(
              '[aria-busy="true"], [role="progressbar"], [class*="skeleton" i], [class*="shimmer" i], [data-skeleton]',
            ),
          ).filter((el) => {
            if (!isVisible(el)) return false;
            if (el.closest('header, nav') && !el.matches('[aria-busy="true"], [data-skeleton]')) {
              return false;
            }
            return true;
          });

          const pulseOnly = Array.from(
            document.querySelectorAll('[class*="animate-pulse" i], div, span, section'),
          ).filter((el) => {
            if (!isVisible(el)) return false;
            if (el.closest('header, nav')) return false;
            const cls = typeof el.className === 'string' ? el.className : '';
            if (/skeleton|shimmer/i.test(cls)) return false;
            const style = getComputedStyle(el);
            const hasPulseClass = /animate-pulse/i.test(cls);
            const hasEmptyAnim = style.animationName !== 'none' && (el.textContent?.trim() || '') === '';
            return hasPulseClass || hasEmptyAnim;
          });

          return {
            hasBanned,
            explicitCount: new Set(explicit).size,
            pulseCount: new Set(pulseOnly).size,
          };
        })
        .catch(() => ({ hasBanned: false, explicitCount: 0, pulseCount: 0 }));

      if (snapshot.hasBanned) {
        sawBannedLoadingText = true;
      }
      if (snapshot.explicitCount > maxExplicitSkeletons) {
        maxExplicitSkeletons = snapshot.explicitCount;
      }
      if (snapshot.pulseCount > maxPulseCandidates) {
        maxPulseCandidates = snapshot.pulseCount;
      }
      if (held && maxExplicitSkeletons > 0 && Date.now() >= heldAt + delayMs) {
        break;
      }
      await page.waitForTimeout(60);
    }

    releaseRoute();
    await actionPromise;
    if (actionError) throw actionError;
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.waitForTimeout(150);
  } finally {
    releaseRoute();
    await page.unroute(apiPattern, handler).catch(() => undefined);
  }

  const afterLoad = await page.evaluate(() => {
    const text = document.body?.innerText || '';
    const hasBanned =
      /cargando\s+(vista|habitaciones|reservas|datos|hu[eé]spedes|panel|informaci[oó]n)/i.test(
        text,
      ) || /^\s*cargando\.{0,3}\s*$/im.test(text);

    const isVisible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const activeSkeletons = Array.from(
      document.querySelectorAll(
        '[aria-busy="true"], [role="progressbar"], [class*="skeleton" i], [class*="shimmer" i], [data-skeleton]',
      ),
    ).filter((el) => {
      if (!isVisible(el)) return false;
      if (el.closest('header, nav') && !el.matches('[aria-busy="true"], [data-skeleton]')) {
        return false;
      }
      return true;
    });

    const remainingPulse = Array.from(
      document.querySelectorAll('[class*="animate-pulse" i], div, span, section'),
    ).filter((el) => {
      if (!isVisible(el)) return false;
      if (el.closest('header, nav')) return false;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 20 || rect.height <= 8) return false;
      const cls = typeof el.className === 'string' ? el.className : '';
      if (/skeleton|shimmer/i.test(cls)) return false;
      const style = getComputedStyle(el);
      return /animate-pulse/i.test(cls) || (style.animationName !== 'none' && (el.textContent?.trim() || '') === '');
    });

    return {
      hasBanned,
      remainingExplicit: activeSkeletons.length,
      remainingPulse: remainingPulse.length,
    };
  });

  if (afterLoad.hasBanned) {
    sawBannedLoadingText = true;
  }

  const sawTransientPulse = maxPulseCandidates > 0 && afterLoad.remainingPulse < maxPulseCandidates;
  const maxSkeletonsSeen =
    maxExplicitSkeletons > 0
      ? maxExplicitSkeletons + (sawTransientPulse ? maxPulseCandidates : 0)
      : sawTransientPulse
        ? maxPulseCandidates
        : 0;

  const observation: SkeletonObservation = {
    sawSkeleton: maxExplicitSkeletons > 0 || sawTransientPulse,
    sawBannedLoadingText,
    skeletonCountDuringLoad: maxSkeletonsSeen,
    skeletonCountAfterLoad: afterLoad.remainingExplicit,
  };

  expect(
    observation.sawBannedLoadingText,
    `Forbidden plain loading text matching ${String(BANNED_LOADING_TEXT_RE)} was rendered`,
  ).toBe(false);
  expect(
    observation.sawSkeleton,
    `Expected >= 1 visual skeleton placeholder during throttled request matching ${String(apiPattern)}`,
  ).toBe(true);

  return observation;
}
