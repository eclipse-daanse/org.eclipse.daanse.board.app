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
 * Translation that notices when translations arrive.
 *
 * A bundle can be deployed at any time - a widget somebody adds today, the
 * language pack for it tomorrow - so the texts a screen needs are not
 * necessarily there when that screen first renders. The plain
 * `i18n.t(key)` every component used is a function call: Vue runs it once
 * while rendering and has no reason to run it again, so a pack that landed
 * afterwards stayed invisible until a reload, and switching language did
 * nothing at all.
 *
 * This counts the events i18next already emits - a bundle added, the
 * language changed - and reads that counter inside `t`. That is the whole
 * trick: the counter is a reactive dependency of every render that
 * translates anything, so late texts reach the screen that needed them.
 */
import {
  getCurrentInstance,
  getCurrentScope,
  onMounted,
  onScopeDispose,
  ref,
  type Ref,
} from 'vue'

/** What this needs of i18next - not the whole interface. */
interface Translator {
  t(key: string, options?: Record<string, unknown>): string
  language?: string
  on?(event: string, handler: () => void): void
  off?(event: string, handler: () => void): void
  store?: {
    data?: Record<string, unknown>
    on?(event: string, handler: () => void): void
    off?(event: string, handler: () => void): void
  }
}

/*
 * Two ways to the same instance, and the second is why this works at all.
 *
 * 'i18n' is what the Vue plugin provides - but a plugin needs the app, the
 * shell creates the app and mounts it at the end of its own activation, so
 * that provide lands after the shell's components exist. Vue's provides are
 * not reactive, so nothing would ever notice.
 *
 * 'I18next' is the same object registered as a service by lib.i18next,
 * which has no such ordering problem: it is there before anything renders.
 * Preferring the plugin's key keeps whatever it may wrap in future.
 */
const PROVIDED = 'i18n'
const SERVICE = 'I18next'
/* The language every package holds, and what i18next falls back to. */
const FALLBACK = 'en'

/**
 * The language the texts on screen are actually in.
 *
 * i18next keeps the language it was asked for - the browser's 'ru', say -
 * even when no package has a word of it, and then shows English. Reporting
 * 'ru' would put "RU" on the language button and Russian digit grouping on
 * English text. So the wanted language counts only if texts exist for it;
 * else the one sharing its primary subtag ('de-AT' finds 'de'), else
 * English. While nothing is held yet nothing is known, and the wanted
 * language stands - a pack arriving for it later makes it the answer.
 */
export function languageShown(wanted: string | undefined, held: readonly string[]): string | undefined {
  if (!wanted || held.length === 0 || held.includes(wanted)) return wanted
  const primary = (tag: string) => tag.split('-')[0].toLowerCase()
  return held.find((tag) => primary(tag) === primary(wanted)) ?? FALLBACK
}

function shownBy(i18n: Translator | undefined): string | undefined {
  /* A language whose packs have all left keeps an empty entry - not held. */
  const held = Object.entries(i18n?.store?.data ?? {})
    .filter(([, namespaces]) => Object.keys((namespaces as object | undefined) ?? {}).length > 0)
    .map(([tag]) => tag)
  return languageShown(i18n?.language, held)
}

export interface Translation {
  /** Translates a key, and re-runs when what it translates changes. */
  t: (key: string, options?: Record<string, unknown>) => string
  /**
   * The language the texts are in, as a ref, so a label can show it and a
   * number can follow it - see languageShown for why that is not simply
   * the one i18next was asked for.
   */
  language: Ref<string | undefined>
  /**
   * Bumped by anything that changes what is translatable - a pack added or
   * removed, the language switched.
   *
   * Exposed because a pack arriving for a language nobody is using changes
   * nothing else: the language is the same, the texts on screen are the
   * same, and only this says something happened. Anything deriving from
   * what i18next holds - which languages exist, say - has to read it.
   */
  revision: Ref<number>
  /** Whether anything is there to translate with. */
  available: boolean
}

/**
 * @param namespace prefixed to bare keys, so a widget can write its own
 *   keys without repeating its namespace on every one of them.
 */
export function useTranslation(namespace?: string): Translation {
  /*
   * Read on every use, not injected once.
   *
   * The thing that provides i18n is a plugin, and a plugin needs the Vue
   * app - which the shell creates. So the shell is necessarily up before
   * the translator is, and a component set up in that window would inject
   * undefined and keep it forever. The provides table is the same object
   * throughout; reading it each time sees what has since been put in it.
   * (The shell cannot simply wait for the plugin: the plugin waits for the
   * app, and that is a cycle.)
   */
  const host = getCurrentInstance()
  /*
   * The parent's provides, as inject reads them, not the app's: Vue
   * chains them by prototype from the component up to the app, so the
   * nearest translator wins and
   * one put on the app late is still seen - the chain ends in the very
   * object the app provides into. A widget embedded in a page of its own
   * brings its translator along on its own subtree (ui.vue.embed); read
   * from the app, it found none and showed keys.
   */
  const read = (): Translator | undefined => {
    const parent = (host as unknown as { parent?: { provides?: object } | null } | null)?.parent
    const provides = (parent?.provides ?? host?.appContext?.provides) as
      | Record<string, Translator>
      | undefined
    return provides?.[PROVIDED] ?? provides?.[SERVICE]
  }

  /* Bumped by every event that can change what a key translates to. */
  const changed = ref(0)
  const language = ref<string | undefined>(shownBy(read()))

  const onChange = () => {
    changed.value += 1
    language.value = shownBy(read())
  }

  /*
   * `added` fires when a resource bundle arrives - which is exactly the
   * late language pack this exists for. `languageChanged` covers the
   * switch. Both are optional: a stub translator has neither, and asking
   * for one should not be a reason to fail.
   */
  let listening: Translator | undefined
  const listen = () => {
    const i18n = read()
    if (!i18n || listening === i18n) return
    listening = i18n
    i18n.on?.('languageChanged', onChange)
    i18n.store?.on?.('added', onChange)
    i18n.store?.on?.('removed', onChange)
    /* It may have arrived with texts already in it. */
    onChange()
  }

  listen()
  /* By the time everything is mounted, a plugin that provides has done so. */
  if (host) onMounted(listen)

  if (getCurrentScope()) {
    onScopeDispose(() => {
      listening?.off?.('languageChanged', onChange)
      listening?.store?.off?.('added', onChange)
      listening?.store?.off?.('removed', onChange)
      listening = undefined
    })
  }

  const t = (key: string, options?: Record<string, unknown>) => {
    /*
     * The dependency. Without this read the rest is a plain function
     * again and nothing re-renders.
     */
    void changed.value
    const i18n = read()
    if (!i18n) return key
    const full = namespace && !key.includes(':') ? `${namespace}:${key}` : key
    return i18n.t(full, options)
  }

  return { t, language, revision: changed, available: !!read() }
}
