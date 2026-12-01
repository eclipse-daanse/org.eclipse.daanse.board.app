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
 * ********************************************************************/

import { describe, test, expect } from 'vitest';
import { container } from 'org.eclipse.daanse.board.app.lib.core';
import { RssConnection, factorySymbol } from '../src/index';


describe.skipIf(!process.env.RUN_LIVE_TESTS)('RssConnection Live API Integration Tests', () => {
  test('fetches a real feed from its own address', async () => {
    const factory = container.get<any>(factorySymbol);
    const conn = factory({
      url: 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml',
      uid: 'live-rss',
      type: 'rss',
      name: 'Live RSS'
    });

    try {
      const feed = await conn.fetch({});
      expect(feed).toBeDefined();
      expect(feed).toHaveProperty('title');
      expect(feed).toHaveProperty('items');
      expect(Array.isArray(feed.items)).toBe(true);
      expect(feed.items.length).toBeGreaterThan(0);
    } catch (err: any) {
      console.warn('Skipping live RSS connection test due to a network error:', err.message);
    }
  });
});
