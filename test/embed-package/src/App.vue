<!--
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
-->
<script setup lang="ts">
import { ref } from 'vue'
import { DaanseWidget, type WidgetKind } from 'org.eclipse.daanse.board.app.ui.vue.embed'
import { toChartData, toPivotTable } from 'org.eclipse.daanse.board.app.lib.xmla.answer'
import { ANSWER } from './answer'

const chart = toChartData(ANSWER)
const pivot = toPivotTable(ANSWER)
const kind = ref<WidgetKind>('chart')
const expanded = ref<unknown[]>([])
</script>

<template>
  <section style="height: 320px" data-testid="chart">
    <DaanseWidget :kind="kind" :data="chart" :settings="{ chartType: 'bar', stacked: false }" locale="de" />
  </section>
  <section style="height: 320px" data-testid="pivot">
    <DaanseWidget kind="pivot" :data="pivot" cube="Sales" @expand="member => expanded.push(member)" />
  </section>
</template>
