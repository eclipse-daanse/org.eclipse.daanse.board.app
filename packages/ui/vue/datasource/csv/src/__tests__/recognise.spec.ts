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

import { describe, expect, it } from 'vitest'
import type { RecognitionInput } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { recogniseCsv, separatorOf } from '../recognise'

/* Recorded from raw.githubusercontent.com, which sends CSV as text/plain. */
const COVID = 'Date,Country,Confirmed,Recovered,Deaths\n2020-01-22,Afghanistan,0,0,0\n2020-01-23,Afghanistan,0,0,0\n'

function input(address: string, contentType: string, body: string, json?: unknown): RecognitionInput {
  return { address, url: new URL(address), status: 200, contentType, header: () => null, body, json }
}

describe('recognising CSV', () => {
  it('by the content type, surely, with the separator the lines agree on', () => {
    const found = recogniseCsv(input('https://example.org/export?format=csv', 'text/csv; charset=utf-8', 'a;b\n1;2\n'))

    expect(found?.score).toBe(0.9)
    expect(found?.reason).toEqual({ key: 'datasourceCsv:Recognised.contentType', values: { type: 'text/csv' } })
    expect(found?.datasource.config).toEqual({ separators: [';'] })
    /* It reads a path below a REST connection: the form cuts the address. */
    expect(found?.connection).toBeUndefined()
  })

  it('by the name of a text answer, less surely', () => {
    const found = recogniseCsv(
      input(
        'https://raw.githubusercontent.com/datasets/covid-19/main/data/countries-aggregated.csv',
        'text/plain; charset=utf-8',
        COVID,
      ),
    )

    expect(found?.score).toBe(0.7)
    expect(found?.reason.key).toBe('datasourceCsv:Recognised.extension')
    expect(found?.datasource.config).toEqual({ separators: [','] })
  })

  it('leaves JSON alone, also under a .csv name', () => {
    expect(recogniseCsv(input('https://example.org/data.csv', 'application/json', '{}', {}))).toBeUndefined()
    expect(recogniseCsv(input('https://api.open-meteo.com/v1/forecast', 'application/json', '{}', {}))).toBeUndefined()
  })

  it('names no separator the lines do not agree on', () => {
    expect(separatorOf('a,b\nc\n')).toBeUndefined()
    expect(separatorOf('a\tb\n1\t2')).toBe('\t')
  })
})
