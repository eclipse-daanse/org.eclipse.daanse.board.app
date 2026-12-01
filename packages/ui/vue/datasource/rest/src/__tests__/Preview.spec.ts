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
 * ********************************************************************/

// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { reactive } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { identifier as datasourceRepository } from 'org.eclipse.daanse.board.app.lib.api.datasource'

/* Stood in for, because what is under test is the number it is handed. */
vi.mock('vue-json-pretty', () => ({
  default: {
    name: 'VueJsonPretty',
    props: ['data', 'height', 'deep', 'virtual', 'selectedValue'],
    emits: ['update:selectedValue'],
    template: '<div class="tree" :data-height="height" />',
  },
}))

import Preview from '../Preview.vue'

/** How tall the panes pretend to be; jsdom lays nothing out on its own. */
const PANE = 900

const answer = { entries: [{ id: 1 }, { id: 2 }] }

/* What the endpoint does, per test: answer this, or refuse. */
let whole: unknown = answer
let refuses = false

class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const store = {
  getData: vi.fn(async () => {
    if (refuses) throw new Error('404')
    return (whole as any)?.entries ?? null
  }),
  getOriginalData: vi.fn(async () => {
    if (refuses) throw new Error('404')
    return whole
  }),
  destroy: vi.fn(),
}

const repository = {
  getDatasourceIdentifiers: () => ({ Store: Symbol.for('store'), Preview: null, Settings: null }),
  resolveIdentifier: () => () => store,
}

beforeEach(() => {
  whole = answer
  refuses = false
  vi.stubGlobal('ResizeObserver', StubObserver)
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => PANE,
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete (HTMLElement.prototype as any).clientHeight
})

function previewOf() {
  return mount(Preview, {
    props: { dataSource: { type: 'rest', config: { selectedJSONValue: '' } } },
    global: {
      provide: { [datasourceRepository]: repository },
    },
  })
}

/*
 * Virtual scrolling draws the rows that fit in the height it is given and
 * no others, so a height left at its starting value is a tree drawn in the
 * top third of its pane with the rest of the pane empty.
 *
 * Both panes stand behind a v-if on the store, and the store is built in a
 * mounted hook - so when this component mounted, neither element existed.
 * Measuring there read nothing, observed nothing, and never ran again.
 */
describe('how tall the trees are drawn', () => {
  it('measures each pane once it is there', async () => {
    const preview = previewOf()
    await flushPromises()

    const trees = preview.findAll('.tree')
    expect(trees).toHaveLength(2)
    for (const tree of trees) {
      expect(tree.attributes('data-height')).toBe(String(PANE))
    }
  })

  it('has no pane to measure before the store is built', () => {
    const preview = previewOf()
    expect(preview.findAll('.tree')).toHaveLength(0)
  })
})

/*
 * Why there is nothing, where there is nothing (#1194).
 *
 * An answer that did not come back, one that came back empty and one
 * that has not come back yet drew the same blank pane - and a rejected
 * read drew it with the reason in the console, where nobody looking at
 * the screen will find it.
 */
describe('when there is nothing to show', () => {
  it('says the endpoint gave nothing, rather than drawing empty panes', async () => {
    whole = null
    const preview = previewOf()
    await flushPromises()

    expect(preview.find('[role="alert"]').text()).toBe('Preview.failed')
    expect(preview.findAll('.tree')).toHaveLength(0)
  })

  it('says the same where the read was refused outright', async () => {
    refuses = true
    const preview = previewOf()
    await flushPromises()

    expect(preview.find('[role="alert"]').text()).toBe('Preview.failed')
    expect(preview.findAll('.tree')).toHaveLength(0)
  })

  it('says an answer came back empty, which is not the same thing', async () => {
    whole = {}
    const preview = previewOf()
    await flushPromises()

    expect(preview.find('[role="status"]').text()).toBe('Preview.empty')
    expect(preview.findAll('.tree')).toHaveLength(0)
  })

  it('draws the trees where there is an answer', async () => {
    const preview = previewOf()
    await flushPromises()

    expect(preview.find('[role="alert"]').exists()).toBe(false)
    expect(preview.findAll('.tree')).toHaveLength(2)
  })
})

/*
 * The state between asking and being answered (#1194), and the one the
 * two views used to disagree about.
 */
describe('while the source has not answered', () => {
  it('says it is reading', async () => {
    /* Both halves are awaited together, so both have to be let go. */
    const waiting: Array<(value: unknown) => void> = []
    const held = () => new Promise((resolve) => waiting.push(resolve))
    const answerNow = (value: unknown) => waiting.forEach((resolve) => resolve(value))
    const slow = {
      getData: vi.fn(held),
      getOriginalData: vi.fn(held),
      destroy: vi.fn(),
    }
    const preview = mount(Preview, {
      props: { dataSource: { type: 'rest', config: { selectedJSONValue: '' } } },
      global: {
        provide: {
          [datasourceRepository]: {
            getDatasourceIdentifiers: () => ({ Store: Symbol.for('store'), Preview: null, Settings: null }),
            resolveIdentifier: () => () => slow,
          },
        },
      },
    })
    await flushPromises()

    expect(preview.find('[role="status"]').text()).toBe('Preview.loading')
    expect(preview.findAll('.tree')).toHaveLength(0)

    answerNow(answer)
    await flushPromises()
    expect(preview.find('[role="status"]').exists()).toBe(false)
  })

  /*
   * The map decides "is there anything" on the whole answer too, so a
   * path that selects nothing does not make one of them say empty while
   * the other draws a full answer.
   */
  it('draws the trees where the path selected nothing but the answer holds something', async () => {
    const preview = mount(Preview, {
      props: { dataSource: { type: 'rest', config: { selectedJSONValue: 'nope' } } },
      global: {
        provide: {
          [datasourceRepository]: {
            getDatasourceIdentifiers: () => ({ Store: Symbol.for('store'), Preview: null, Settings: null }),
            resolveIdentifier: () => () => ({
              getData: vi.fn(async () => null),
              getOriginalData: vi.fn(async () => answer),
              destroy: vi.fn(),
            }),
          },
        },
      },
    })
    await flushPromises()

    expect(preview.find('[role="status"]').exists()).toBe(false)
    expect(preview.find('[role="alert"]').exists()).toBe(false)
    expect(preview.findAll('.tree').length).toBeGreaterThan(0)
  })
})


/*
 * What the two panes are (#1454). Side by side and unnamed, the whole
 * answer and the part handed on read as two copies of one thing, and
 * nothing said that the circles in front of the rows choose between them.
 */
describe('what the panes say they are', () => {
  function previewSelecting(path: string, narrowed: unknown = answer.entries) {
    return mount(Preview, {
      props: { dataSource: { type: 'rest', config: { selectedJSONValue: path } } },
      global: {
        provide: {
          [datasourceRepository]: {
            getDatasourceIdentifiers: () => ({ Store: Symbol.for('store'), Preview: null, Settings: null }),
            resolveIdentifier: () => () => ({
              getData: vi.fn(async () => narrowed),
              getOriginalData: vi.fn(async () => answer),
              destroy: vi.fn(),
            }),
          },
        },
      },
    })
  }

  it('heads each pane, and says what a click on the left does', async () => {
    const preview = previewOf()
    await flushPromises()

    const headings = preview.findAll('h3').map((each) => each.text())
    expect(headings).toEqual(['Preview.whole', 'Preview.passedOn'])
    expect(preview.text()).toContain('Preview.chooseHint')
    for (const pane of preview.findAll('section')) {
      expect(pane.find(`#${pane.attributes('aria-labelledby')}`).exists()).toBe(true)
    }
  })

  it('names the path the widgets are handed', async () => {
    const preview = previewSelecting('root.entries')
    await flushPromises()

    expect(preview.find('.preview__path code').text()).toBe('root.entries')
  })

  it('says the whole answer is handed on where nothing is chosen', async () => {
    const preview = previewOf()
    await flushPromises()

    expect(preview.find('.preview__path code').exists()).toBe(false)
    expect(preview.find('.preview__path').text()).toContain('Preview.selectedWhole')
  })

  const trees = (preview: ReturnType<typeof mount>) => preview.findAllComponents({ name: 'VueJsonPretty' })

  it.each([
    ['null', null],
    ['an empty list', []],
    ['an empty object', {}],
  ])('says a chosen path holds nothing where it holds %s, instead of a blank pane', async (_, narrowed) => {
    const preview = previewSelecting('root.nope', narrowed)
    await flushPromises()

    expect(trees(preview)).toHaveLength(1)
    expect(preview.text()).toContain('Preview.selectedNothing')
  })

  it('does not say so where no path is chosen', async () => {
    const preview = previewSelecting('', null)
    await flushPromises()

    expect(preview.text()).not.toContain('Preview.selectedNothing')
  })

  /*
   * The click in the left pane, while the preview stands: the path above
   * the right pane follows it, and the source reads again for the part it
   * now hands on.
   */
  it('follows a selection made in the left pane', async () => {
    const preview = mount(Preview, {
      props: { dataSource: reactive({ type: 'rest', config: { selectedJSONValue: '' } }) },
      global: { provide: { [datasourceRepository]: repository } },
    })
    await flushPromises()
    const reads = store.getData.mock.calls.length

    trees(preview)[0].vm.$emit('update:selectedValue', 'root.entries')
    await flushPromises()

    expect(preview.find('.preview__path code').text()).toBe('root.entries')
    expect(store.getData.mock.calls.length).toBeGreaterThan(reads)
  })
})

/*
 * Why a read failed, and what was asked (#1456). "Nothing came back" alone
 * left a person guessing between a wrong path, a misspelt parameter and
 * an endpoint that is down.
 */
describe('what the preview says about the request', () => {
  function previewReporting(original: unknown, report: unknown) {
    return mount(Preview, {
      props: { dataSource: { type: 'rest', config: { selectedJSONValue: '' } } },
      global: {
        provide: {
          [datasourceRepository]: {
            getDatasourceIdentifiers: () => ({ Store: Symbol.for('store'), Preview: null, Settings: null }),
            resolveIdentifier: () => () => ({
              getData: vi.fn(async () => original),
              getOriginalData: vi.fn(async () => original),
              describeLastRead: () => report,
              destroy: vi.fn(),
            }),
          },
        },
      },
    })
  }

  it('names the address, the status and the first lines of a refusal', async () => {
    const preview = previewReporting(undefined, {
      url: 'https://api.open-meteo.com/v1/forecast?hourly=tempXX',
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      excerpt: '{"error":true,"reason":"invalid String value tempXX"}',
    })
    await flushPromises()

    expect(preview.find('[role="alert"]').text()).toBe('Preview.failed')
    expect(preview.find('.preview__report').text()).toContain(
      'https://api.open-meteo.com/v1/forecast?hourly=tempXX',
    )
    expect(preview.find('.preview__report').text()).toContain('400 Bad Request')
    expect(preview.find('.preview__excerpt').text()).toContain('invalid String value tempXX')
  })

  it('says an answer was not JSON', async () => {
    const preview = previewReporting(undefined, {
      url: 'https://example.org/page',
      ok: false,
      status: 200,
      statusText: 'OK',
      notJson: true,
      excerpt: '<html>',
    })
    await flushPromises()

    expect(preview.find('.preview__report').text()).toContain('Preview.notJson')
  })

  it('says why no answer came at all', async () => {
    const preview = previewReporting(undefined, {
      url: 'https://unreachable.invalid/data',
      ok: false,
      error: 'Failed to fetch',
    })
    await flushPromises()

    expect(preview.find('.preview__report').text()).toContain('Failed to fetch')
    expect(preview.find('.preview__excerpt').exists()).toBe(false)
  })

  it('names the address above the trees where the read worked', async () => {
    const preview = previewReporting(answer, { url: 'https://example.org/entries', ok: true, status: 200 })
    await flushPromises()

    expect(preview.find('.preview__requested').text()).toBe('https://example.org/entries')
  })

  it('shows no report for a store that keeps none', async () => {
    whole = null
    const preview = previewOf()
    await flushPromises()

    expect(preview.find('[role="alert"]').text()).toBe('Preview.failed')
    expect(preview.find('.preview__report').exists()).toBe(false)
  })
})

/* An endpoint that answers 5000 entries at once (#1517). */
describe('a large answer', () => {
  it('draws an excerpt in both panes, saying how much is left out', async () => {
    whole = { entries: Array.from({ length: 5000 }, (_, i) => ({ '@iot.id': i, name: `Datastream ${i}` })) }
    const preview = previewOf()
    await flushPromises()

    const [left, right] = preview.findAllComponents({ name: 'VueJsonPretty' }).map((each) => each.props('data') as any)
    expect(left.entries).toHaveLength(11)
    expect(left.entries[10]).toBe('… and 4990 more')
    expect(right).toHaveLength(11)
    expect(right[10]).toBe('… and 4990 more')
  })
})
