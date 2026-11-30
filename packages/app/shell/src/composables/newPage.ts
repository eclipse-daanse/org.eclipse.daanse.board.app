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

import { v4 as uuidv4 } from 'uuid'
import type { PageRegistryI } from 'org.eclipse.daanse.board.app.lib.api.page'

/** The layout a new page is laid out with; resolved from the repository on render. */
const NEW_PAGE_LAYOUT = 'org.eclipse.daanse.board.app.ui.vue.layouts.base'

/**
 * A new, empty page on the open board, and its id.
 *
 * The topbar, the pages area and a board's overview each make one, and
 * each wrote out the same page by hand - the layout id among it. The
 * registry makes the board if there is none yet.
 */
export function registerNewPage(pageRepo: PageRegistryI, name: string): string {
  const id = uuidv4()
  pageRepo.registerPage({
    id,
    name,
    description: '',
    icon: '',
    visibleInNavigation: true,
    layoutId: NEW_PAGE_LAYOUT,
  })
  return id
}
