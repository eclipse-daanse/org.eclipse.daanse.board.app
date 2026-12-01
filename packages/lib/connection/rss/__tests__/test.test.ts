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

import assert from 'assert';
import { describe, test, vi, afterEach, expect } from 'vitest';
import { DefaultServiceRegistry } from '@eclipse-daanse/tsm';
import { activate, factorySymbol as rssFactorySymbol, FeedUnreadable, RssConnection } from '../src/index';

/* A feed as a server sends it, trimmed to what the parser has to read. */
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>Recorded Feed</title>
  <link>https://example.com/</link>
  <item><title>Item 1</title><link>https://example.com/1</link></item>
  <item><title>Item 2</title><link>https://example.com/2</link></item>
</channel></rss>`;

/*
 * The package registers its factory when it is activated; the Inversify
 * container these tests were written against is gone. The id is a string,
 * and factorySymbol is Symbol.for(it).
 */
function factoryOf() {
  const services = new DefaultServiceRegistry();
  activate({ services } as never);
  return services.getRequired<(config: never) => never>(
    Symbol.keyFor(rssFactorySymbol) ?? String(rssFactorySymbol.description),
  );
}

describe('RSS Connection Unit/Integration Tests', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('factory is bound and registers correctly in container', () => {
    const factory = factoryOf();
    assert.ok(factory, 'RssConnectionFactory should be bound in the container');

    const config = { url: 'https://example.com/rss.xml', uid: 'rss-test', type: 'rss', name: 'RSS Connection' };
    const connection = factory(config);
    assert.ok(connection instanceof RssConnection, 'Should construct a valid RssConnection instance');
  });

  test('validateConfiguration requires a url', () => {
    const valid = RssConnection.validateConfiguration({ url: 'https://example.com/feed', uid: 'rss-test-1', type: 'rss', name: 'RSS 1' });
    const invalid = RssConnection.validateConfiguration({ url: '', uid: 'rss-test-2', type: 'rss', name: 'RSS 2' });

    assert.strictEqual(valid, true, 'Valid config should pass validation');
    assert.strictEqual(invalid, false, 'Config without URL should fail validation');
  });

  /* #1513: no public proxy in between - the feed's own address, and the path a source adds. */
  test('fetches the feed from its own address and parses it', async () => {
    const fetch = vi.fn(async () => new Response(FEED, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const connection = factoryOf()({ url: 'https://example.com/', uid: 'rss-test-3', type: 'rss', name: 'RSS 3' } as never) as RssConnection;

    const feed = await connection.fetch({ url: 'rss.xml' } as never);

    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0]).toEqual(['https://example.com/rss.xml']);
    expect(feed.title).toBe('Recorded Feed');
    expect(feed.items.map((item: { title: string }) => item.title)).toEqual(['Item 1', 'Item 2']);
  });

  test('uses a whole address a source holds as it is, not after its own', async () => {
    const fetch = vi.fn(async () => new Response(FEED, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const connection = factoryOf()({ url: 'https://example.com/rss.xml', uid: 'rss-test-7', type: 'rss', name: 'RSS 7' } as never) as RssConnection;

    await connection.fetch({ url: 'https://example.com/rss.xml' } as never);

    expect(fetch.mock.calls[0]).toEqual(['https://example.com/rss.xml']);
  });

  test('says it is CORS when the server answers but not to this page', async () => {
    /* The browser's TypeError for the read, an opaque answer for the no-cors probe. */
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.mode === 'no-cors') return { ok: false, status: 0, type: 'opaque' };
      throw new TypeError('Failed to fetch');
    }));
    const connection = factoryOf()({ url: 'https://no-cors.example.com/feed', uid: 'rss-test-4', type: 'rss', name: 'RSS 4' } as never) as RssConnection;

    const failure = await connection.fetch({} as never).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(FeedUnreadable);
    expect((failure as FeedUnreadable).reason).toBe('cors');
  });

  test('says it is unreachable when nothing answers at all', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));
    const connection = factoryOf()({ url: 'https://nowhere.example.com/feed', uid: 'rss-test-5', type: 'rss', name: 'RSS 5' } as never) as RssConnection;

    const failure = await connection.fetch({} as never).catch((error: unknown) => error);

    expect((failure as FeedUnreadable).reason).toBe('unreachable');
  });

  test('passes on the status of an answer that is an error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('gone', { status: 404 })));
    const connection = factoryOf()({ url: 'https://example.com/old-feed', uid: 'rss-test-6', type: 'rss', name: 'RSS 6' } as never) as RssConnection;

    const failure = await connection.fetch({} as never).catch((error: unknown) => error);

    expect(failure).toMatchObject({ reason: 'status', status: 404 });
  });
});
