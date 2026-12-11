#!/usr/bin/env node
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

/**
 * Whether the widget packages work as npm will hand them out - before
 * anything is published.
 *
 * Packs every package a page that embeds the widgets installs (the
 * dependency closure of ui.vue.embed and lib.xmla.answer) with npm pack,
 * installs the tarballs into test/embed-package - a Vite + Vue page with
 * nothing of the monorepo: no aliases, no import map, no tsm - and builds
 * and type-checks it there.
 *
 * Needs the packages built first (yarn build), and the network for what
 * the packages depend on from the registry.
 *
 * Usage: node scripts/check-embed-packages.mjs [--keep] [--list]
 *   --list  print the packages and stop
 *   --keep  leave the scratch directory for a look
 */

import { execFileSync, execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const args = process.argv.slice(2)
const ROOTS = ['org.eclipse.daanse.board.app.ui.vue.embed', 'org.eclipse.daanse.board.app.lib.xmla.answer']
const SINGLE_COPY = ['@emfts/core', 'org.eclipse.daanse.board.app.lib.core', 'vue']

/** Every workspace package, by name. */
function workspace() {
  const files = execSync('git ls-files "packages/**/package.json"', { cwd: ROOT }).toString().trim().split('\n')
  const byName = new Map()
  for (const file of files) {
    const manifest = JSON.parse(readFileSync(join(ROOT, file), 'utf8'))
    byName.set(manifest.name, { dir: join(ROOT, dirname(file)), manifest })
  }
  return byName
}

/** The packages a page installs: the roots and every workspace package they depend on, as peers too. */
export function closure(byName = workspace(), roots = ROOTS) {
  const seen = new Set()
  const walk = name => {
    if (seen.has(name) || !byName.has(name)) return
    seen.add(name)
    const { dependencies = {}, peerDependencies = {} } = byName.get(name).manifest
    for (const dependency of Object.keys({ ...dependencies, ...peerDependencies })) walk(dependency)
  }
  roots.forEach(walk)
  return [...seen].sort().map(name => ({ name, ...byName.get(name) }))
}

function run(command, commandArgs, cwd) {
  console.log(`$ ${command} ${commandArgs.join(' ')}`)
  execFileSync(command, commandArgs, { cwd, stdio: 'inherit' })
}

const packages = closure()
if (args.includes('--list')) {
  for (const p of packages) console.log(p.name)
  process.exit(0)
}

const missing = packages.filter(p => p.manifest.scripts?.build && !existsSync(join(p.dir, 'dist')))
if (missing.length) {
  console.error(`Not built - run yarn build first: ${missing.map(p => p.name).join(', ')}`)
  process.exit(1)
}

const scratch = mkdtempSync(join(tmpdir(), 'daanse-embed-'))
const tarballs = join(scratch, 'tarballs')
const app = join(scratch, 'app')
mkdirSync(tarballs)
try {
  for (const p of packages) run('npm', ['pack', '--silent', '--pack-destination', tarballs], p.dir)
  cpSync(join(ROOT, 'test', 'embed-package'), app, { recursive: true })
  const packed = readdirSync(tarballs).map(file => join(tarballs, file))
  run('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error', ...packed], app)
  /*
   * One copy each of what holds a registry: two @emfts/core give two
   * EPackageRegistry.INSTANCE, two lib.core two service registries, and a
   * widget's model lands in the one its page never looks into.
   */
  for (const single of SINGLE_COPY) {
    const found = execFileSync('npm', ['ls', single, '--all', '--parseable'], { cwd: app }).toString().trim().split('\n').filter(Boolean)
    const copies = [...new Set(found.map(path => path.trim()))]
    /*
     * The XMLA client packages of @eclipse-daanse (emf-xml, xmla-client,
     * xmla-model ...) pin @emfts/core at 0.3.0-next.1 and so bring their own
     * copy, inside the monorepo just as here. Their objects stay among
     * themselves; the widgets' models are in the board's copy. Reported, to
     * be fixed where those packages are made, not here.
     */
    const external = copies.filter(path => path.includes('/node_modules/@eclipse-daanse/'))
    const ours = copies.filter(path => !external.includes(path))
    if (external.length) console.warn(`note: ${single} also inside ${external.length} @eclipse-daanse package(s), which pin their own version`)
    if (ours.length !== 1) throw new Error(`${single} is installed ${ours.length} times for the board's packages:\n${ours.join('\n')}`)
  }
  run('npx', ['vite', 'build'], app)
  run('npx', ['vue-tsc', '--noEmit'], app)
  console.log(`\n${packages.length} packages install, build and type-check outside the monorepo.`)
} finally {
  if (args.includes('--keep')) console.log(`Left in ${scratch}`)
  else rmSync(scratch, { recursive: true, force: true })
}
