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
/*
 * A value typed in, or a board variable to take it from - the look every
 * place shares that lets a value be bound (#1508).
 *
 * The control for an own value comes from the caller through the slot;
 * this adds the switch beside it and, when it is thrown, the list of the
 * board's variables as "name (current value)". What a binding is stored
 * as is the caller's: VariableInput keeps it in a VariableWrapper, a REST
 * parameter row in its `$name` text. Here a binding is only a name.
 *
 * Where the caller can make a variable from the value typed in, the list
 * opens with that as its first entry; choosing it asks the caller to, and
 * the caller binds the new variable.
 */
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  identifier,
  VARIABLE_CHANGED_EVENT,
  type VariableRepository,
} from 'org.eclipse.daanse.board.app.lib.api.variable'
import { identifier as WORKSPACE, type Workspace } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { useEList, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import type { TinyEmitter } from 'tiny-emitter'
import { DIcon, DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'

/*
 * Resolved in setup, the only place inject() works. Optional: without a
 * repository there is nothing to list, and the switch still works.
 */
const variableRepository = inject<VariableRepository | null>(identifier, null)
const workspace = inject<Workspace | null>(WORKSPACE, null)
/* lib.core's TINY_EMITTER, by its id: the constant would bring lib.core in. */
const eventBus = inject<TinyEmitter | null>(Symbol.for('TINY_EMITTER'), null)

/** Whether the list is shown instead of the own value. */
const using = defineModel<boolean>('using', { required: true })
/** The variable bound, as its name; empty where none is. */
const bound = defineModel<string>('bound', { default: '' })

const props = withDefaults(
  defineProps<{
    label?: string
    /** Offers "new variable from this value" at the top of the list. */
    canCreate?: boolean
    /** The list's size, to match the control in the slot. */
    size?: 'sm' | 'md' | 'lg'
  }>(),
  { canCreate: false, size: 'md' },
)

const emit = defineEmits<{ create: [] }>()

const { t } = useTranslation('variableComponents')

type VariableOption = {
  /** What the variable is called - what a binding is. */
  name: string
  /** The name with what it currently says, which is what the list shows. */
  text: string
}

/* Not a name a variable can have - `$name` takes word characters only. */
const CREATE = ' create'

const listed = ref<VariableOption[]>([])

/*
 * The value in the label rather than in a slot: the list used to render
 * "name (value)" through two of the framework's own slots, one for the
 * closed control and one for each row, saying the same thing twice.
 */
function describe(name: string): VariableOption {
  let value: unknown
  try {
    value = variableRepository?.getVariable(name)?.value
  } catch {
    /* A page-only variable read from outside its page refuses. */
  }
  const shown = value !== null && typeof value === 'object' ? JSON.stringify(value) : value
  return { name, text: shown === undefined || shown === null ? name : `${name} (${shown})` }
}

/*
 * The list is read again whenever what it shows may have changed:
 *
 * - which variables there are, and what they are called, is the
 *   workspace's model - followed through EMF, which hears a variable
 *   added, removed or renamed (containment);
 * - what one holds is its running object's, and changes without the
 *   model changing; the bus is where a variable says so - VariableUpdated
 *   for its settings, VARIABLE_CHANGED_EVENT for a value written to it;
 * - and when it is switched to, the binding changes, or it takes the
 *   focus, for a board that has neither.
 *
 * Choosing "new variable from this value" only asks the caller (`create`);
 * a caller that offers it is one that can make the variable and bind it.
 */
function refresh() {
  listed.value = (variableRepository?.getAllVariables() ?? []).map(([name]) => describe(name))
}

const VALUE_EVENTS = ['VariableUpdated', VARIABLE_CHANGED_EVENT]
const modelled = useEList(workspace ?? undefined, (w: Workspace) => w.variables)

onMounted(() => {
  refresh()
  VALUE_EVENTS.forEach((event) => eventBus?.on(event, refresh))
})
onBeforeUnmount(() => VALUE_EVENTS.forEach((event) => eventBus?.off(event, refresh)))
watch(modelled, refresh)
watch([using, bound], () => {
  if (using.value) refresh()
})

const options = computed<VariableOption[]>(() => {
  const all = [...listed.value]
  /* A binding to a variable the board does not have is said, not hidden. */
  if (bound.value && !all.some((each) => each.name === bound.value)) {
    all.unshift({ name: bound.value, text: t('Input.missing', { name: bound.value }) })
  }
  if (props.canCreate) all.unshift({ name: CREATE, text: t('Input.fromValue') })
  return all
})

/* Undefined where nothing is chosen, so the list shows "choose variable". */
const chosen = computed<string | undefined>({
  get: () => bound.value || undefined,
  set(name: string | undefined) {
    if (name === CREATE) {
      emit('create')
      return
    }
    if (name) bound.value = name
  },
})
</script>

<template>
  <div class="variable-binding">
    <div class="input-block" @focusin="using && refresh()">
      <slot v-if="!using" />

      <DSelect
        v-else
        v-model="chosen"
        :label="props.label"
        :size="props.size"
        :options="options"
        label-key="text"
        value-key="name"
        :placeholder="t('Input.choose')"
      />
    </div>

    <!-- The switch, and whether it is thrown: bound is the accent, typed
        in is the quiet colour every other secondary mark uses. -->
    <button
      type="button"
      class="toggle"
      :aria-pressed="using"
      :title="using ? t('Input.ownValue') : t('Input.bind')"
      @click="using = !using"
    >
      <DIcon name="code" size="sm" :tone="using ? 'color-accent' : 'color-dim'" />
    </button>
  </div>
</template>

<style scoped>
.variable-binding {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
}

.input-block {
  flex-grow: 1;
  min-width: 0;
}

.toggle {
  display: flex;
  align-items: center;
  margin-bottom: 6px;
  padding: 3px;
  border: 0;
  border-radius: var(--radius-xs);
  background: none;
  cursor: pointer;
}

.toggle:hover {
  background-color: color-mix(in srgb, var(--color-pane) 70%, transparent);
}

.toggle:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -1px;
}
</style>
