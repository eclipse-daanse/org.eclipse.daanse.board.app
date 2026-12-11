/*********************************************************************
 * Copyright (c) 2026 Contributors to the Eclipse Foundation.
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Smart City Jena
 **********************************************************************/
/*
 * The packages a page outside the board installs - ui.vue.embed,
 * lib.xmla.answer and every workspace package they depend on - as npm
 * would hand them out.
 *
 * In the monorepo a package can import what it never declares: yarn hoists
 * everything to the root, and the import resolves anyway. Installed on its
 * own it does not, and the page's build stops at the first one. That is how
 * the packages stood until scripts/check-embed-packages.mjs installed them
 * outside: lib.logger used debug, the chart and pivot widgets vue-router
 * and @emfts/core, common.xmla lodash - none of them declared.
 *
 * The script needs a build and the network; this reads the sources and
 * the manifests, and catches the same mistakes on every run.
 */
import { describe, expect, it } from 'vitest'
import { execSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { dirname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const ROOTS = ['org.eclipse.daanse.board.app.ui.vue.embed', 'org.eclipse.daanse.board.app.lib.xmla.answer']

interface Pkg {
  name: string
  dir: string
  manifest: Record<string, any>
}

function closure(): Pkg[] {
  const files = execSync('git ls-files "packages/**/package.json"', { cwd: ROOT }).toString().trim().split('\n')
  const byName = new Map<string, Pkg>()
  for (const file of files) {
    const manifest = JSON.parse(readFileSync(join(ROOT, file), 'utf8'))
    byName.set(manifest.name, { name: manifest.name, dir: join(ROOT, dirname(file)), manifest })
  }
  const seen = new Map<string, Pkg>()
  const walk = (name: string) => {
    const pkg = byName.get(name)
    if (!pkg || seen.has(name)) return
    seen.set(name, pkg)
    const { dependencies = {}, peerDependencies = {} } = pkg.manifest
    for (const dependency of Object.keys({ ...dependencies, ...peerDependencies })) walk(dependency)
  }
  ROOTS.forEach(walk)
  return [...seen.values()]
}

/** Source files a page's bundle reads: no tests, no generators' templates. */
function sources(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap(entry => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return entry === '__tests__' || entry === 'node_modules' ? [] : sources(path)
    return /\.(ts|vue)$/.test(entry) && !/\.(test|spec)\.ts$|\.d\.ts$/.test(entry) ? [path] : []
  })
}

/*
 * Imports that reach the runtime. `import type`, `export type` and a type
 * written as `import('vue').App` are gone after the build.
 */
const IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)(?!\s*\.\s*[A-Z])/gm

function importedPackages(pkg: Pkg): Set<string> {
  const found = new Set<string>()
  for (const file of sources(join(pkg.dir, 'src'))) {
    for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const specifier = (match[1] ?? match[2])!.split('?')[0]!
      if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('virtual:')) continue
      const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0]!
      if (builtinModules.includes(name) || name.startsWith('node:')) continue
      found.add(name)
    }
  }
  return found
}

const packages = closure()

describe('the packages a page outside the board installs', () => {
  it('are the ones expected', () => {
    expect(packages.map(p => p.name)).toEqual(expect.arrayContaining(ROOTS))
    expect(packages.length).toBeGreaterThan(20)
  })

  it.each(packages.map(p => [p.name.replace('org.eclipse.daanse.board.app.', ''), p] as const))(
    '%s declares every package its sources import',
    (_, pkg) => {
      const declared = new Set([
        pkg.name,
        ...Object.keys(pkg.manifest.dependencies ?? {}),
        ...Object.keys(pkg.manifest.peerDependencies ?? {}),
      ])
      expect([...importedPackages(pkg)].filter(name => !declared.has(name))).toEqual([])
    },
  )

  it.each(packages.filter(p => p.manifest.scripts?.build).map(p => [p.name.replace('org.eclipse.daanse.board.app.', ''), p] as const))(
    '%s hands out its build: exports, entries and files agree',
    (_, pkg) => {
      const { manifest } = pkg
      expect(manifest.exports?.['.']).toEqual({ types: manifest.types, import: manifest.module, require: manifest.main })
      for (const entry of [manifest.module, manifest.main]) expect(entry).toMatch(/^\.\/dist\//)
      // Types from the build where it writes them, from the sources where it does not (lib.events).
      expect(manifest.types).toMatch(/^\.\/(dist|src)\//)
      expect(manifest.files).toEqual(expect.arrayContaining(['dist', 'src']))
      // Subpaths stay open: a model read with ?raw, a manifest.json, a stylesheet.
      expect(manifest.exports['./*']).toBe('./*')
    },
  )

  it('leave Vue, the drawing libraries and what holds a registry to the page, one copy each', () => {
    // @emfts/core and lib.core each hold a registry; a second copy is a second, empty one.
    const shared = ['vue', 'vue-router', 'chart.js', 'vue-chartjs', 'vega', 'vega-lite', 'vega-embed', '@emfts/core', 'org.eclipse.daanse.board.app.lib.core']
    const bundledTwice = packages.flatMap(p => shared.filter(name => p.manifest.dependencies?.[name]).map(name => `${p.name} -> ${name}`))
    expect(bundledTwice).toEqual([])
  })
})
