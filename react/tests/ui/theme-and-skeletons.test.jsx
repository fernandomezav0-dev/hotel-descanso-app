// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CardGridSkeleton,
  KpiRowSkeleton,
  PageSkeleton,
  RoomCardSkeleton,
  TableSkeleton,
} from '../../src/components/Skeletons'
import { ThemeProvider } from '../../src/context/ThemeContext'
import { THEME_STORAGE_KEY, useTheme } from '../../src/context/useTheme'

function ThemeHarness() {
  const { theme, isDark, toggleTheme } = useTheme()
  return (
    <div>
      <span data-testid="theme-value">{theme}</span>
      <span data-testid="theme-dark">{String(isDark)}</span>
      <button type="button" onClick={toggleTheme}>
        Toggle Theme
      </button>
    </div>
  )
}

function mockMatchMedia(matches) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query) => ({
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

describe('ThemeProvider & Skeleton components', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    mockMatchMedia(false)
  })

  afterEach(() => {
    cleanup()
  })

  it('defaults to system prefers-color-scheme and toggles + persists descanso_theme', () => {
    mockMatchMedia(true)
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('theme-value').textContent).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    fireEvent.click(screen.getByText('Toggle Theme'))
    expect(screen.getByTestId('theme-value').textContent).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')

    fireEvent.click(screen.getByText('Toggle Theme'))
    expect(screen.getByTestId('theme-value').textContent).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
  })

  it('reads explicit saved theme from localStorage before system preference', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    mockMatchMedia(true)

    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('theme-value').textContent).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('renders all 5 shimmer skeleton loaders with aria-busy and .skeleton elements', () => {
    const { container } = render(
      <div>
        <PageSkeleton />
        <RoomCardSkeleton count={3} />
        <KpiRowSkeleton />
        <TableSkeleton rows={5} columns={6} />
        <CardGridSkeleton count={6} />
      </div>,
    )

    expect(screen.getByTestId('page-skeleton').getAttribute('aria-busy')).toBe('true')
    expect(screen.getByTestId('room-card-skeleton').getAttribute('aria-busy')).toBe('true')
    expect(screen.getByTestId('kpi-row-skeleton').getAttribute('aria-busy')).toBe('true')
    expect(screen.getByTestId('table-skeleton').getAttribute('aria-busy')).toBe('true')
    expect(screen.getByTestId('card-grid-skeleton').getAttribute('aria-busy')).toBe('true')
    expect(container.querySelectorAll('.skeleton').length).toBeGreaterThan(25)
  })
})
