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
 * The connection contract.
 *
 * The contract and nothing else - the OSGi API bundle. Implementations
 * and consumers both depend on this package; neither depends on the other.
 */

import { serviceId } from 'org.eclipse.daanse.board.app.lib.core'
import type { IRequestParams, BaseConnectionConfig } from 'org.eclipse.daanse.board.app.lib.connection.base'
import type { Connection } from 'org.eclipse.daanse.board.app.lib.model.workspace'

export type { IRequestParams, BaseConnectionConfig }
export type { Connection }

export interface IConnection {
    fetch(config: IRequestParams, options?: any): Promise<any>;
    setConfig(config: any): void;
}

export interface PubSubConnection {
    setConfig(config: any): void;
    subscribe(subscriber: (event: PubSubEvents, data?: any) => any): void;
    unsubscribe(subscriber: () => any): void;
    notify(event: PubSubEvents, data?: any): void;
}

export type PubSubEvents = 'connect' | 'message' | 'close' | 'error';

/** What a {@link ConnectionIdentifiers.FromUrl} form asks to be created. */
export interface FromUrlProposal {
    /** An existing connection, by uid, or one to make. */
    connection:
        | { reuse: string }
        | { type: string; name: string; config: Record<string, unknown> };
    /** The data source to make on it. */
    datasource: { type: string; name: string; config: Record<string, unknown> };
}

/**
 * The answer to a pasted address, as "Create from URL" hands it to the
 * data source types that might recognise it (#1512). The same shape as
 * `RecognitionInput` in lib.api.datasource, which is what the shell passes on.
 */
export interface FromUrlAnswer {
    address: string;
    url: URL;
    status: number;
    contentType: string;
    header(name: string): string | null;
    body: string;
    json?: unknown;
}

/**
 * A data source type that recognised a pasted address, as the form shows
 * it: the type, its name, how sure it is and why, and what to make (#1512).
 * Without `connection`, the source reads a path below a REST connection on
 * the base the person chooses, as a plain REST source does.
 */
export interface FromUrlMatch {
    type: string;
    label: string;
    score: number;
    reason: { key: string; values?: Record<string, string> };
    connection?: { type: string; config: Record<string, unknown> };
    datasource: { config: Record<string, unknown>; name?: string };
}

export interface ConnectionIdentifiers {
    Connection: symbol;
    Settings: symbol;
    /**
     * What there is to look at on a connection of this type, if anything.
     *
     * Most connections have nothing: they are an address and a credential,
     * and the data belongs to the sources built on them. A catalogue is the
     * exception - a SPARQL endpoint holds the datasets one came to browse,
     * and reading them is a visit of its own, not a setting to change.
     *
     * A type that registers one is given a tab beside its settings, the way
     * a data source already is. Optional, and left out by every type that
     * has nothing to show.
     */
    Preview?: symbol;
    /**
     * The component a new connection of this type is filled in with, when
     * the type knows more than its model can say - XMLA asks the server for
     * its catalogues. It takes `config` like Settings, and is often the
     * same component. Optional: without it the create dialog builds its
     * form from the model.
     */
    Create?: symbol;
    /**
     * A form that turns one pasted address into a connection of this type
     * and a data source on it (#1502).
     *
     * People usually have one full URL, copied from an API's documentation
     * or the browser, not a base address and a path. A type that can read
     * such an address offers this; the shell shows it as "Create from URL"
     * wherever connections are made, and creates what the form proposes
     * through the same repository calls as the two create dialogs. The
     * component emits `create` with a {@link FromUrlProposal} and `cancel`.
     * It is given `recognise`, which asks the data source types whether
     * the answer is a service of theirs, best match first (#1512).
     * Optional: a type without one is simply not offered there.
     */
    FromUrl?: symbol;
    /**
     * The symbol this type wears in lists - a Material Symbols name.
     *
     * What a connection or source carries itself wins; this is what stands
     * there until somebody picks one, so a fresh workspace still reads as
     * more than rows of text.
     */
    icon?: string;
    /**
     * The type's .ecore file, as text.
     *
     * What a field is for is written in the model as a GenModel
     * `documentation` annotation, and the code generator drops it. Handing
     * the model over here is what lets a form explain itself - see
     * modelDocs in ui.vue.composables. Optional: a type without a model
     * still registers, it just has nothing to say about its fields.
     */
    Model?: string;
    /**
     * The language-pack namespace that names this type's fields - see the
     * same field on a data source type's identifiers.
     */
    namespace?: string;
}

export interface ConnectionRepository {
  /**
  * Resolves one of the identifiers a registered type entry carries
  * (Connection factory, Settings component). All of them are created with
  * Symbol.for, so the symbol's description IS the service id.
  */
  resolveIdentifier<T>(identifier: symbol): T;
  removeConnection(connectionId: string): void;
  getConnection(connectionId: string): IConnection | PubSubConnection;
  registerConnectionType(name: string, identifiers: ConnectionIdentifiers): void;
  /**
  * Nimmt die Registrierung eines Verbindungstyps zurück.
  *
  * Gegenstück zu registerConnectionType, damit ein Modul seine
  * Registrierung in deactivate() wieder aufheben kann. Betrifft nur den
  * Typ; bestehende Verbindungen werden über removeConnection entfernt.
  *
  * @returns ob der Typ registriert war
  */
  unregisterConnectionType(name: string): boolean;
  get registeredConnections(): string[];
  /**
   * Subscribes to type registrations and their withdrawal; returns the
   * unsubscribe function. A type's bundle may activate after whoever lists
   * the types has already looked.
   */
  onChange(listener: () => void): () => void;
  getConnectionIdentifiers(type: string): ConnectionIdentifiers;
  getRegisteredTypes(): string[];
  getConnectionType(connectionId: string): string;
  getConnectionId(connection: IConnection | PubSubConnection): string | undefined;
  getConnectionTypeFromConnection(connection: IConnection | PubSubConnection): string | undefined;
  registerConnection(connectionId: string, type: string, connectionConfig: BaseConnectionConfig): void;

  /*
   * The modelled side. A connection is an object in the workspace; the live
   * thing that talks to the endpoint is built from it and kept beside it.
   * Everything below writes both, so there is one way to change a
   * connection rather than one per caller.
   */

  /** The connections the workspace holds, in order. */
  getConnections(): Connection[];
  /** One of them, or nothing if no connection carries that uid. */
  getConnectionModel(connectionId: string): Connection | undefined;
  /** Adds one to the workspace and builds its live object. */
  createConnection(type: string, config?: Record<string, unknown>): Connection;
  /** Rebuilds the live object after the modelled one was changed. */
  saveConnection(connection: Connection): void;
  /** Builds a live object for every connection the workspace holds. */
  rebuildLive(): void;
  /**
   * Replaces every connection at once - what loading a stored workspace
   * does. Takes plain objects because that is the shape a stored board
   * holds; each becomes a modelled connection with its live object.
   */
  setConnections(connections: StoredConnection[]): void;
}

/** A connection as a stored board writes it. */
export interface StoredConnection {
  uid: string;
  name: string;
  type: string;
  config?: Record<string, unknown>;
}

export const CONNECTION_REPOSITORY = serviceId<ConnectionRepository>('ConnectionRepository')
export const identifier = Symbol.for(CONNECTION_REPOSITORY)
