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
 * Settings as a page writes them - plain JSON, field names of the widget's
 * settings class, values without VariableWrapper - turned into the model
 * the widget reads.
 *
 * asModel (ui.vue.composables) does most of it: it copies the values onto
 * a fresh instance and moves a plain value into the wrapper its field
 * expects. What it does not do, and an embedding page needs, is to leave
 * out what the model does not declare - a typo, a field of a later
 * version - and to give the objects inside (the series of a chart) their
 * wrappers too. Both happen here.
 */

import { toRaw } from 'vue'
import type { EClass, EObject } from '@emfts/core'
import { asModel, ensureWrappers } from 'org.eclipse.daanse.board.app.ui.vue.composables'

/** Plain settings, as JSON gives them. */
export type PlainSettings = Record<string, unknown>

interface FeatureLike {
  getName(): string
  isContainment?: () => boolean
  getEReferenceType?: () => EClass | undefined
}

function featuresOf(eClass: EClass): FeatureLike[] {
  return eClass.getEAllStructuralFeatures() as unknown as FeatureLike[]
}

function contained(feature: FeatureLike): EClass | undefined {
  try {
    return feature.isContainment?.() ? feature.getEReferenceType?.() : undefined
  } catch {
    return undefined
  }
}

/*
 * The objects themselves, never reactive proxies of them: a page keeps its
 * settings in a ref or reactive(), and a proxy put into an EObject - a
 * wrapper the page passed along, say - copies its _eAdapters away.
 */
function raw(value: unknown): unknown {
  const held = toRaw(value)
  if (Array.isArray(held)) return held.map(raw)
  if (held && typeof held === 'object' && Object.getPrototypeOf(held) === Object.prototype) {
    return Object.fromEntries(Object.entries(held).map(([key, each]) => [key, raw(each)]))
  }
  return held
}

/** Only the fields the class declares, at every level it contains. */
export function declaredOnly(plain: unknown, eClass: EClass): PlainSettings {
  if (!plain || typeof plain !== 'object') return {}
  const source = raw(plain) as PlainSettings
  const kept: PlainSettings = {}
  for (const feature of featuresOf(eClass)) {
    const name = feature.getName()
    if (!(name in source)) continue
    const value = source[name]
    const inner = contained(feature)
    kept[name] = !inner
      ? value
      : Array.isArray(value)
        ? value.map(each => declaredOnly(each, inner))
        : declaredOnly(value, inner)
  }
  return kept
}

/* Wrappers for the objects a settings object contains, as for the object itself. */
function wrapContained(instance: EObject): void {
  ensureWrappers(instance)
  const target = instance as unknown as Record<string, unknown>
  for (const feature of featuresOf(instance.eClass())) {
    if (!contained(feature)) continue
    const held = target[feature.getName()]
    const each = held && typeof (held as Iterable<unknown>)[Symbol.iterator] === 'function' ? [...(held as Iterable<unknown>)] : [held]
    for (const object of each) if (object && typeof object === 'object' && 'eClass' in (object as object)) wrapContained(object as EObject)
  }
}

/** The model of a widget's settings, from plain settings. */
export function modelFrom<T extends EObject>(plain: unknown, create: () => T): T {
  const fresh = create()
  const model = asModel(declaredOnly(plain, fresh.eClass()), () => fresh)
  wrapContained(model)
  return model
}

/*
 * The way back: the model as the plain settings a page writes - a wrapper
 * by its value, a contained object by its own fields, only what the class
 * declares. What the widget changes in its settings (a pivot's mode chosen
 * in its header) reaches the page in the shape the page gave.
 */
export function plainFrom(model: unknown): PlainSettings {
  if (!model || typeof model !== 'object' || !('eClass' in (model as object))) return {}
  const instance = model as EObject
  const source = instance as unknown as Record<string, unknown>
  const plain: PlainSettings = {}
  for (const feature of featuresOf(instance.eClass())) {
    const name = feature.getName()
    const value = source[name]
    if (value === undefined) continue
    if (contained(feature)) {
      const many = value && typeof (value as Iterable<unknown>)[Symbol.iterator] === 'function' && typeof value !== 'string'
      plain[name] = many ? [...(value as Iterable<unknown>)].map(plainFrom) : plainFrom(value)
    } else if (value && typeof value === 'object' && 'eClass' in (value as object) && 'value' in (value as object)) {
      plain[name] = (value as { value: unknown }).value
    } else {
      plain[name] = value
    }
  }
  return plain
}
