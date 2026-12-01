/*********************************************************************
 * Copyright (c) 2025 Contributors to the Eclipse Foundation.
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

import {
  BaseConnection,
  type BaseConnectionConfig,
  type IRequestParams,
} from 'org.eclipse.daanse.board.app.lib.connection.base'
import Parser from 'rss-parser/dist/rss-parser.js'

export interface IRssConnectionConfiguration extends BaseConnectionConfig {
  url: string
}

/**
 * Why a feed could not be read.
 *
 * - `cors`: the server answers, but does not let this page read the answer;
 * - `status`: it answered with an error status;
 * - `unreachable`: nothing answered at all.
 *
 * A preview reads `reason` to say which, rather than show nothing (#1513).
 */
export type FeedFailure = 'cors' | 'status' | 'unreachable'

export class FeedUnreadable extends Error {
  constructor(
    readonly url: string,
    readonly reason: FeedFailure,
    readonly status?: number,
  ) {
    super(`The feed at ${url} could not be read: ${reason}${status ? ` ${status}` : ''}`)
    this.name = 'FeedUnreadable'
  }
}

/**
 * Reads a feed from its own address.
 *
 * Feeds used to go through cors-anywhere.herokuapp.com, a public proxy that
 * no longer answers without a manual unlock - and which saw every feed a
 * board read (#1513). A feed is now asked for directly, as the REST
 * connection asks; one whose server sends no CORS headers is reported as
 * such instead of silently reading nothing.
 */
/* A scheme in front: `https:`, `http:`, `data:`. */
const ABSOLUTE = /^[a-z][a-z\d+.-]*:/i

export class RssConnection extends BaseConnection {
  private url: string = ''
  private parser: Parser | null = null

  constructor() {
    super()
  }

  init(configuration: IRssConnectionConfiguration): void {
    super.init(configuration)

    this.url = configuration.url
    this.parser = new Parser()
  }

  /**
   * `config.url` is the feed's path below the connection's address, where it
   * has one. A whole address there is used as it is: sources saved before
   * the path was read held the feed's full URL in it, and appending that
   * to the connection's address would ask for neither (#1513).
   */
  async fetch(config: IRequestParams): Promise<any> {
    const path = (config as { url?: string } | undefined)?.url ?? ''
    const url = ABSOLUTE.test(path) ? path : this.url + path
    let response: Response
    try {
      response = await fetch(url)
    } catch {
      throw new FeedUnreadable(url, await whyNoResponse(url))
    }
    if (!response.ok) throw new FeedUnreadable(url, 'status', response.status)
    return this.parser!.parseString(await response.text())
  }

  setConfig(): void {
    throw new Error('Method not implemented.')
  }

  static validateConfiguration(configuration: IRssConnectionConfiguration) {
    if (!configuration.url) {
      return false
    }

    return true
  }
}

/*
 * A browser throws the same TypeError for a network failure and for a
 * missing CORS header, on purpose. Asking again in `no-cors` mode tells
 * them apart: an opaque answer means the server is there and only the
 * permission is missing.
 *
 * Mixed content (an http feed on an https board) and a Content Security
 * Policy whose connect-src leaves the feed out block the probe as well, so
 * those read as `unreachable` - the address is not reachable from this page.
 */
async function whyNoResponse(url: string): Promise<FeedFailure> {
  try {
    await fetch(url, { method: 'HEAD', mode: 'no-cors' })
    return 'cors'
  } catch {
    return 'unreachable'
  }
}
