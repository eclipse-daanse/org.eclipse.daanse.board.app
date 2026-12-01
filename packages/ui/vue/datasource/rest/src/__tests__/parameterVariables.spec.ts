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
import { describe, expect, it, vi } from 'vitest'
import {
  candidates,
  CONSTANT_VARIABLE_TYPE,
  makePathVariable,
  makeVariables,
  variableIn,
  variableNameFor,
} from '../parameterVariables'

/* A parameter made into a board variable in one step (#1501). */
describe('variableNameFor', () => {
  it('takes the parameter name where it is free', () => {
    expect(variableNameFor('latitude', new Set())).toBe('latitude')
  })

  it('numbers a name that is taken, and never reuses one', () => {
    expect(variableNameFor('latitude', new Set(['latitude']))).toBe('latitude2')
    expect(variableNameFor('latitude', new Set(['latitude', 'latitude2']))).toBe('latitude3')
  })

  it('makes a name `$name` can stand for', () => {
    expect(variableNameFor('forecast-days', new Set())).toBe('forecast_days')
    expect(variableNameFor('hourly[]', new Set())).toBe('hourly')
    expect(variableNameFor('2nd', new Set())).toBe('_2nd')
    expect(variableNameFor('--', new Set())).toBe('parameter')
  })
})

describe('which rows are variables', () => {
  it('reads a value that is nothing but a variable', () => {
    expect(variableIn('$latitude')).toBe('latitude')
    expect(variableIn(' $latitude ')).toBe('latitude')
    expect(variableIn('$latitude km')).toBeUndefined()
    expect(variableIn('50.93')).toBeUndefined()
  })

  it('offers only named rows that hold no variable yet', () => {
    expect(
      candidates([
        { name: 'latitude', value: '50.93' },
        { name: '', value: 'x' },
        { name: 'station', value: '$station' },
        { name: 'range', value: 'from $start' },
        { name: 'flag', value: '' },
      ]),
    ).toEqual([0, 4])
  })
})

describe('makeVariables', () => {
  const rows = () => [
    { name: 'latitude', value: '50.93' },
    { name: 'longitude', value: '11.59' },
    { name: 'timezone', value: 'Europe/Berlin' },
  ]

  it('creates one variable with the row’s value and puts its name in the row', () => {
    const repository = { registerVariable: vi.fn() }
    const made = makeVariables(repository, rows(), [0], [])

    expect(repository.registerVariable).toHaveBeenCalledTimes(1)
    expect(repository.registerVariable).toHaveBeenCalledWith('latitude', CONSTANT_VARIABLE_TYPE, {
      value: '50.93',
      scope: 'global',
    })
    expect(made.created).toEqual(['latitude'])
    expect(made.parameters).toEqual([
      { name: 'latitude', value: '$latitude' },
      { name: 'longitude', value: '11.59' },
      { name: 'timezone', value: 'Europe/Berlin' },
    ])
  })

  it('makes all at once, and none twice', () => {
    const repository = { registerVariable: vi.fn() }
    const first = makeVariables(repository, rows(), [0], [])
    const all = makeVariables(repository, first.parameters, [0, 1, 2], ['latitude'])

    expect(all.created).toEqual(['longitude', 'timezone'])
    expect(all.parameters.map((each) => each.value)).toEqual(['$latitude', '$longitude', '$timezone'])
    expect(repository.registerVariable).toHaveBeenCalledTimes(3)
  })

  it('does not overwrite a variable of the same name', () => {
    const repository = { registerVariable: vi.fn() }
    const made = makeVariables(repository, rows(), [0, 1], ['latitude', 'longitude', 'longitude2'])

    expect(made.created).toEqual(['latitude2', 'longitude3'])
    expect(made.parameters[0].value).toBe('$latitude2')
    expect(repository.registerVariable.mock.calls.map((call) => call[0])).toEqual(['latitude2', 'longitude3'])
  })

  it('names two rows of one name apart', () => {
    const repository = { registerVariable: vi.fn() }
    const made = makeVariables(
      repository,
      [
        { name: 'hourly', value: 'temperature_2m' },
        { name: 'hourly', value: 'rain' },
      ],
      [0, 1],
      [],
    )
    expect(made.created).toEqual(['hourly', 'hourly2'])
  })
})

describe('makePathVariable', () => {
  it('creates a variable holding the path, and puts it in the path’s place', () => {
    const repository = { registerVariable: vi.fn() }
    expect(makePathVariable(repository, 'v1/forecast', ['path'])).toEqual({ path: '$path2', created: ['path2'] })
    expect(repository.registerVariable).toHaveBeenCalledWith('path2', CONSTANT_VARIABLE_TYPE, {
      value: 'v1/forecast',
      scope: 'global',
    })
  })

  it('makes none of an empty path, or one that already holds a variable', () => {
    const repository = { registerVariable: vi.fn() }
    expect(makePathVariable(repository, ' ', [])).toBeUndefined()
    expect(makePathVariable(repository, '$path', [])).toBeUndefined()
    expect(repository.registerVariable).not.toHaveBeenCalled()
  })
})
