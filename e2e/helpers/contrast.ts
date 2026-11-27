import { expect, type Page } from '@playwright/test';

export interface ContrastViolation {
  tag: string;
  text: string;
  fg: string;
  bg: string;
  ratio: number;
  required: number;
}

export interface ContrastAuditReport {
  checkedCount: number;
  colorScheme: string;
  isDarkClass: boolean;
  bodyBg: string;
  bodyColor: string;
  violations: ContrastViolation[];
}

export async function auditVisibleContrast(
  page: Page,
  scopeSelector = 'body',
  options: { includeDisabled?: boolean; allowEmpty?: boolean } = {},
): Promise<ContrastAuditReport> {
  const report = await page.evaluate(
    ({ scope, includeDisabled }) => {
      interface RGBA {
        r: number;
        g: number;
        b: number;
        a: number;
      }

      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const parseColor = (css: string): RGBA | null => {
        if (!css || css === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
        const m = css.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)/i);
        if (m) {
          return {
            r: Number(m[1]),
            g: Number(m[2]),
            b: Number(m[3]),
            a: m[4] !== undefined ? Number(m[4]) : 1,
          };
        }

        if (!ctx) return null;
        ctx.fillStyle = '#010203';
        ctx.fillStyle = css;
        const assigned1 = ctx.fillStyle;
        ctx.fillStyle = '#fefdfc';
        ctx.fillStyle = css;
        const assigned2 = ctx.fillStyle;
        if (assigned1 !== assigned2) return null;

        ctx.clearRect(0, 0, 1, 1);
        ctx.fillRect(0, 0, 1, 1);
        const data = ctx.getImageData(0, 0, 1, 1).data;
        return {
          r: data[0],
          g: data[1],
          b: data[2],
          a: data[3] / 255,
        };
      };

      const isElementHidden = (el: Element): boolean => {
        let cur: Element | null = el;
        while (cur) {
          const st = getComputedStyle(cur);
          if (
            st.display === 'none' ||
            st.visibility === 'hidden' ||
            Number(st.opacity) === 0
          ) {
            return true;
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const compositeOver = (fg: RGBA, bg: RGBA): RGBA => {
        const a = fg.a + bg.a * (1 - fg.a);
        if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
        return {
          r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
          g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
          b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
          a,
        };
      };

      const luminance = (c: RGBA): number => {
        const toLin = (v: number) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * toLin(c.r) + 0.7152 * toLin(c.g) + 0.0722 * toLin(c.b);
      };

      const contrastRatio = (c1: RGBA, c2: RGBA): number => {
        const l1 = luminance(c1);
        const l2 = luminance(c2);
        const bright = Math.max(l1, l2);
        const dark = Math.min(l1, l2);
        return (bright + 0.05) / (dark + 0.05);
      };

      const isDark = document.documentElement.classList.contains('dark');
      const rootFallback: RGBA = isDark
        ? { r: 15, g: 17, b: 23, a: 1 }
        : { r: 255, g: 255, b: 255, a: 1 };

      const resolveEffectiveBg = (el: Element): RGBA => {
        const chain: RGBA[] = [];
        let cur: Element | null = el;
        while (cur) {
          const bg = parseColor(getComputedStyle(cur).backgroundColor);
          if (bg && bg.a > 0.01) {
            chain.unshift(bg);
          }
          cur = cur.parentElement;
        }
        let acc = rootFallback;
        for (const layer of chain) {
          acc = compositeOver(layer, acc);
        }
        return { ...acc, a: 1 };
      };

      const container = document.querySelector(scope) || document.body;
      const candidates = Array.from(
        container.querySelectorAll(
          'h1,h2,h3,h4,p,a,button,label,input,select,textarea,td,th,span,[role="alert"],[role="status"]',
        ),
      );

      const violations: ContrastViolation[] = [];
      let checkedCount = 0;

      for (const el of candidates) {
        if (isElementHidden(el)) {
          continue;
        }
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        if (rect.width < 4 || rect.height < 4) continue;

        const isFormControl =
          el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA';
        const isDisabled =
          (el as HTMLButtonElement | HTMLInputElement).disabled === true ||
          el.getAttribute('aria-disabled') === 'true';
        if (isDisabled && !includeDisabled) continue;

        const ownText = isFormControl
          ? (el as HTMLInputElement).value || (el as HTMLInputElement).placeholder || el.tagName
          : Array.from(el.childNodes)
              .filter((n) => n.nodeType === Node.TEXT_NODE)
              .map((n) => n.textContent?.trim() || '')
              .join(' ')
              .trim();

        if (!ownText) continue;

        const fgRaw = parseColor(style.color);
        if (!fgRaw || fgRaw.a < 0.1) continue;
        const bg = resolveEffectiveBg(el);
        const fg = compositeOver(fgRaw, bg);

        const fontSize = parseFloat(style.fontSize) || 14;
        const fontWeight = parseInt(style.fontWeight, 10) || 400;
        const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
        const required = isDisabled ? 2.5 : isLarge ? 3.0 : 4.5;
        const ratio = contrastRatio(fg, bg);
        checkedCount += 1;

        if (ratio < required) {
          violations.push({
            tag: el.tagName.toLowerCase(),
            text: ownText.slice(0, 60),
            fg: `rgb(${Math.round(fg.r)},${Math.round(fg.g)},${Math.round(fg.b)})`,
            bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`,
            ratio: Number(ratio.toFixed(2)),
            required,
          });
        }
      }

      const rootStyle = getComputedStyle(document.documentElement);
      const bodyStyle = getComputedStyle(document.body);

      return {
        checkedCount,
        colorScheme: rootStyle.colorScheme || '',
        isDarkClass: isDark,
        bodyBg: bodyStyle.backgroundColor,
        bodyColor: bodyStyle.color,
        violations,
      };
    },
    { scope: scopeSelector, includeDisabled: options.includeDisabled ?? false },
  );

  if (!options.allowEmpty) {
    expect(
      report.checkedCount,
      'Expected visible text elements to be audited for contrast',
    ).toBeGreaterThan(0);
  }
  return report;
}

export async function assertDarkModeContrast(
  page: Page,
  scopeSelector = 'body',
): Promise<ContrastAuditReport> {
  const report = await auditVisibleContrast(page, scopeSelector, { allowEmpty: true });
  expect(report.isDarkClass, 'Expected <html> to have .dark class').toBe(true);
  expect(
    report.colorScheme.toLowerCase(),
    `Expected color-scheme to include 'dark', got '${report.colorScheme}'`,
  ).toContain('dark');
  expect(report.checkedCount, 'Expected visible text elements to be checked for contrast').toBeGreaterThan(0);
  expect(
    report.violations,
    `WCAG AA dark-mode contrast violations: ${JSON.stringify(report.violations, null, 2)}`,
  ).toEqual([]);
  return report;
}
