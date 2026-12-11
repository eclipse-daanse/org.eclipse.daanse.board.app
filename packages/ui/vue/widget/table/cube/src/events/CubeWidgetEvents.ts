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

import type { WidgetEventDefinition } from 'org.eclipse.daanse.board.app.lib.events'
import { PayloadImpl } from 'org.eclipse.daanse.board.app.lib.api.events'

export const CubeWidgetEvents: WidgetEventDefinition[] = [
  {
    name: 'Clicked',
    type: 'click',
    description: 'Triggered when the cube is clicked',
    payloadType: PayloadImpl,
  },
  {
    name: 'Right Clicked',
    type: 'right_click',
    description: 'Triggered when the cube is right-clicked',
    payloadType: PayloadImpl,
  },
  {
    name: 'Cell Clicked',
    type: 'cell_clicked',
    description: 'Triggered when a cell on the front of the cube is clicked; carries the member of every hierarchy and the value of every measure',
    payloadType: PayloadImpl,
  },
]
