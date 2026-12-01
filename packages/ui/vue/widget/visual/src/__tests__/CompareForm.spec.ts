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

// @vitest-environment jsdom
/*
 * The form of the widget that compares. Its settings extend the visual
 * widget's, and what they inherit - the kind, the palette, the flags - is
 * drawn as the visual widget's own form draws it: a choice as a select, a
 * flag as a checkbox, not as a box to type into.
 */
import '../gen/VisualwidgetsPackage'
import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, shallowRef } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import i18next from 'i18next'
import { SettingsForm } from 'org.eclipse.daanse.board.app.ui.vue.uimodel'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import { VisualwidgetsPackage } from '../gen/VisualwidgetsPackage'
import { VisualCompareSettingsImpl } from '../gen/VisualCompareSettingsImpl'
import { VisualKind } from '../gen/VisualKind'
import compareFormXmi from '../../model/ui-compare.xmi?raw'
import settingsEcore from '../../model/model.ecore?raw'
import en from '../i18n/en.json'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { pageid: 'p1' } }),
  useRouter: () => ({ push: vi.fn() }),
}))

const noVariables = { getVariable: () => undefined, getAllVariables: () => [] }

async function compareForm() {
  const i18n = i18next.createInstance()
  await i18n.init({ fallbackLng: 'en', lng: 'en', resources: { en: { visual: en } } })
  const fresh = new VisualCompareSettingsImpl()
  fresh.kind = VisualKind.TREEMAP
  const config = shallowRef<unknown>(fresh)
  const Host = defineComponent({
    setup: () => () =>
      h(SettingsForm, {
        modelValue: config.value,
        'onUpdate:modelValue': (next: unknown) => (config.value = next),
        create: () => new VisualCompareSettingsImpl(),
        uiModelXmi: compareFormXmi,
        domainPackage: VisualwidgetsPackage.eINSTANCE,
        uiModelUri: '/visual-compare-settings.ui.xmi',
        ecore: settingsEcore,
      }),
  })
  const view = mount(Host, {
    global: {
      provide: {
        i18n,
        [identifiers.TINY_EMITTER as symbol]: { emit: vi.fn(), on: vi.fn(), off: vi.fn() },
        [Symbol.for('VariableRepository')]: noVariables,
      },
    },
    attachTo: document.body,
  })
  await flushPromises()
  return view
}

/* The field whose label reads as given. */
function field(view: VueWrapper, label: string) {
  const row = view.findAll('.field').find((each) => each.find('.field__label').exists() && each.find('.field__label').text() === label)
  expect(row, `a field labelled ${label}`).toBeDefined()
  return row!
}

describe('the form of the widget that compares', () => {
  it('offers the kind it inherits as a choice, showing the one it starts as', async () => {
    const view = await compareForm()
    const select = field(view, en.Form.kind).find('select')
    expect(select.exists()).toBe(true)
    const element = select.element as HTMLSelectElement
    expect(element.options[element.selectedIndex].text).toBe(en.Options.kind.treemap)
    expect(view.find('textarea').exists()).toBe(false)
    view.unmount()
  })

  it('offers its own settings beside them', async () => {
    const view = await compareForm()
    const select = field(view, en.Form.layout).find('select').element as HTMLSelectElement
    expect(select.options[select.selectedIndex].text).toBe(en.Options.layout.sideBySideDiff)
    view.unmount()
  })
})
