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
 * The persistence contract.
 *
 * The contract and nothing else - the OSGi API bundle. Implementations
 * and consumers both depend on this package; neither depends on the other.
 */

import { serviceId } from 'org.eclipse.daanse.board.app.lib.core'

/*
  Copyright (c) 2023 Contributors to the  Eclipse Foundation.
  This program and the accompanying materials are made
  available under the terms of the Eclipse Public License 2.0
  which is available at https://www.eclipse.org/legal/epl-2.0/
  SPDX-License-Identifier: EPL-2.0

  Contributors: Smart City Jena

*/

import type {Component} from "vue";

export interface RepositoryRegistryI {
    register(repo:Repository):void;
    getAvailableReposetories():Promise<Repository[]>;
    findRepositoryByName(name:string):Promise<Repository|undefined>;
    findRepositoryByUri(uri:URL):Promise<Repository|undefined>;
    unregister(url:URL):void;
    registerRepoType(type:string,symbol:Symbol):void;
    registerViewForRepoType(type:string,component:Component):void;
    getViewForRepoType(type:string):Component|undefined;
    isViewForRepoType(type:string):boolean;
}
export interface Repository{
    /** Identifies the place in code and configuration. Not for showing. */
    readonly name:string;
    readonly uri:URL;
    /** What the deployment calls the place, if it named it. */
    readonly label?:string;
    init(uri: URL, name: string, options?: any): unknown
    getEntityByUri(uri: URL): Promise<Entity | null>;
    findAll(): Promise<Entity[]>;
    sync(): Promise<Entity[]>
}
export interface Entity{
    name?:string,
    uri:URL,
    data:any,
}

export interface WritableRepository extends Repository{
    create(e:Entity):Promise<any>
    update(e:Entity):Promise<any>
    delete(e:Entity):Promise<any>
    auth(options:any):Promise<any>
}

/** Notified when a repository is registered or unregistered. */
export interface RepositoryObserver {
  update(event: 'register' | 'unregister', repo: Repository): void
}

export interface RepositoryRegistry {
  addObserver(observer: RepositoryObserver): void;
  removeObserver(observer: RepositoryObserver): void;
  findRepositoryByName(name: string): Promise<Repository | undefined>;
  findRepositoryByUri(uri: URL): Promise<Repository | undefined>;
  getAvailableReposetories(): Promise<Repository[]>;
  register(repo: Repository): void;
  registerRepoType(type: string, symbol: Symbol): void;
  registerViewForRepoType(type: string, component: Component): void;
  getViewForRepoType(type: string): Component | undefined;
  isViewForRepoType(type: string): boolean;
  unregister(url: URL): void;
}

export const REPOSITORY_REGISTRY = serviceId<RepositoryRegistry>('RepositoryRegistry')
export const identifier = Symbol.for(REPOSITORY_REGISTRY)

/*
 * How an entry's name becomes the path of its uri, and back (#1450).
 *
 * The name is what a person typed - "Wetter Jena", "Bodenfeuchte Süd". A
 * URL keeps its path percent-encoded, so the name has to be encoded on the
 * way in and decoded on the way out; reading `uri.pathname` as the name gave
 * "Wetter%20Jena" as a localStorage key, a file name and a label. A slash
 * stays a slash: it is how a name says which folder it sits in.
 */

/** The path of the entry called `name`: `/Wetter%20Jena.json`. */
export function entryPathOf(name: string): string {
  return '/' + name.split('/').map(encodeURIComponent).join('/') + '.json'
}

/** The name an entry's uri carries, decoded: `Wetter Jena`. */
export function entryNameOf(uri: URL): string {
  const path = uri.pathname.replace(/^\//, '').replace(/\.json$/, '')
  return path.split('/').map(decodeSegment).join('/')
}

/**
 * The name to show for a name that was stored before #1450.
 *
 * Those were kept encoded - the key in this browser is "Wetter%20Jena". They
 * are left where they are, under that key, and only shown as what they were
 * meant to be called. A name that does not decode is shown as it stands.
 *
 * A name somebody typed with a literal escape in it - "Q3%20Plan" - is shown
 * decoded as well. Stored before #1450, it cannot be told apart from an
 * encoded one, and the encoded ones are the many; the entry itself is not
 * touched, only how it is shown.
 */
export function shownEntryName(stored: string): string {
  return /%[0-9a-f]{2}/i.test(stored) ? stored.split('/').map(decodeSegment).join('/') : stored
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}
