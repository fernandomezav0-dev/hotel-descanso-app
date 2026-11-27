import { expect, type Locator, type Page } from '@playwright/test';
import { ROUTES, STORAGE_KEYS } from '../config/targets.js';

export interface GuestFormInput {
  name: string;
  paternal: string;
  maternal: string;
  dni: string;
  phone: string;
  email: string;
  password: string;
}

export async function gotoHome(page: Page): Promise<void> {
  await page.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => undefined);
}

export async function getNavbarLinksText(page: Page): Promise<string[]> {
  const nav = page.locator('header, nav').first();
  await expect(nav).toBeVisible();
  const texts = await nav.locator('a, button').allInnerTexts();
  return texts.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

export async function findThemeToggle(page: Page): Promise<Locator> {
  const nav = page.locator('header, nav').first();
  const toggle = nav
    .locator('button')
    .filter({ hasText: /tema|oscuro|claro|dark|light|modo/i })
    .or(
      nav.locator(
        'button[aria-label*="tema" i], button[aria-label*="oscuro" i], button[aria-label*="claro" i], button[aria-label*="modo" i], button[title*="tema" i], button[title*="oscuro" i], button[title*="claro" i], button[title*="modo" i]',
      ),
    )
    .filter({ visible: true })
    .first();
  await expect(toggle).toBeVisible();
  return toggle;
}

async function waitForThemeTransition(page: Page): Promise<void> {
  await page.waitForTimeout(220);
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          document
            .getAnimations()
            .filter(
              (anim) =>
                anim.playState === 'running' &&
                anim.effect?.getTiming().iterations !== Infinity,
            ).length,
        ),
      { timeout: 3000 },
    )
    .toBe(0)
    .catch(() => undefined);
}

export async function toggleDarkMode(page: Page): Promise<boolean> {
  const toggle = await findThemeToggle(page);
  await toggle.click();
  await waitForThemeTransition(page);
  return await page.evaluate(() => document.documentElement.classList.contains('dark'));
}

export async function isDarkModeActive(page: Page): Promise<boolean> {
  return await page.evaluate(() => document.documentElement.classList.contains('dark'));
}

export async function ensureDarkMode(page: Page, desiredDark = true): Promise<void> {
  const current = await isDarkModeActive(page);
  if (current !== desiredDark) {
    await toggleDarkMode(page);
  }
  await expect
    .poll(() => isDarkModeActive(page))
    .toBe(desiredDark);
}

export async function getThemeStorage(page: Page): Promise<string | null> {
  return await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEYS.theme);
}

export async function getBookingDraftRaw(page: Page): Promise<string | null> {
  return await page.evaluate(
    (key) => window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key),
    STORAGE_KEYS.bookingDraft,
  );
}

const ENTITY_CONTAINER_SELECTOR = 'tr, article, [role="listitem"], li, section, div';

export interface FindEntityContainerOptions {
  buttonName?: RegExp;
  expectedText?: RegExp;
  allowNoButtonFallback?: boolean;
  timeoutMs?: number;
}

interface SerializedRegex {
  source: string;
  flags: string;
}

function serializePattern(pattern: string | RegExp): { type: 'string'; value: string } | { type: 'regex'; regex: SerializedRegex } {
  if (typeof pattern === 'string') {
    return { type: 'string', value: pattern };
  }
  return {
    type: 'regex',
    regex: { source: pattern.source, flags: pattern.flags.replace(/g/g, '') },
  };
}

function isPageScope(scope: Page | Locator): scope is Page {
  return 'goto' in scope && typeof scope.goto === 'function';
}

export async function findEntityContainer(
  scope: Page | Locator,
  text: string | RegExp,
  options: FindEntityContainerOptions = {},
): Promise<Locator> {
  const timeoutMs = options.timeoutMs ?? 8000;
  await scope.getByText(text).first().waitFor({ state: 'visible', timeout: timeoutMs });

  const textSpec = serializePattern(text);
  const buttonSpec = options.buttonName
    ? { source: options.buttonName.source, flags: options.buttonName.flags.replace(/g/g, '') }
    : null;
  const expectedSpec = options.expectedText
    ? { source: options.expectedText.source, flags: options.expectedText.flags.replace(/g/g, '') }
    : null;

  const locateIndex = async (): Promise<number> => {
    const args = {
      textSpec,
      buttonSpec,
      expectedSpec,
      allowNoButtonFallback: options.allowNoButtonFallback ?? false,
      candidateSelector: ENTITY_CONTAINER_SELECTOR,
    };

    const evaluateFn = (
      root: Element,
      arg: typeof args,
    ): number => {
      const matchSpec = (
        haystack: string,
        spec: { type: 'string'; value: string } | { type: 'regex'; regex: SerializedRegex },
      ): boolean => {
        const normalized = haystack.replace(/\s+/g, ' ').trim();
        if (spec.type === 'string') {
          return normalized.includes(spec.value);
        }
        return new RegExp(spec.regex.source, spec.regex.flags).test(normalized);
      };

      const matchRegex = (haystack: string, r: SerializedRegex): boolean =>
        new RegExp(r.source, r.flags).test(haystack.replace(/\s+/g, ' ').trim());

      const isVisible = (el: Element): boolean => {
        let cur: Element | null = el;
        while (cur) {
          const st = getComputedStyle(cur);
          if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) {
            return false;
          }
          cur = cur.parentElement;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };

      const getElText = (el: Element): string =>
        ((el as HTMLElement).innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();

      const hasMatchingButton = (el: Element, btn: SerializedRegex): boolean => {
        const controls = Array.from(el.querySelectorAll('button, [role="button"], a'));
        return controls.some((ctrl) => {
          if (!isVisible(ctrl)) return false;
          const label = [
            getElText(ctrl),
            ctrl.getAttribute('aria-label') || '',
            ctrl.getAttribute('title') || '',
          ].join(' ');
          return matchRegex(label, btn);
        });
      };

      const isVisibleWithin = (el: Element, boundary: Element): boolean => {
        let cur: Element | null = el;
        while (cur) {
          const st = getComputedStyle(cur);
          if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) {
            return false;
          }
          if (cur === boundary) break;
          cur = cur.parentElement;
        }
        return true;
      };

      const getTextExcludingButtons = (el: Element): string => {
        const parts: string[] = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(parent.tagName)) {
              return NodeFilter.FILTER_REJECT;
            }
            const btn = parent.closest('button, [role="button"]');
            if (btn && el.contains(btn)) {
              return NodeFilter.FILTER_REJECT;
            }
            if (!isVisibleWithin(parent, el)) {
              return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
          },
        });
        let current: Node | null;
        while ((current = walker.nextNode())) {
          const txt = (current.nodeValue ?? '').replace(/\s+/g, ' ').trim();
          if (txt) parts.push(txt);
        }
        return parts.join(' ');
      };

      const ALWAYS_CONTAINER_TAGS = new Set([
        'TABLE',
        'TBODY',
        'THEAD',
        'TFOOT',
        'MAIN',
        'BODY',
        'HTML',
      ]);
      const ALWAYS_CONTAINER_ROLES = new Set(['list', 'grid', 'table', 'rowgroup']);
      const SEMANTIC_ITEM_SELECTOR = 'tr, article, [role="listitem"], [role="row"]';

      const PRICE_FRAGMENT_RE =
        /^(?:(?:precio|total|tarifa|desde)\s*:?\s*)?(?:[$€£]|s\/\.?|usd|pen)\s*\d+(?:[.,]\d+)?(?:\s*\/\s*(?:noche|noches|d[ií]a|d[ií]as|mes|persona))?$/i;

      const STANDALONE_STATUS_RE =
        /^(?:estado\s*:?\s*)?(?:Disponible|Ocupada|Mantenimiento|No disponible|Pendiente|Confirmada|En curso|Completada|Anulada|Activo|Hospedado)$/i;

      const STANDALONE_STATUS_TOKEN_RE =
        /\b(?:Disponible|Ocupada|Mantenimiento|No disponible|Pendiente|Confirmada|En curso|Completada|Anulada|Activo|Hospedado)\b/gi;

      const hasStandaloneStatusBadge = (el: Element): boolean => {
        const candidates = Array.from(el.querySelectorAll('span, small, strong, b, td, th, p, div'));
        for (const node of candidates) {
          if (!isVisibleWithin(node, el)) continue;
          const btn = node.closest('button, [role="button"]');
          if (btn && el.contains(btn)) continue;
          if (node.querySelector('button, [role="button"]') !== null) continue;
          const txt = getTextExcludingButtons(node);
          if (txt && STANDALONE_STATUS_RE.test(txt)) {
            return true;
          }
        }
        return false;
      };

      const isDirectMultiItemGrid = (el: Element): boolean => {
        if (
          ALWAYS_CONTAINER_TAGS.has(el.tagName) ||
          ALWAYS_CONTAINER_ROLES.has((el.getAttribute('role') ?? '').toLowerCase())
        ) {
          return true;
        }

        const nestedSemanticItems = Array.from(
          el.querySelectorAll(SEMANTIC_ITEM_SELECTOR),
        ).filter((item) => item !== el && isVisible(item));
        if (nestedSemanticItems.length >= 2) {
          return true;
        }

        if (el.tagName === 'UL' || el.tagName === 'OL') {
          const listItems = Array.from(el.children).filter(
            (c) => c.tagName === 'LI' && isVisible(c),
          );
          if (
            listItems.length >= 2 &&
            listItems.some(
              (li) =>
                li.querySelector('button, [role="button"]') !== null ||
                hasStandaloneStatusBadge(li),
            )
          ) {
            return true;
          }
        }

        if (el.matches(SEMANTIC_ITEM_SELECTOR) || el.tagName === 'LI') {
          return false;
        }

        const containerChildren = Array.from(el.children).filter(
          (c) => c.matches('div, section, article, tr, li') && isVisible(c),
        );
        if (containerChildren.length < 2) {
          return false;
        }

        // 1. Repeated visible button labels across >= 2 direct children
        const buttonLabelCounts = new Map<string, number>();
        for (const c of containerChildren) {
          const labelsInChild = new Set<string>();
          c.querySelectorAll('button, [role="button"]').forEach((btn) => {
            if (!isVisible(btn)) return;
            const lbl = [
              getElText(btn),
              btn.getAttribute('aria-label') || '',
              btn.getAttribute('title') || '',
            ]
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim()
              .toLowerCase();
            if (lbl) labelsInChild.add(lbl);
          });
          for (const lbl of labelsInChild) {
            buttonLabelCounts.set(lbl, (buttonLabelCounts.get(lbl) ?? 0) + 1);
          }
        }
        if (Array.from(buttonLabelCounts.values()).some((count) => count >= 2)) {
          return true;
        }

        const childInfos = containerChildren.map((c) => {
          const nbText = getTextExcludingButtons(c);
          const hasEntityText = nbText.length > 0 && !PRICE_FRAGMENT_RE.test(nbText);
          const hasBtn = Array.from(c.querySelectorAll('button, [role="button"]')).some(isVisible);

          const visibleHeadings = Array.from(
            c.querySelectorAll('h1, h2, h3, h4, h5, h6'),
          ).filter((h) => {
            if (!isVisibleWithin(h, c)) return false;
            const btn = h.closest('button, [role="button"]');
            return !(btn && c.contains(btn));
          });
          const primaryHeading = visibleHeadings[0] ?? null;
          const primaryHeadingText = primaryHeading ? getTextExcludingButtons(primaryHeading) : '';
          const entityHeadingTag =
            primaryHeading && primaryHeadingText && !PRICE_FRAGMENT_RE.test(primaryHeadingText)
              ? primaryHeading.tagName
              : null;

          const hasBadge = hasStandaloneStatusBadge(c);
          const textWithoutStatus = nbText
            .replace(STANDALONE_STATUS_TOKEN_RE, '')
            .replace(/\s+/g, ' ')
            .trim();
          const hasEntityAndStatus =
            hasBadge && textWithoutStatus.length > 0 && !PRICE_FRAGMENT_RE.test(textWithoutStatus);

          return {
            hasHeading: visibleHeadings.length > 0,
            entityHeadingTag,
            hasEntityText,
            hasBtn,
            hasBadge,
            hasEntityAndStatus,
            nbText,
          };
        });

        // 2. Same-level non-price heading parity across >= 2 direct children
        const headingGroups = new Map<string, typeof childInfos>();
        for (const info of childInfos) {
          if (info.entityHeadingTag) {
            const list = headingGroups.get(info.entityHeadingTag) ?? [];
            list.push(info);
            headingGroups.set(info.entityHeadingTag, list);
          }
        }
        const hasBareButtonFooter = childInfos.some(
          (info) => info.hasBtn && info.nbText.length === 0,
        );
        for (const group of headingGroups.values()) {
          if (group.length < 2) continue;
          const activeCount = group.filter((info) => info.hasBtn || info.hasBadge).length;
          if (activeCount >= 2 || !hasBareButtonFooter) {
            return true;
          }
        }

        // 3. Standalone status badge + remaining entity text parity across >= 2 direct children
        if (childInfos.filter((info) => info.hasEntityAndStatus).length >= 2) {
          return true;
        }

        // 4. Headingless peer button+entity items
        if (
          childInfos.every((info) => !info.hasHeading) &&
          childInfos.filter((info) => info.hasBtn && info.hasEntityText).length >= 2
        ) {
          return true;
        }

        return false;
      };

      const containsMultiItemWrapper = (el: Element): boolean => {
        if (isDirectMultiItemGrid(el)) return true;
        const descendants = Array.from(el.querySelectorAll('table, tbody, ul, ol, section, div'));
        return descendants.some(
          (d) => matchSpec(getElText(d), arg.textSpec) && isDirectMultiItemGrid(d),
        );
      };

      const allCandidates = Array.from(root.querySelectorAll(arg.candidateSelector));
      const semanticTags = new Set(['TR', 'ARTICLE', 'LI']);

      const pickInnermost = (requireBtn: SerializedRegex | null): number => {
        const matchesFilter = (el: Element): boolean => {
          if (!isVisible(el)) return false;
          if (containsMultiItemWrapper(el)) return false;
          const textVal = getElText(el);
          if (!matchSpec(textVal, arg.textSpec)) return false;
          if (arg.expectedSpec && !matchRegex(textVal, arg.expectedSpec)) return false;
          if (requireBtn && !hasMatchingButton(el, requireBtn)) return false;
          return true;
        };

        const semanticMatches = allCandidates.filter(
          (el) =>
            (semanticTags.has(el.tagName) || el.getAttribute('role') === 'listitem') &&
            matchesFilter(el),
        );

        if (semanticMatches.length > 0) {
          const innermostSemantic = semanticMatches.find(
            (el) => !semanticMatches.some((other) => other !== el && el.contains(other)),
          );
          if (innermostSemantic) {
            return allCandidates.indexOf(innermostSemantic);
          }
        }

        const genericMatches = allCandidates.filter((el) => matchesFilter(el));
        if (genericMatches.length > 0) {
          const innermost = genericMatches.find(
            (el) => !genericMatches.some((other) => other !== el && el.contains(other)),
          );
          if (innermost) {
            return allCandidates.indexOf(innermost);
          }
        }

        return -1;
      };

      const primary = pickInnermost(arg.buttonSpec);
      if (primary >= 0) return primary;
      if (arg.buttonSpec && arg.allowNoButtonFallback) {
        return pickInnermost(null);
      }
      return -1;
    };

    if (isPageScope(scope)) {
      return await scope.locator('body').evaluate(evaluateFn, args);
    }
    return await scope.evaluate(evaluateFn, args);
  };

  let matchedIdx = -1;
  await expect
    .poll(
      async () => {
        matchedIdx = await locateIndex();
        return matchedIdx;
      },
      {
        timeout: timeoutMs,
        message: `Expected innermost entity container matching ${String(text)}`,
      },
    )
    .toBeGreaterThanOrEqual(0);

  return scope.locator(ENTITY_CONTAINER_SELECTOR).nth(matchedIdx);
}

export async function openFirstAvailableRoomBooking(
  page: Page,
  entry: string,
  exit: string,
  observations = '',
  roomNumber?: string,
): Promise<Locator> {
  const catalog = page.locator('#habitaciones');
  await catalog.scrollIntoViewIfNeeded();

  const btnRegex = /reservar|seleccionar|ver|elegir|detalles/i;
  const targetCard = await findEntityContainer(
    catalog,
    roomNumber ?? /Disponible/i,
    { buttonName: btnRegex },
  );

  await expect(targetCard).toBeVisible();
  await targetCard.getByRole('button', { name: btnRegex }).first().click();

  const dialog = page.getByRole('dialog').or(page.locator('#habitaciones form, [role="dialog"]')).first();
  await expect(dialog).toBeVisible();

  const dateInputs = dialog.locator('input[type="date"]');
  if ((await dateInputs.count()) >= 2) {
    await dateInputs.nth(0).fill(entry);
    await dateInputs.nth(1).fill(exit);
  } else {
    const entryField = dialog
      .getByLabel(/entrada|check-in|ingreso|fecha inicio/i)
      .or(dialog.locator('input[name*="entry" i], input[name*="entrada" i]'))
      .first();
    const exitField = dialog
      .getByLabel(/salida|check-out|egreso|fecha fin/i)
      .or(dialog.locator('input[name*="exit" i], input[name*="salida" i]'))
      .first();
    await entryField.fill(entry);
    await exitField.fill(exit);
  }

  if (observations) {
    const obsField = dialog
      .getByLabel(/observaciones|notas|comentarios/i)
      .or(dialog.locator('textarea, input[name*="observ" i], input[placeholder*="observ" i]'))
      .first();
    await obsField.fill(observations);
  }

  return dialog;
}

export async function clickConfirmBookingInModal(scope: Locator | Page): Promise<void> {
  await scope
    .getByRole('button', { name: /confirmar reserva/i })
    .first()
    .click();
}

export async function loginViaUi(
  page: Page,
  identifier: string,
  password: string,
  options: { adminTab?: boolean; navigateIfNeeded?: boolean; waitForSession?: boolean } = {},
): Promise<void> {
  if (options.navigateIfNeeded !== false && !page.url().includes('/ingresar')) {
    await page.goto(ROUTES.auth, { waitUntil: 'domcontentloaded' });
  }

  if (options.adminTab) {
    const adminTab = page.getByRole('tab', { name: /administrativo|admin/i }).or(
      page.getByRole('button', { name: /acceso administrativo|administrador|admin/i }),
    );
    if ((await adminTab.count()) > 0) {
      await adminTab.first().click();
    }
  } else {
    const loginTab = page.getByRole('tab', { name: /iniciar sesi[oó]n|ingresar/i }).or(
      page.getByRole('button', { name: /iniciar sesi[oó]n|ya tengo cuenta/i }),
    );
    if ((await loginTab.count()) > 0) {
      await loginTab.first().click();
    }
  }

  const form = page.locator('form').first();
  await expect(form).toBeVisible();

  const idInput = form
    .getByLabel(/correo|email|usuario|identificador/i)
    .or(form.locator('input[type="email"], input[name*="identifier" i], input[name*="email" i], input[name*="user" i], input[type="text"]'))
    .first();
  const pwInput = form
    .getByLabel(/contrase[nñ]a|password|clave/i)
    .or(form.locator('input[type="password"]'))
    .first();

  await idInput.fill(identifier);
  await pwInput.fill(password);

  const submitBtn = form
    .getByRole('button', { name: /ingresar|iniciar sesi[oó]n|entrar|acceder/i })
    .first();

  const [loginResp] = await Promise.all([
    page.waitForResponse(
      (resp) => resp.url().includes('/api/auth/login') && resp.request().method() === 'POST',
    ),
    submitBtn.click(),
  ]);

  if (options.waitForSession !== false && loginResp.status() < 400) {
    await expect
      .poll(
        async () => {
          const currentPathname = new URL(page.url()).pathname;
          const hasLogout = await page
            .locator('header, nav')
            .first()
            .getByRole('button', { name: /salir|cerrar sesi[oó]n/i })
            .first()
            .isVisible()
            .catch(() => false);
          return currentPathname !== ROUTES.auth || hasLogout;
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  }
}

export async function registerGuestViaUi(
  page: Page,
  guest: GuestFormInput,
  options: { navigateIfNeeded?: boolean; waitForSession?: boolean } = {},
): Promise<void> {
  if (options.navigateIfNeeded !== false && !page.url().includes('/ingresar')) {
    await page.goto(ROUTES.auth, { waitUntil: 'domcontentloaded' });
  }

  const registerTab = page.getByRole('tab', { name: /registr|crear cuenta|nuevo hu[eé]sped/i }).or(
    page.getByRole('button', { name: /registr|crear cuenta|nuevo hu[eé]sped/i }),
  );
  await expect(registerTab.first()).toBeVisible();
  await registerTab.first().click();

  const form = page.locator('form').last();
  await expect(form).toBeVisible();

  const fillField = async (labelRe: RegExp, fallbackSelector: string, value: string) => {
    const loc = form.getByLabel(labelRe).or(form.locator(fallbackSelector)).first();
    await loc.fill(value);
  };

  await fillField(/nombre(?!s.*apellido)|^nombres?$/i, 'input[name="name"], input[name*="nombre" i]', guest.name);
  await fillField(/apellido paterno|paterno/i, 'input[name="paternal"], input[name*="patern" i]', guest.paternal);
  await fillField(/apellido materno|materno/i, 'input[name="maternal"], input[name*="matern" i]', guest.maternal);
  await fillField(/dni|documento/i, 'input[name="dni"], input[name*="dni" i]', guest.dni);
  await fillField(/tel[eé]fono|celular/i, 'input[name="phone"], input[name*="phone" i], input[type="tel"]', guest.phone);
  await fillField(/correo|email/i, 'input[name="email"], input[type="email"]', guest.email);
  await fillField(/contrase[nñ]a|password/i, 'input[type="password"]', guest.password);

  const submitBtn = form
    .getByRole('button', { name: /registr|crear cuenta|confirmar/i })
    .first();

  const [regResp] = await Promise.all([
    page.waitForResponse(
      (resp) => resp.url().includes('/api/auth/register') && resp.request().method() === 'POST',
    ),
    submitBtn.click(),
  ]);

  if (options.waitForSession !== false && regResp.status() < 400) {
    await expect
      .poll(
        async () => {
          const currentPathname = new URL(page.url()).pathname;
          const hasLogout = await page
            .locator('header, nav')
            .first()
            .getByRole('button', { name: /salir|cerrar sesi[oó]n/i })
            .first()
            .isVisible()
            .catch(() => false);
          return currentPathname !== ROUTES.auth || hasLogout;
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  }
}

export async function logoutViaUi(page: Page): Promise<void> {
  const nav = page.locator('header, nav').first();
  const logoutBtn = nav.getByRole('button', { name: /salir|cerrar sesi[oó]n/i }).first();
  await expect(logoutBtn).toBeVisible();
  await Promise.all([
    page.waitForResponse(
      (resp) => resp.url().includes('/api/auth/logout') && resp.request().method() === 'POST',
    ),
    logoutBtn.click(),
  ]);
  await expect(logoutBtn).toBeHidden();
}
