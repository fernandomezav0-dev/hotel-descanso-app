import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  applyThemeToDocument,
  resolveInitialTheme,
  THEME_KEY,
} from '../../src/app/utils/booking-helpers.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const angularRoot = path.resolve(__dirname, '..', '..')

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  }
}

describe('Dark Mode Theme & CSS Parity (R5)', () => {
  it('resolves saved theme from localStorage before system preference', () => {
    const darkStore = createMemoryStorage({ [THEME_KEY]: 'dark' })
    const lightStore = createMemoryStorage({ [THEME_KEY]: 'light' })
    expect(resolveInitialTheme(darkStore, false)).toBe('dark')
    expect(resolveInitialTheme(lightStore, true)).toBe('light')
  })

  it('falls back to system prefers-color-scheme when no saved theme exists', () => {
    const empty = createMemoryStorage()
    expect(resolveInitialTheme(empty, true)).toBe('dark')
    expect(resolveInitialTheme(empty, false)).toBe('light')
  })

  it('toggles .dark class on root documentElement cleanly', () => {
    const classes = new Set()
    const fakeRoot = {
      classList: {
        toggle(cls, force) {
          if (force) classes.add(cls)
          else classes.delete(cls)
          return classes.has(cls)
        },
      },
    }
    applyThemeToDocument('dark', fakeRoot)
    expect(classes.has('dark')).toBe(true)
    applyThemeToDocument('light', fakeRoot)
    expect(classes.has('dark')).toBe(false)
  })

  it('includes anti-FOUC pre-paint theme script in angular/src/index.html', () => {
    const html = fs.readFileSync(path.join(angularRoot, 'src', 'index.html'), 'utf8')
    expect(html).toContain("localStorage.getItem('descanso_theme')")
    expect(html).toContain("document.documentElement.classList.toggle('dark', dark)")
  })

  it('defines Tailwind v4 dark custom variant, dark tokens, badges, and skeleton shimmer in styles.css', () => {
    const css = fs.readFileSync(path.join(angularRoot, 'src', 'styles.css'), 'utf8')
    expect(css).toContain('@custom-variant dark (&:where(.dark, .dark *));')
    expect(css).toContain('html.dark {')
    expect(css).toContain('color-scheme: dark;')
    expect(css).toContain('--skeleton-base:')
    expect(css).toContain('--skeleton-highlight:')
    expect(css).toContain('@keyframes skeletonShimmer')
    expect(css).toContain('.skeleton {')
    expect(css).toContain('.badge-success')
    expect(css).toContain('.badge-warning')
    expect(css).toContain('.badge-danger')
    expect(css).toContain('.badge-info')
    expect(css).toContain('.btn-icon-neutral')
    expect(css).toContain('.btn-icon-danger')
    expect(css).toContain('prefers-reduced-motion: reduce')
  })
})
