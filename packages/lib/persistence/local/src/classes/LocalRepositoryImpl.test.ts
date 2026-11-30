/*
  Copyright (c) 2026 Contributors to the  Eclipse Foundation.
  This program and the accompanying materials are made
  available under the terms of the Eclipse Public License 2.0
  which is available at https://www.eclipse.org/legal/epl-2.0/
  SPDX-License-Identifier: EPL-2.0

  Contributors: Smart City Jena
*/
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ValidityCheck from '../../../util/src/utils/ValidityCheck'
import LocalRepositoryImpl from './LocalRepositoryImpl'
import { entryPathOf } from 'org.eclipse.daanse.board.app.lib.api.persistence'

/*
 * localStorage is shared with everything else on the origin: the theme and
 * the language are stored there as plain strings. The repository reads every
 * key, so it has to pass over the ones that are not its own without noise.
 */
function repository(): LocalRepositoryImpl {
  const repo = new LocalRepositoryImpl()
  ;(repo as unknown as { ValidityCheck: ValidityCheck }).ValidityCheck = new ValidityCheck()
  repo.init(new URL('local://localhost/'), 'local')
  return repo
}

const workspace = { datasources: [], conections: [] }

describe('LocalRepositoryImpl', () => {
  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('findAll passes over values other code stored, without logging', async () => {
    localStorage.setItem('theme', 'auto')
    localStorage.setItem('language', 'en')
    localStorage.setItem('count', '3')
    localStorage.setItem('board', JSON.stringify(workspace))
    const log = vi.spyOn(console, 'log')
    const error = vi.spyOn(console, 'error')
    const warn = vi.spyOn(console, 'warn')

    const found = await repository().findAll()

    expect(found.map((e) => e.name)).toEqual(['board'])
    expect(log).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it('findByName finds nothing under a key holding a plain string', async () => {
    localStorage.setItem('theme', 'auto')

    await expect(repository().findByName('theme')).resolves.toEqual([])
  })

  it('findAll passes over the labels people gave places (#1452)', async () => {
    localStorage.setItem('daanse.board.placeLabels', JSON.stringify({ 'file:///': 'Mein Laptop' }))

    await expect(repository().findAll()).resolves.toEqual([])
  })
})

/*
 * A place's label comes with its entry in config.json, beside name and url
 * (#1452). Configurations written before there were labels have none; the
 * place then has no label of its own and the app shows a default for its kind.
 */
describe('the label of a place', () => {
  it('is taken from the configuration entry, trimmed', () => {
    const repo = new LocalRepositoryImpl()
    repo.init(new URL('file://localhost'), 'BrowserFileRepo', { name: 'BrowserFileRepo', url: 'file://localhost', label: '  Team-Ablage ' })

    expect(repo.label).toBe('Team-Ablage')
    expect(repo.name).toBe('BrowserFileRepo')
  })

  it('is absent for an entry written before there were labels, or with an empty one', () => {
    const old = new LocalRepositoryImpl()
    old.init(new URL('file://localhost'), 'BrowserFileRepo', { name: 'BrowserFileRepo', url: 'file://localhost' })
    const empty = new LocalRepositoryImpl()
    empty.init(new URL('file://localhost'), 'BrowserFileRepo', { label: '  ' })
    const bare = new LocalRepositoryImpl()
    bare.init(new URL('file://localhost'), 'BrowserFileRepo')

    expect(old.label).toBeUndefined()
    expect(empty.label).toBeUndefined()
    expect(bare.label).toBeUndefined()
  })
})

/*
 * A name with a space or an umlaut (#1450). It was kept under its encoded
 * path - the key "Wetter%20Jena" - and shown that way. Entries stored like
 * that before stay under their key; they are shown decoded and still load
 * and save, also from a uri remembered as the board's origin back then.
 */
describe('an entry whose name has a space or an umlaut', () => {
  const base = 'file://localhost'
  const uriOf = (name: string) => {
    const uri = new URL(base)
    uri.pathname = entryPathOf(name)
    return uri
  }
  const stored = (name: string) => JSON.stringify({ ...workspace, name })

  function browser(): LocalRepositoryImpl {
    const repo = new LocalRepositoryImpl()
    ;(repo as unknown as { ValidityCheck: ValidityCheck }).ValidityCheck = new ValidityCheck()
    repo.init(new URL(base), 'BrowserFileRepo')
    return repo
  }

  beforeEach(() => localStorage.clear())
  afterEach(() => localStorage.clear())

  it('is kept under the name as typed, listed by it, and read back through its listed uri', async () => {
    const repo = browser()
    await repo.create({ name: 'Wetter Jena', uri: uriOf('Wetter Jena'), data: stored('a') })
    await repo.create({ name: 'Bodenfeuchte Süd', uri: uriOf('Bodenfeuchte Süd'), data: stored('b') })

    expect(Object.keys(localStorage).sort()).toEqual(['Bodenfeuchte Süd', 'Wetter Jena'])
    const listed = await repo.findAll()
    expect(listed.map((e) => e.name).sort()).toEqual(['Bodenfeuchte Süd', 'Wetter Jena'])
    const wetter = listed.find((e) => e.name === 'Wetter Jena')!
    expect((await repo.getEntityByUri(wetter.uri))?.data).toBe(stored('a'))

    await repo.update({ name: 'Wetter Jena', uri: wetter.uri, data: stored('a2') })
    expect(localStorage.getItem('Wetter Jena')).toBe(stored('a2'))
  })

  it('stored encoded before is shown decoded, loads, and is saved to under its old key', async () => {
    localStorage.setItem('Wetter%20Jena', stored('old'))
    const repo = browser()

    const [entry] = await repo.findAll()
    expect(entry!.name).toBe('Wetter Jena')
    expect((await repo.getEntityByUri(entry!.uri))?.data).toBe(stored('old'))

    /* The uri the board's origin was remembered with then: the key as a path. */
    const remembered = new URL('file://localhost/Wetter%20Jena.json')
    expect((await repo.getEntityByUri(remembered))?.data).toBe(stored('old'))
    await repo.update({ name: 'Wetter Jena', uri: remembered, data: stored('newer') })

    expect(localStorage.getItem('Wetter%20Jena')).toBe(stored('newer'))
    expect(localStorage.getItem('Wetter Jena')).toBeNull()
  })

  it('is not stored a second time under its decoded name when the old key holds it', async () => {
    localStorage.setItem('Wetter%20Jena', stored('old'))
    const repo = browser()

    await expect(repo.create({ name: 'Wetter Jena', uri: uriOf('Wetter Jena'), data: stored('new') })).rejects.toMatch(/exists/)
    expect(Object.keys(localStorage)).toEqual(['Wetter%20Jena'])
    expect(localStorage.getItem('Wetter%20Jena')).toBe(stored('old'))
  })
})
