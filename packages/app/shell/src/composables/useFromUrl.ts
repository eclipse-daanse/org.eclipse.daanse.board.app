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
 * Whether the dialog that creates from one pasted address is open (#1502).
 *
 * Module scope, like useNewConnection: the tree offers it, and so does a
 * new board's first steps, which is not where the tree is - it asks for
 * the dialog here and goes to the data screen, whose tree opens it.
 */
const open = ref(false)

export function useFromUrl() {
  return {
    open,
    show: () => {
      open.value = true
    },
  }
}
