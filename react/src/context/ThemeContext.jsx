import { useCallback, useEffect, useMemo, useState } from 'react'
import { resolveInitialTheme, THEME_STORAGE_KEY, ThemeContext } from './useTheme'

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(resolveInitialTheme)

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark')
    }
  }, [theme])

  const setTheme = useCallback((next) => {
    const normalized = next === 'dark' ? 'dark' : 'light'
    setThemeState(normalized)
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', normalized === 'dark')
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, normalized)
    } catch {
      /* ignore storage errors */
    }
  }, [])

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next = current === 'dark' ? 'light' : 'dark'
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark')
      }
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        /* ignore storage errors */
      }
      return next
    })
  }, [])

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
