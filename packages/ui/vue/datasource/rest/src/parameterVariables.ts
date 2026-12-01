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
 * A parameter made into a board variable, in one step (#1501).
 *
 * A parameter's value could already be a variable - `$station` - but
 * getting there meant leaving the source, creating the variable with the
 * value typed again, and coming back to write `$station` into the row.
 * This does the three at once: it creates the variable through the
 * variable repository - a model object in the workspace, like one made on
 * the variables page - with the row's value, and puts its name in the row.
 */
import type { VariableRepository } from 'org.eclipse.daanse.board.app.lib.api.variable'
import type { UrlParameter } from 'org.eclipse.daanse.board.app.lib.datasource.rest'

/*
 * The plain variable that holds what it is given. The id the type is
 * registered under by ui.vue.variable.constant - a string here, because
 * importing the constant would bring lib.variables' runtime into this
 * bundle.
 */
export const CONSTANT_VARIABLE_TYPE = 'ConstantVariable'

const WHOLE = /^\$([A-Za-z_]\w*)$/
const ANY = /\$[A-Za-z_]\w*/

/** The variable a value is, where it is nothing but one. */
export function variableIn(value: string): string | undefined {
  return WHOLE.exec(value.trim())?.[1]
}

/** Whether a value names a variable anywhere in it. */
export function holdsVariable(value: string): boolean {
  return ANY.test(value)
}

/**
 * A free variable name after a parameter's.
 *
 * What `$name` can stand for: letters, digits and `_`, not starting with a
 * digit - so `forecast-days` becomes `forecast_days`. Taken names are not
 * reused: a clash gets a number, `latitude2`, and nothing existing is
 * overwritten.
 */
export function variableNameFor(parameter: string, taken: ReadonlySet<string>): string {
  let base = parameter.trim().replace(/\W+/g, '_').replace(/^_+|_+$/g, '')
  if (!base) base = 'parameter'
  if (/^\d/.test(base)) base = `_${base}`
  if (!taken.has(base)) return base
  let number = 2
  while (taken.has(`${base}${number}`)) number += 1
  return `${base}${number}`
}

/** Rows that can still be made into a variable: named, holding none yet. */
export function candidates(parameters: UrlParameter[]): number[] {
  return parameters
    .map((each, index) => (each.name.trim() && !holdsVariable(each.value) ? index : -1))
    .filter((index) => index >= 0)
}

export interface Made {
  parameters: UrlParameter[]
  /** The names the variables were created under, in row order. */
  created: string[]
}

/**
 * Creates a variable for each of the given rows and puts it in the row.
 *
 * Global, so every page of the board sees it - the source is not on a page.
 * A row that has no name or already holds a variable is passed over.
 *
 * @param existing the names the workspace's variables have, of any reach -
 *   read from the model, which also holds those whose type is not running.
 */
export function makeVariables(
  repository: Pick<VariableRepository, 'registerVariable'>,
  parameters: UrlParameter[],
  rows: number[],
  existing: Iterable<string>,
): Made {
  const taken = new Set(existing)
  const created: string[] = []
  const wanted = new Set(rows.filter((index) => candidates(parameters).includes(index)))

  const next = parameters.map((row, index) => {
    if (!wanted.has(index)) return row
    const name = variableNameFor(row.name, taken)
    taken.add(name)
    repository.registerVariable(name, CONSTANT_VARIABLE_TYPE, { value: row.value, scope: 'global' })
    created.push(name)
    return { ...row, value: `$${name}` }
  })
  return { parameters: next, created }
}

/** The name a variable made from the path is given, before a clash. */
export const PATH_VARIABLE = 'path'

/**
 * Creates a variable holding the path and puts it in its place (#1508).
 *
 * Not part of "make all variables": that is the parameter list's action,
 * and a path that changes is rarer than a parameter that does - so the
 * path is made a variable only where that is asked for, from its own list.
 *
 * @returns undefined where the path is empty or already holds a variable.
 */
export function makePathVariable(
  repository: Pick<VariableRepository, 'registerVariable'>,
  path: string,
  existing: Iterable<string>,
): { path: string; created: string[] } | undefined {
  if (!path.trim() || holdsVariable(path)) return undefined
  const name = variableNameFor(PATH_VARIABLE, new Set(existing))
  repository.registerVariable(name, CONSTANT_VARIABLE_TYPE, { value: path, scope: 'global' })
  return { path: `$${name}`, created: [name] }
}
