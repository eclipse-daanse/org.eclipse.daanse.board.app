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
 * Tutorial 01 for capture.mjs and for the replay of later tutorials. The
 * steps themselves live in ../../01-verbindung-anlegen/tutorial.mjs.
 */
import definition from '../../01-verbindung-anlegen/tutorial.mjs'
import { runSteps } from '../steps.mjs'

export { BASE_URL, BOARD, CONNECTION } from '../../01-verbindung-anlegen/tutorial.mjs'

export default async function (ctx) {
  await runSteps(definition, ctx, { images: ctx.images })
}
