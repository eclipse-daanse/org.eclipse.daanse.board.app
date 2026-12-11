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
 * Where the cube in use sits among its relatives: a cube with the
 * perspectives that view it, or a perspective and the cube behind it.
 * Read from the catalog's MDSCHEMA_CUBES rows, which list both
 * (cubeFamilies in ui.vue.common.xmla).
 */

import { cubeFamilies, type CubeEntry } from 'org.eclipse.daanse.board.app.ui.vue.common.xmla'

export interface PerspectiveContext {
  /** The cube in use is a perspective of this cube. */
  base?: CubeEntry
  /** The cube in use, as listed. */
  current?: CubeEntry
  /** The perspectives of the cube in use, or of the cube behind the perspective in use. */
  perspectives: CubeEntry[]
}

export function perspectiveContext(rows: Record<string, unknown>[], cube: string): PerspectiveContext {
  const families = cubeFamilies(rows)
  for (const family of families) {
    if (family.name === cube) return { current: family, perspectives: family.perspectives }
    const current = family.perspectives.find(p => p.name === cube)
    if (current) return { base: family, current, perspectives: family.perspectives }
  }
  return { perspectives: [] }
}

/** The cube picker's entries: cubes, then each cube's perspectives in a group of their own. */
export function cubeOptions(rows: Record<string, unknown>[], cubesLabel: string, perspectivesOf: (cube: string) => string) {
  const options: { uid: string; name: string; group: string }[] = []
  const families = cubeFamilies(rows)
  for (const family of families) options.push({ uid: family.name, name: family.caption, group: cubesLabel })
  for (const family of families) {
    for (const p of family.perspectives) options.push({ uid: p.name, name: p.caption, group: perspectivesOf(family.caption) })
  }
  return options
}
