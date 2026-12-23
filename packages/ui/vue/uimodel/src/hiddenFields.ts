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
 * Fields a form leaves out for now (the `hidden` prop of SettingsForm).
 *
 * A form's own visibilityCondition is asked of the settings object, and
 * some conditions are not in it: whether the source a widget reads runs
 * MDX is known to whoever shows the form. The setting keeps its value.
 */
import { inject } from 'vue'

/** Under this key SettingsForm provides a getter of its `hidden` prop. */
export const HIDDEN_FIELDS = Symbol.for('daanse.uimodel.hiddenFields')

/** Whether the form asks for a feature, named here, to be left out. */
export function useHiddenFields(): (feature: string | undefined) => boolean {
  const provided = inject<(() => string[] | undefined) | undefined>(HIDDEN_FIELDS, undefined)
  return feature => !!feature && !!provided?.()?.includes(feature)
}
