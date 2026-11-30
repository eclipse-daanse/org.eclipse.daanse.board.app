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

/*
 * A board called "Wetter Jena" is written to `Wetter Jena.json`, not to
 * `Wetter%20Jena.json` (#1450). A file written under the encoded name
 * before stays where it is, is listed decoded, and is still read and
 * written - also through the uri a board's origin was remembered with.
 */

import { describe, expect, test, vi } from 'vitest'
import { entryPathOf } from 'org.eclipse.daanse.board.app.lib.api.persistence'
import FileSystemRepositoryImpl from '../src/classes/FileSystemRepositoryImpl'

vi.mock('../src/classes/handleStore', async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  ensurePermission: async () => true,
}))

/** A folder held in memory, as much of FileSystemDirectoryHandle as the repository uses. */
class MemoryFolder {
  kind = 'directory' as const
  files = new Map<string, string>()
  constructor(public name: string) {}

  async *entries() {
    for (const [name, text] of this.files) yield [name, this.fileHandle(name, text)] as const
  }

  private fileHandle(name: string, text: string) {
    const folder = this
    return {
      kind: 'file' as const,
      name,
      async getFile() {
        return { text: async () => folder.files.get(name) ?? text }
      },
      async createWritable() {
        let written = ''
        return {
          write: async (data: string) => void (written += data),
          close: async () => void folder.files.set(name, written),
        }
      },
    }
  }

  async getFileHandle(name: string, options?: { create?: boolean }) {
    if (!this.files.has(name)) {
      if (!options?.create) throw new DOMException('not found', 'NotFoundError')
      this.files.set(name, '')
    }
    return this.fileHandle(name, this.files.get(name)!)
  }

  async getDirectoryHandle(): Promise<never> {
    throw new DOMException('not found', 'NotFoundError')
  }
}

const board = (name: string) => JSON.stringify({ datasources: [], conections: [], name })

function folderPlace(folder: MemoryFolder) {
  const repo = new FileSystemRepositoryImpl()
  repo.init(new URL('folder://boards/'), 'boards', { handle: folder as unknown as FileSystemDirectoryHandle })
  return repo
}

const uriOf = (name: string) => {
  const uri = new URL('folder://boards/')
  uri.pathname = entryPathOf(name)
  return uri
}

describe('a folder entry whose name has a space or an umlaut', () => {
  test('is written under the name as typed and listed by it', async () => {
    const folder = new MemoryFolder('boards')
    const repo = folderPlace(folder)

    await repo.create({ name: 'Bodenfeuchte Süd', uri: uriOf('Bodenfeuchte Süd'), data: board('a') })

    expect([...folder.files.keys()]).toEqual(['Bodenfeuchte Süd.json'])
    const [entry] = await repo.findAll()
    expect(entry!.name).toBe('Bodenfeuchte Süd')
    expect((await repo.getEntityByUri(entry!.uri))?.name).toBe('Bodenfeuchte Süd')
  })

  test('written encoded before is listed decoded and saved to in place', async () => {
    const folder = new MemoryFolder('boards')
    folder.files.set('Wetter%20Jena.json', board('old'))
    const repo = folderPlace(folder)

    const [entry] = await repo.findAll()
    expect(entry!.name).toBe('Wetter Jena')
    expect(await repo.getEntityByUri(entry!.uri)).not.toBeNull()

    const remembered = new URL('folder://boards/Wetter%20Jena.json')
    await repo.update({ name: 'Wetter Jena', uri: remembered, data: board('newer') })

    expect([...folder.files.keys()]).toEqual(['Wetter%20Jena.json'])
    expect(folder.files.get('Wetter%20Jena.json')).toBe(board('newer'))
  })

  test('is not written a second time under its decoded name when the old file holds it', async () => {
    const folder = new MemoryFolder('boards')
    folder.files.set('Wetter%20Jena.json', board('old'))
    const repo = folderPlace(folder)

    await expect(repo.create({ name: 'Wetter Jena', uri: uriOf('Wetter Jena'), data: board('new') })).rejects.toMatch(/exists/)
    expect([...folder.files.keys()]).toEqual(['Wetter%20Jena.json'])
  })
})
