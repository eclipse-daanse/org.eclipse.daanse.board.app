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
 * What a git place lists, and what it does when it starts without its
 * branches (#1247). Against an in-memory commit, not GitHub.
 */

import { describe, expect, it } from 'vitest'
import GitRepositoryImpl from './GitRepositoryImpl'
import File from '../git_api/services/common/File'
import Folder from '../git_api/services/common/Folder'

const content = {} as never

function commitWith(files: unknown[]) {
  return { hash: 'c1', creation_date: '2026-11-05', fetchFiles: async () => files }
}

function repositoryOn(files: unknown[], branchFetches = { count: 0 }) {
  const repository = new GitRepositoryImpl()
  const branch = { owner: 'owner', sha: 'b1', name: 'main', getCommits: () => [commitWith(files)] }
  const state = repository as unknown as Record<string, unknown>
  state.uri = new URL('https://github.com/owner/repo')
  state.provider = {
    fetchBranches: async () => {
      branchFetches.count += 1
      return [branch]
    },
    getBranches: () => (branchFetches.count > 1 ? [branch] : []),
  }
  ;(branch as Record<string, unknown>).fetchCommits = async () => branch.getCommits()
  return repository
}

describe('a git place', () => {
  it('lists the stored states - .json files - and nothing else', async () => {
    const sub = new Folder('dash', 'c1', { getFiles: async () => [new File('b.json', 'dash/b.json', 'h', content)] } as never)
    const repository = repositoryOn([
      new File('a.json', 'a.json', 'h', content),
      new File('README.md', 'README.md', 'h', content),
      new File('.gitignore', '.gitignore', 'h', content),
      sub,
    ], { count: 1 } /* the branches come on the first fetch */)
    const names = (await repository.findAll()).map((entry) => entry.name)
    expect(names).toEqual(['a.json', 'dash/b.json'])
  })

  it('fetches its branches again when the first attempt found none', async () => {
    const fetches = { count: 0 }
    const repository = repositoryOn([new File('a.json', 'a.json', 'h', content)], fetches)
    /* The start found nothing - offline, or GitHub's limit used up. */
    await (repository as unknown as { loadBranches(): Promise<void> }).loadBranches()
    expect(fetches.count).toBe(1)

    const names = (await repository.findAll()).map((entry) => entry.name)
    expect(fetches.count).toBe(2)
    expect(names).toEqual(['a.json'])
  })
})

/*
 * File names with a space (#1450). A listed uri encodes the path and loading
 * decodes it, so a file called "Wetter Jena.json" and one an older version
 * wrote as "Wetter%20Jena.json" are both found again - each as itself.
 */
describe('a git file whose name has a space', () => {
  function readable(name: string) {
    const file = new File(name, name, `h-${name}`, content)
    ;(file as unknown as { fetchContent: () => Promise<void> }).fetchContent = async () => {}
    ;(file as unknown as { getContent: () => string }).getContent = () => `content of ${name}`
    return file
  }

  it('is listed by its name and loads, also when an older version wrote it encoded', async () => {
    const repository = repositoryOn([readable('Wetter Jena.json'), readable('Alt%20S%C3%BCd.json')], { count: 1 })
    const listed = await repository.findAll()
    expect(listed.map((entry) => entry.name)).toEqual(['Wetter Jena.json', 'Alt Süd.json'])
    expect(new Set(listed.map((entry) => String(entry.uri))).size).toBe(2)

    const loaded = await Promise.all(listed.map((entry) => repository.getEntityByUri(entry.uri)))
    expect(loaded.map((entry) => entry?.data)).toEqual([
      'content of Wetter Jena.json',
      'content of Alt%20S%C3%BCd.json',
    ])
  })
})

