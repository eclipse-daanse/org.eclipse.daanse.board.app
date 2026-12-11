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
 * The one data source of an embedded widget. It runs nothing: it hands out
 * the data the page gave it and tells the widget when that changes.
 *
 * What a widget asks of its source beyond data - a member expanded, a
 * drilldown - needs a new answer, and only the page can run one. So such a
 * request leaves as an event, and the page answers it by setting new data.
 */

export type WidgetRequest = 'expand' | 'collapse' | 'drilldown' | 'drillup'

/** What a widget asked for, with what it said about it (the member, the area). */
export interface RequestEvent {
  request: WidgetRequest | string
  params: unknown
}

import { toRaw } from 'vue'

type Listener = () => unknown

export class StaticSource {
  private listeners = new Set<Listener>()

  constructor(
    /** The shape the widget reads: PivotTable, DataTable or ChartData. */
    public shape: string,
    data: unknown,
    private readonly onRequest: (event: RequestEvent) => void,
  ) {
    this.data = toRaw(data)
  }

  /*
   * The object itself, never a reactive proxy of it: a page that keeps its
   * answer in a ref hands over a proxy, and the widget copies what it reads
   * with structuredClone, which cannot copy a proxy.
   */
  private data: unknown

  /** New data: the widget reads it again, nothing is mounted anew. */
  set(data: unknown): void {
    this.data = toRaw(data)
    for (const listener of [...this.listeners]) listener()
  }

  async getData(type: string): Promise<unknown> {
    if (type !== this.shape) return null
    return this.data ?? null
  }

  /** The cube the data is from, for what the widget writes back (UPDATE CUBE). */
  cube = ''

  getCubeName(): string {
    return this.cube
  }

  getOriginalData(): unknown {
    return this.data
  }

  callEvent(request: string, params: unknown): void {
    this.onRequest({ request, params })
  }

  subscribe(listener: Listener): void {
    this.listeners.add(listener)
  }

  unsubscribe(listener: Listener): void {
    this.listeners.delete(listener)
  }

  destroy(): void {
    this.listeners.clear()
  }
}
