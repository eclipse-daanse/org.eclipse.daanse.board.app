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
 * Where menus, popovers and dialogs are teleported to.
 *
 * On the board that is `body`, as it always was: nothing provides a target
 * and nothing changes. A page that embeds a widget - inside an overlay, a
 * modal `<dialog>`, or a layout of its own - provides an element of its own
 * instead, so that what opens from the widget opens where the widget is,
 * under the page's stacking and its tokens rather than outside them.
 *
 * The teleport stays disabled until the component is mounted. On the
 * server there is no target to move content to - no `body`, and no element
 * a template ref could point at yet - and a disabled teleport renders in
 * place, which is also what hydration then finds.
 */

import { computed, inject, onMounted, provide, ref, toValue, type InjectionKey, type MaybeRefOrGetter } from 'vue'

/** A selector or an element; null while a template ref is not bound yet. */
export type TeleportTarget = string | HTMLElement | null | undefined

/** What the board teleports to when nobody provides anything else. */
export const DEFAULT_TELEPORT_TARGET = 'body'

/**
 * The injection key. `Symbol.for`, so that a second copy of this package
 * loaded by an embedding page still meets the key the first one provides.
 */
export const TELEPORT_TARGET: InjectionKey<MaybeRefOrGetter<TeleportTarget>> = Symbol.for(
  'org.eclipse.daanse.board.app.ui.vue.controls.teleportTarget',
)

/** Makes everything below teleport to `target` - a selector, an element, or a ref to one. */
export function provideTeleportTarget(target: MaybeRefOrGetter<TeleportTarget>): void {
  provide(TELEPORT_TARGET, target)
}

/**
 * The props for a `<Teleport>`: `to` as provided (falling back to `body`
 * while a provided ref is still empty), `disabled` until mounted.
 */
export function useTeleportTarget() {
  const provided = inject(TELEPORT_TARGET, DEFAULT_TELEPORT_TARGET)
  const mounted = ref(false)
  onMounted(() => {
    mounted.value = true
  })
  const to = computed(() => toValue(provided) || DEFAULT_TELEPORT_TARGET)
  const disabled = computed(() => !mounted.value)
  return { to, disabled }
}
