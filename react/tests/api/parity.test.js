import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

async function collectFiles(rootDir, baseDir = rootDir) {
  const entries = await fs.readdir(rootDir, { withFileTypes: true })
  const results = new Map()
  for (const entry of entries) {
    const fullPath = path.join(rootDir, entry.name)
    if (entry.isDirectory()) {
      const nested = await collectFiles(fullPath, baseDir)
      for (const [k, v] of nested.entries()) {
        results.set(k, v)
      }
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, fullPath).replace(/\\/g, '/')
      results.set(rel, await fs.readFile(fullPath, 'utf8'))
    }
  }
  return results
}

describe('React <-> Angular API Parity', () => {
  it('keeps react/api and angular/api 100% byte-for-byte identical', async () => {
    const reactApiDir = path.resolve(process.cwd(), '../react/api')
    const angularApiDir = path.resolve(process.cwd(), '../angular/api')

    const [reactFiles, angularFiles] = await Promise.all([
      collectFiles(reactApiDir),
      collectFiles(angularApiDir),
    ])

    const reactKeys = [...reactFiles.keys()].sort()
    const angularKeys = [...angularFiles.keys()].sort()
    expect(angularKeys).toEqual(reactKeys)

    for (const relPath of reactKeys) {
      expect(angularFiles.get(relPath)).toBe(reactFiles.get(relPath))
    }
  })

  it('keeps react/tests/api and angular/tests/api 100% byte-for-byte identical', async () => {
    const reactTestsDir = path.resolve(process.cwd(), '../react/tests/api')
    const angularTestsDir = path.resolve(process.cwd(), '../angular/tests/api')

    const [reactFiles, angularFiles] = await Promise.all([
      collectFiles(reactTestsDir),
      collectFiles(angularTestsDir),
    ])

    const reactKeys = [...reactFiles.keys()].sort()
    const angularKeys = [...angularFiles.keys()].sort()
    expect(angularKeys).toEqual(reactKeys)

    for (const relPath of reactKeys) {
      expect(angularFiles.get(relPath)).toBe(reactFiles.get(relPath))
    }
  })

  it('ensures react/vercel.json and angular/vercel.json have no UTF-8 BOM and parse as valid JSON', async () => {
    for (const relPath of ['../react/vercel.json', '../angular/vercel.json']) {
      const fullPath = path.resolve(process.cwd(), relPath)
      const buf = await fs.readFile(fullPath)
      const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf
      expect(hasBom, `${relPath} must not start with UTF-8 BOM`).toBe(false)
      const parsed = JSON.parse(buf.toString('utf8'))
      expect(Array.isArray(parsed.rewrites)).toBe(true)
    }
  })
})
