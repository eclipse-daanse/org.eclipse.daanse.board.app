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
 * The texts of an embedded widget: an i18next instance of its own, filled
 * with the language packs the widget and what it draws with carry - the
 * same packs the board loads, under the same namespaces.
 *
 * Its own instance, so two widgets on a page in different languages do not
 * switch each other, and the page's own i18next, if it has one, is left
 * alone.
 */

import i18next, { type i18n } from 'i18next'

/** What a package's Translations class holds. */
export interface LanguagePack {
  namespace: string
  resources: Record<string, Record<string, unknown>>
}

export const FALLBACK_LANGUAGE = 'en'

export function createTranslator(packs: LanguagePack[], language: string = FALLBACK_LANGUAGE): i18n {
  const resources: Record<string, Record<string, Record<string, unknown>>> = {}
  for (const pack of packs) {
    for (const [lng, texts] of Object.entries(pack.resources)) {
      ;(resources[lng] ??= {})[pack.namespace] = texts
    }
  }
  const translator = i18next.createInstance()
  // Synchronous: the resources are at hand, and the widget renders right after.
  void translator.init({
    resources,
    lng: language,
    fallbackLng: FALLBACK_LANGUAGE,
    ns: packs.map(p => p.namespace),
    defaultNS: packs[0]?.namespace,
    interpolation: { escapeValue: false },
    initAsync: false,
  })
  return translator
}
