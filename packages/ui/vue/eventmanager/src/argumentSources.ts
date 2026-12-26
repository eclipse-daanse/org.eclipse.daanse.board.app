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
 * ********************************************************************/

import type { ComputedRef, InjectionKey } from 'vue'
import type { PayloadToArgMapping } from 'org.eclipse.daanse.board.app.lib.api.events'

/** What a mapping yields, as a line under the fields that make it. */
export interface MappingResult {
  text: string
  failed: boolean
}

/**
 * What an argument can be taken from, for the event the rule is about.
 *
 * The dialog provides it to everything below it, so the argument control
 * offers the same in an action's own editor as in the dialog's list, and an
 * editor has nothing to pass on (#1617).
 */
export interface ArgumentSources {
  /** The payload's properties, and the columns of a record where they are known. */
  options: ComputedRef<{ text: string; value: string }[]>
  /** An example of a typed path, where a record's columns are not known; else undefined. */
  freePathExample: ComputedRef<string | undefined>
  /** The mapping evaluated for the last event the rule saw, else for a sample. */
  evaluate: (mapping: PayloadToArgMapping) => MappingResult
}

export const ARGUMENT_SOURCES: InjectionKey<ArgumentSources> = Symbol.for('eventmanager.argumentSources')
