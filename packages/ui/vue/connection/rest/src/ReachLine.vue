<!--
Copyright (c) 2026 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->
<script setup lang="ts">
/**
 * What a check found out, as a word rather than a colour alone, and - where
 * the word alone would be misread - a sentence on what it means.
 *
 * A server that answers its base URL with 404 is not broken, and saying so
 * in the colour of an error is how a working connection came to be reported
 * as unreachable (#1447). Such an answer is shown in a neutral tone, with
 * the reason it is nothing to worry about.
 */
import { computed } from 'vue'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import type { Reach } from './reachability'

const props = defineProps<{
  /** The finding; 'checking' while one is under way, nothing before the first. */
  reach?: Reach | 'checking'
  /**
   * What was asked: the base address of a connection, where a status other
   * than 2xx is normal, or a path below it, where it is what the path
   * answers.
   */
  subject?: 'address' | 'path'
}>()

const { t } = useTranslation('connectionRest')

/* Picked by subject, so named here for the checker.
  i18n-keys: connectionRest:Reach.* */
const path = computed(() => props.subject === 'path')

const shown = computed(() => {
  const reach = props.reach
  if (!reach) return { kind: 'unchecked', tone: 'color-dim', text: t('Reach.unchecked') }
  if (reach === 'checking') return { kind: 'checking', tone: 'color-dim', text: t('Reach.checking') }
  switch (reach.kind) {
    case 'ok':
      return {
        kind: reach.kind,
        tone: 'color-ok',
        text: t(path.value ? 'Reach.pathOk' : 'Reach.ok', { status: reach.status }),
      }
    case 'answers':
      return {
        kind: reach.kind,
        tone: 'color-info',
        /* On the base, the server being there leads and the status explains:
          a 404 in front read as a failure (#1447). On a path, the status is
          what the path answered, and leads. */
        text: path.value
          ? t('Reach.pathAnswers', { status: reach.status })
          : t('Reach.answers'),
        why: path.value
          ? t('Reach.pathAnswersWhy')
          : t('Reach.answersWhy', { status: reach.status }),
      }
    case 'cors':
      return { kind: reach.kind, tone: 'color-warn', text: t('Reach.cors'), why: t('Reach.corsWhy') }
    case 'timeout':
      return {
        kind: reach.kind,
        tone: 'color-err',
        text: t('Reach.timeout', { seconds: reach.seconds }),
        why: t('Reach.unreachableWhy'),
      }
    default:
      return { kind: reach.kind, tone: 'color-err', text: t('Reach.unreachable'), why: t('Reach.unreachableWhy') }
  }
})
</script>

<template>
  <div class="reach" :data-reach="shown.kind" role="status">
    <p class="reach__line">
      <span class="reach__dot" :style="{ backgroundColor: `var(--${shown.tone})` }" />
      {{ shown.text }}
    </p>
    <p v-if="shown.why" class="reach__why">{{ shown.why }}</p>
  </div>
</template>

<style scoped>
.reach {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-dim);
}

.reach__line {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  color: var(--color-fg);
}

.reach__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}

.reach__why {
  margin: 0 0 0 14px;
  font-size: var(--text-xs);
  line-height: 1.4;
}
</style>
