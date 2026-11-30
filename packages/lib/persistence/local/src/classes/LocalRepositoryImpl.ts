/*
  Copyright (c) 2023 Contributors to the  Eclipse Foundation.
  This program and the accompanying materials are made
  available under the terms of the Eclipse Public License 2.0
  which is available at https://www.eclipse.org/legal/epl-2.0/
  SPDX-License-Identifier: EPL-2.0

  Contributors: Smart City Jena

*/

import type { Entity, Repository, WritableRepository } from 'org.eclipse.daanse.board.app.lib.api.persistence'
import { entryNameOf, entryPathOf, shownEntryName } from 'org.eclipse.daanse.board.app.lib.api.persistence'

import { BaseRepository } from 'org.eclipse.daanse.board.app.lib.repository.persistence'
import { VALIDITY_CHECK, identifier, ValidityCheckI } from 'org.eclipse.daanse.board.app.lib.persistence.util'

import { injectable, inject } from '@eclipse-daanse/tsm'
import {parse} from 'flatted';

@injectable()
export default class LocalRepositoryImpl extends BaseRepository implements WritableRepository {

  public static readonly type = 'localRepositories'
  /* tsm fuehrt das optionale Nachschlagen als Option statt als zweiten Decorator. */
  @inject(VALIDITY_CHECK, { optional: true })
  private readonly ValidityCheck!: ValidityCheckI

  init(url: URL, name: string, options?: object) {
    super.init(url, name, options)
  }

  sync(): Promise<Entity[]> {
    return Promise.resolve([])
  }

  async findAll(): Promise<Entity[]> {
    const ret: Entity[] = []
    for (const key of Object.keys(localStorage)) {
      const content = this.readWorkspace(key)
      if (content === undefined) continue
      ret.push({
        name: shownEntryName(key),
        uri: this.uriOf(key),
        data: content
      } as Entity)
    }
    return ret
  }

  /**
   * The workspace stored under `key`, or undefined when the key holds
   * something else.
   *
   * localStorage is shared with the rest of the origin - the theme and the
   * language sit there as plain strings like `auto` and `en`. Workspaces are
   * stored under bare keys, so there is no prefix to filter by; a value that
   * is not JSON, or JSON that is not a workspace, is simply not ours.
   */
  private readWorkspace(key: string): unknown {
    const raw = localStorage.getItem(key)
    if (raw === null) return undefined
    let content: unknown
    try {
      content = JSON.parse(raw)
      if (Array.isArray(content)) { // serialized by flatted
        content = parse(raw)
      }
    } catch {
      return undefined
    }
    return this.ValidityCheck?.checkContent(content) ? content : undefined
  }

  test() {
    this.ValidityCheck.checkContent({})
  }

  findByFragment(_pathname: string): Promise<Entity[]> {
    let pathname = (_pathname.charAt(0) == '/') ? _pathname.slice(1) : _pathname
    let ret: Entity[] = []
    if (this.readWorkspace(pathname) !== undefined) {
      ret.push({
        name: shownEntryName(pathname),
        uri: this.uriOf(pathname),
        data: localStorage.getItem(pathname)
      } as Entity)
    }
    return Promise.resolve(ret)
  }

  findByName(name: string): Promise<Entity[]> {
    return this.findByFragment(name)
  }

  findByUri(uri: URL): Promise<Entity[]> {
    return this.findByFragment(this.keyOf(uri))
  }

  async getEntityByUri(uri: URL): Promise<Entity | null> {
    if (uri.protocol != this.uri?.protocol || uri.hostname != this.uri?.hostname) {
      return Promise.resolve(null)
    }
    let entity = await this.findByFragment(this.keyOf(uri))

    return Promise.resolve(entity[0])
  }

  create(e: Entity): Promise<any> {
    if (this.checkURI(e)) {
      return Promise.reject('Entity Uri not set or not in Repo')
    }
    const name = entryNameOf(e.uri)
    /* Also under the encoded key an older version kept it under (#1450): the same board, not a second one. */
    if (Object.keys(localStorage).includes(name) || Object.keys(localStorage).includes(this.keyOf(e.uri))) {
      return Promise.reject('Entity allready exists! use update!')
    }
    if (e.name == undefined || e.name == '') {
      return Promise.reject('name not set in entity')
    }
    if (!e.uri.pathname.includes('.json')) {
      return Promise.reject('name not contains a .json file type')
    }
    localStorage.setItem(name, e.data)
    return Promise.resolve(true)
  }

  delete(e: Entity): Promise<any> {
    if (this.checkURI(e)) {
      return Promise.reject('Entity Uri not set or in Repo')
    }
    if (e.name == undefined || e.name == '') {
      return Promise.reject('name not set in entity')
    }
    if (!e.uri.pathname.includes('.json')) {
      return Promise.reject('name not contains a .json file type')
    }
    const name = this.keyOf(e.uri)

    localStorage.removeItem(name)
    return Promise.resolve(true)
  }

  update(e: Entity): Promise<any> {
    if (this.checkURI(e)) {
      return Promise.reject('Entity Uri not set or in Repo')
    }
    if (e.name == undefined || e.name == '') {
      return Promise.reject('name not set in entity')
    }
    if (!e.uri.pathname.includes('.json')) {
      return Promise.reject('name not contains a .json file type')
    }
    const name = this.keyOf(e.uri)
    if (!Object.keys(localStorage).includes(name)) {
      return Promise.reject('Entity not exists! use create!')
    }

    localStorage.setItem(name, e.data)
    return Promise.resolve(true)
  }

  /** The uri of the entry kept under `key`, its name encoded into the path. */
  private uriOf(key: string): URL {
    const uri = new URL(this.uri ?? '')
    uri.pathname = entryPathOf(key)
    return uri
  }

  /**
   * The key an entry's uri names.
   *
   * The decoded name, which is what entries are kept under since #1450.
   * Before that the key was the path as it stood - "Wetter%20Jena" - and a
   * uri written then (a board's origin, kept across reloads) still says so;
   * where only that key exists, it is the one meant. Nothing is renamed.
   */
  private keyOf(uri: URL): string {
    const name = entryNameOf(uri)
    const legacy = uri.pathname.replace(/^\//, '').replace(/\.json$/, '')
    if (legacy !== name && localStorage.getItem(name) === null && localStorage.getItem(legacy) !== null) {
      return legacy
    }
    return name
  }

  private checkURI(e: Entity) {
    return !e.uri || e.uri.protocol != this.uri?.protocol || e.uri.hostname != this.uri?.hostname
  }


}
