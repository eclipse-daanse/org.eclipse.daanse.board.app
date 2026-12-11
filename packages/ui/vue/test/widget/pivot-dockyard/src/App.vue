<!--
Copyright (c) 2026 Contributors to the  Eclipse Foundation.
This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/
SPDX-License-Identifier: EPL-2.0

Contributors: Smart City Jena

-->
<template>
  <div style="width: 100vw; height: 100vh; display: flex;">
    <div data-testid="widget-panel" style="flex: 1; position: relative; min-width: 0;">
      <!--
        The widget as a page outside the board embeds it: the data in, its
        requests out. The synthetic source answers them, as a page's own
        XMLA client would, and the new answer goes back in.
      -->
      <DaanseWidget
        v-if="mounted"
        kind="pivot"
        :cube="datasource().getCubeName()"
        :data="answer"
        :settings="config"
        @expand="(params: unknown) => ask('expand', params)"
        @collapse="(params: unknown) => ask('collapse', params)"
        @drilldown="(params: unknown) => ask('drilldown', params)"
        @drillup="(params: unknown) => ask('drillup', params)"
        @request="(event: RequestEvent) => ask(event.request, event.params)"
        @event="(_name: string, payload: unknown) => widgetEvents.push(payload)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { DaanseWidget, type RequestEvent } from 'org.eclipse.daanse.board.app.ui.vue.embed'
import type { Scenario } from './scenarios'
import type { SyntheticDatasource } from './syntheticDatasource'

const props = defineProps<{ scenario: Scenario; datasource: SyntheticDatasource }>()

// window.__pivot.start() mounts the widget so the first render can be timed
// from the outside.
const mounted = ref(false)
// Plain settings, as a page writes them; the widget makes them into its model
const config = { ...(props.scenario.config ?? {}) }
const answer = shallowRef<unknown>(null)
const datasource = () => props.datasource

/** The answer as it is now; counts as a delivery, which the timing waits for. */
async function refresh() {
  answer.value = await datasource().getData('PivotTable')
}

/** What the widget asked for: the source answers it, and the new answer is drawn. */
async function ask(event: string, params: unknown) {
  await datasource().callEvent(event, params)
  await refresh()
}

const frames = (n: number) =>
  new Promise<void>(resolve => {
    const step = () => (n-- <= 0 ? resolve() : requestAnimationFrame(step))
    requestAnimationFrame(step)
  })

// Resolves two frames after the datasource answered, i.e. once the new data
// has been rendered and painted
const afterNextDelivery = async (action: () => void) => {
  const before = datasource().deliveries
  const t0 = performance.now()
  action()
  while (datasource().deliveries === before) await frames(1)
  await frames(2)
  return performance.now() - t0
}

const widgetEvents: unknown[] = []

;(window as any).__pivot = {
  toggle: props.scenario.toggle,
  start: () => afterNextDelivery(() => { mounted.value = true; void refresh() }),
  clickAndWait: (el: HTMLElement) => afterNextDelivery(() => el.click()),
  frames,
  events: () => datasource().events,
  widgetEvents: () => widgetEvents,
  config: () => config,
}
</script>
