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
 * What a storage place is called where a person sees it (#1452).
 *
 * A place's `name` is its id - `BrowserFileRepo`, `Github-Repository` -
 * and was shown as it stood. What is shown now, first that exists:
 *
 *   1. the label the person gave it, in this browser;
 *   2. the label the deployment gave it (`label` in config.json);
 *   3. a translated default for its kind: "Dieser Browser", "Git-Repository",
 *      the folder's own name;
 *   4. the id, only when the place is of a kind nobody named.
 *
 * Places are repository objects, not EObjects - nothing of them is in a
 * model - so the person's labels are kept in one module-scope ref, the way
 * the workspace origin is. Every view that reads a label through here reads
 * that ref, so renaming a place in one view renames it in all of them.
 *
 * Kept by place uri. Two folders of the same name share a uri
 * (folder://<name>/), and with it a label - as they already share an id.
 *
 * Kept in localStorage, per browser: the places themselves are per browser
 * too (a folder handle, a browser's own storage), and the deployment's
 * places are the deployment's, not something one person may rename for
 * everybody.
 */

import { ref } from 'vue'
import type { Repository } from 'org.eclipse.daanse.board.app.lib.api.persistence'

const KEY = 'daanse.board.placeLabels'

/** Place uri to the label a person gave it. */
type Labels = Record<string, string>

function recall(): Labels {
  try {
    const stored = localStorage.getItem(KEY)
    if (!stored) return {}
    const held = JSON.parse(stored) as unknown
    if (!held || typeof held !== 'object' || Array.isArray(held)) return {}
    return Object.fromEntries(
      Object.entries(held as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim() !== '',
      ),
    )
  } catch {
    return {}
  }
}

const given = ref<Labels>(recall())

/** Reads the stored labels again. Tests use it; nothing listens for another tab's rename. */
export function reloadPlaceLabels() {
  given.value = recall()
}

/** The type is a static on the implementation class, so it is read off the prototype. */
export function placeTypeOf(place: Repository | undefined): string {
  const ctor = place ? (Object.getPrototypeOf(place)?.constructor as { type?: string }) : undefined
  return ctor && 'type' in ctor ? String(ctor.type) : ''
}

/*
 * i18n-keys: shell:Storage.label.*
 * i18n-keys: shell:Storage.hint.*
 * i18n-keys: shell:Storage.kind.*
 */
const LABEL: Record<string, string> = {
  gitRepositories: 'Storage.label.git',
  localRepositories: 'Storage.label.local',
  fileSystemRepositories: 'Storage.label.folder',
  restRepositories: 'Storage.label.rest',
}

const KIND: Record<string, string> = {
  gitRepositories: 'Storage.kind.git',
  localRepositories: 'Storage.kind.local',
  fileSystemRepositories: 'Storage.kind.folder',
  restRepositories: 'Storage.kind.rest',
}

/** Says where a place really is, for kinds whose label alone does not. */
const HINT: Record<string, string> = {
  localRepositories: 'Storage.hint.local',
  fileSystemRepositories: 'Storage.hint.folder',
}

type Translate = (key: string, options?: Record<string, unknown>) => string

/** Where on the web a place is, without the scheme - for git and servers. */
function addressOf(place: Repository): string {
  try {
    const uri = new URL(String(place.uri))
    return `${uri.host}${uri.pathname}`.replace(/\/$/, '')
  } catch {
    return String(place.uri)
  }
}

/**
 * The labels, read and written. `t` is the caller's translation function,
 * from the shell namespace.
 */
export function usePlaceLabel(t: Translate) {
  /** What the person called it, or nothing. */
  function givenLabelOf(place: Repository | undefined): string | undefined {
    return place ? given.value[String(place.uri)] : undefined
  }

  /** What the place is called if nobody in this browser named it. */
  function defaultLabelOf(place: Repository | undefined): string {
    if (!place) return ''
    if (place.label) return place.label
    const key = LABEL[placeTypeOf(place)]
    if (key) return t(key, { name: place.name })
    return String(place.name ?? place.uri)
  }

  function labelOf(place: Repository | undefined): string {
    return givenLabelOf(place) ?? defaultLabelOf(place)
  }

  /** A line under the label: where the place is, in words. */
  function hintOf(place: Repository | undefined): string {
    if (!place) return ''
    const type = placeTypeOf(place)
    if (HINT[type]) return t(HINT[type])
    if (type === 'gitRepositories' || type === 'restRepositories') return addressOf(place)
    return KIND[type] ? t(KIND[type]) : type
  }

  /**
   * Names a place in this browser. An empty label takes the name back, and
   * the place is called what it was called before.
   */
  function rename(place: Repository, label: string) {
    const key = String(place.uri)
    const next = { ...given.value }
    const trimmed = label.trim()
    if (trimmed && trimmed !== defaultLabelOf(place)) next[key] = trimmed
    else delete next[key]
    given.value = next
    try {
      if (Object.keys(next).length) localStorage.setItem(KEY, JSON.stringify(next))
      else localStorage.removeItem(KEY)
    } catch {
      /* Out of quota, or storage denied: named for this session only. */
    }
  }

  return { labelOf, defaultLabelOf, hintOf, rename }
}
