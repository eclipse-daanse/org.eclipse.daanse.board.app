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
 * Writes the step list of each tutorial README from its tutorial.mjs, so
 * the text of a step exists once: between the markers
 *
 *   <!-- steps:start -->  …  <!-- steps:end -->
 *
 * Usage:
 *   node docs/tutorials/scripts/readme.mjs [filter...]   write
 *   node docs/tutorials/scripts/readme.mjs --check        fail if stale
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { TUTORIALS } from './lib.mjs'

const START = '<!-- steps:start -->'
const END = '<!-- steps:end -->'

/*
 * A backslash before a backtick is how a template literal in tutorial.mjs
 * spells a backtick; in Markdown it shows as a literal "\`" instead of
 * starting code. Text copied or generated from such a literal into a README
 * keeps the backslash, so the whole README is cleaned of it (#1446).
 */
const ESCAPED_BACKTICK = /\\`/g

export function unescapeBackticks(markdown) {
  return markdown.replace(ESCAPED_BACKTICK, '`')
}

/** One numbered step: its text, then its image, indented under the number. */
export function renderSteps(definition) {
  return definition.steps
    .map((step, index) => {
      const number = `${index + 1}. `
      const indent = ' '.repeat(number.length)
      const lines = step.text.split('\n').map((line, at) => (at === 0 ? number + line : line ? indent + line : ''))
      if (step.image) lines.push('', `${indent}![${step.alt ?? ''}](images/${step.image}.png)`)
      return lines.join('\n')
    })
    .join('\n\n')
}

async function main() {
  const args = process.argv.slice(2)
  const check = args.includes('--check')
  const filters = args.filter((arg) => !arg.startsWith('--'))
  let stale = 0
  for (const id of readdirSync(TUTORIALS).sort()) {
    const definitionFile = join(TUTORIALS, id, 'tutorial.mjs')
    if (!existsSync(definitionFile)) continue
    if (filters.length && !filters.some((filter) => id.includes(filter))) continue
    const readmeFile = join(TUTORIALS, id, 'README.md')
    const readme = readFileSync(readmeFile, 'utf8')
    const from = readme.indexOf(START)
    const to = readme.indexOf(END)
    if (from < 0 || to < from) throw new Error(`${id}/README.md has no ${START} … ${END}`)
    const definition = (await import(pathToFileURL(definitionFile).href)).default
    const next = unescapeBackticks(`${readme.slice(0, from + START.length)}\n\n${renderSteps(definition)}\n\n${readme.slice(to)}`)
    if (next === readme) continue
    stale++
    if (check) console.error(`${id}/README.md is not what ${id}/tutorial.mjs says`)
    else {
      writeFileSync(readmeFile, next)
      console.log(`${id}/README.md`)
    }
  }
  if (check && stale) process.exit(1)
}

await main()
