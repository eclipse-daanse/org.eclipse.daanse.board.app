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

import { ref } from 'vue'

/**
 * Whether the dialog that makes a connection is open.
 *
 * It lived in the tree's own state, so only the tree could open it. A new
 * board's overview offers making a connection as its first step (#1455),
 * and that screen is not where the tree is: it asks for the dialog here
 * and goes to the data screen, whose tree opens it on arrival.
 *
 * Module scope, like useNewDatasource: one dialog, opened from wherever
 * there is a reason to make a connection.
 */
const open = ref(false)

export function useNewConnection() {
  return {
    open,
    show: () => {
      open.value = true
    },
  }
}
