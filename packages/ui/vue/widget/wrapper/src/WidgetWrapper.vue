<!--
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
-->

<script setup lang="ts">
// TODO: fix when testing widget repository
// import type { IWidget } from "@/types/Widgets";
// import { WidgetRepository } from "@/plugins/data/WidgetRepository";
// import SERVICE_IDENTIFIER from "@/config/identifiers/services";
import { inject, computed, ref, onUnmounted, provide, watch } from 'vue'
import {
  WidgetRepository,
  identifier as WidgetIdentifier,
  WIDGET_EDIT_MODE,
  FRAMELESS_ATTRIBUTE,
} from 'org.eclipse.daanse.board.app.lib.api.widget'

import { useMdxQueries, useEObject, VariableWrapper, useTranslation, provideDataSelection, provideReceivedAnswer, selectionSnapshot } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import type { EObject } from '@emfts/core'
import {
  DButton,
  DIcon,
  DModal,
  DQueryDetails,
} from 'org.eclipse.daanse.board.app.ui.vue.controls'


const { widget, extraActions, editEnabled } = defineProps<{
  widget: any
  editEnabled: boolean
  /**
   * Actions from whoever places the widget.
   *
   * Stacking order and copying belong to the layout - it is the only thing
   * that knows there are other widgets. The wrapper knows how to show an
   * action, not which ones exist, so the two are kept apart.
   */
  extraActions?: Array<{ id: string; icon: string; label: string; danger?: boolean; run: () => void }>
}>();

/**
 * Which datasource this widget reads from.
 *
 * The model holds it as a reference on the widget. It used to be an id in
 * the widget's own configuration, and that is still where a board written
 * before the reference existed carries it - so the reference is asked
 * first and the configuration answers for the old ones.
 *
 * The id cannot be kept in the configuration any more: a widget's settings
 * are modelled now, so the configuration is itself an EObject and is
 * written out by its features alone. Anything put beside them is dropped
 * on save, which is exactly how the assignment used to get lost.
 *
 * Watched rather than read off the prop. Changing a feature leaves the
 * widget the same instance, so the prop does not change and this component
 * is never asked to render again - which is why the settings preview went
 * on showing what the widget looked like when the dialog opened, while the
 * one on the board, re-rendered by its own list, followed along.
 */
const watchedWidget = useEObject(() => widget as EObject | undefined)

const datasourceId = computed(
  () =>
    (watchedWidget.value as any)?.datasource?.uid ??
    (watchedWidget.value as any)?.config?.datasourceId,
)

/*
 * Which part of the answer the widget takes (#1216), for the composable
 * that hands it its data. Read through the watched widget: the selection
 * is contained in it, so a change inside the selection is a change of the
 * widget, and a fresh snapshot is taken on each.
 */
provideDataSelection(computed(() => selectionSnapshot((watchedWidget.value as any)?.selection)))

/*
 * The settings object, read through the watched widget rather than off the
 * prop. Opening the settings adopts a stored board into modelled instances
 * and writes them back, so widget.config is replaced - and a plain property
 * read in the template is not something Vue re-runs. The preview went on
 * handing its widget the instance it had mounted with, while the one on the
 * board, re-rendered by its own list, got the new one (#1093).
 */
const config = computed({
  get: () => (watchedWidget.value as any)?.config,
  set: (next) => {
    const held = watchedWidget.value as any
    if (held) held.config = next
  },
})

const emit = defineEmits(['openSettings', 'removeWidget'])
const { t } = useTranslation('wrapper')

const registeredWidgets = inject<WidgetRepository>(WidgetIdentifier)!

/*
 * The repository is deliberately framework-free, so its record is not
 * reactive. This counter bridges the gap: every registration change bumps
 * it, and the computeds below list it as a dependency. Without this, a
 * widget whose bundle stops would keep rendering stale code instead of
 * showing the placeholder - and never come back on restart.
 */
const registryVersion = ref(0)
const unsubscribe = registeredWidgets.onChange?.(() => { registryVersion.value++ })
onUnmounted(() => unsubscribe?.())

const isWidgetRegistered = computed(() => {
  void registryVersion.value
  return registeredWidgets.getWidget(widget.type)
})

const availableWidgets = computed(() => {
  void registryVersion.value
  return registeredWidgets.getAllWidgets()
})

/*
 * A frameless widget (#1242) gets no chrome at all, and while the board is
 * not edited it lets every pointer through to what lies under it.
 */
const frameless = computed(() => Boolean((isWidgetRegistered.value as { frameless?: boolean } | undefined)?.frameless))
const passThrough = computed(() => frameless.value && !editEnabled)

/* The widget inside may look different while it is placed */
provide(WIDGET_EDIT_MODE, computed(() => Boolean(editEnabled)))

const showDeleteConfirm = ref(false)
const widgetToDelete = ref<string | null>(null)

const deleteWidget = (id: string): void => {
  widgetToDelete.value = id
  showDeleteConfirm.value = true
}

const confirmDelete = (): void => {
  if (widgetToDelete.value) {
    emit('removeWidget', widgetToDelete.value)
  }
  showDeleteConfirm.value = false
  widgetToDelete.value = null
}

/*
 * Escape and a click on the scrim close the dialog as well as the button
 * does, so the widget waiting to be deleted is dropped here rather than in
 * the button's handler - otherwise a dismissed dialog leaves it pending and
 * the next confirmation deletes something nobody asked about.
 */
const cancelDelete = (): void => {
  showDeleteConfirm.value = false
  widgetToDelete.value = null
}

const openSettings = (id: string): void => {
  emit('openSettings', id)
}

/*
 * What can be done with a widget while the board is being edited.
 *
 * A list rather than a pair of buttons: it states in one place what the
 * board offers on a widget, and anything added here appears in the overlay
 * without further layout work.
 */
const actions = computed(() => [
  {
    id: 'settings',
    icon: 'settings',
    label: t('Actions.settings'),
    run: () => openSettings(widget.uid),
  },
  ...(extraActions ?? []),
  {
    id: 'delete',
    icon: 'delete',
    label: t('common:Action.delete'),
    danger: true,
    run: () => deleteWidget(widget.uid),
  },
])

/*
 * Widget chrome as specified in docs/mdx-workbench-layout-mockups.html:
 * pane surface, a real 1px edge in the divider colour, 8px radius and the
 * --shadow-e2 elevation (0 2px 8px, 14% ink) instead of the old 5/5/12 drop
 * shadow. These are the defaults for newly placed widgets - widgets already
 * on a board keep the wrapperConfig stored with them.
 *
 * The colours are empty: no colour of its own follows the theme (see
 * getBackground and the others). A light hex here was what a widget got
 * whenever a setting was missing - on a board loaded from storage, which
 * drops the empty ones - and it lit up white on a dark board.
 */
const defaultConfig = {
  title: "",
  backgroundColor: "",
  backgroundColorTransparence: 255,
  titleColor: "",
  padding: 0,
  titleFontSize: 12,
  borderSize: 1,
  borderColor: "",
  borderRadius: 8,
  blur: 0,
  fullscreen: false,
  showQueryDetails: false,
  shadowColor: "#191e2d",
  shadowBlur: 8,
  shadowX: 0,
  shadowY: 2,
  shadowTransparence: 36,
  transparency: 255
}

/*
 * The frame's settings, watched the way the widget's own are (#1203).
 *
 * Widget.wrapperConfig is an attribute, so the adapter on the widget
 * hears the frame being replaced - which opening the settings does, when
 * the form adopts a stored frame into a modelled instance - but nothing
 * written inside it. And read straight off the prop, as it was, not even
 * the replacement reached a computed: the preview and the board went on
 * drawing the frame they had mounted with, whose wrappers the form no
 * longer wrote to, until a change of mode mounted them again (#1233).
 *
 * So the frame is read through the watched widget (#1093) and watched
 * itself: a replaced wrapper is an eSet on the modelled frame, and a value
 * written into a wrapper reaches the computeds through wrapperReactivity.
 */
const frame = useEObject(() => (watchedWidget.value as any)?.wrapperConfig as EObject | undefined)
/*
 * A getter, not a computed: a change inside the frame re-triggers the same
 * instance, and a computed handing back an identical value would tell
 * nothing downstream to look again.
 */
const wrapperConfig = (): Record<string, any> => (frame.value as Record<string, any> | undefined) ?? {}

/*
 * Every frame this wrapper is handed gets a wrapper per setting - the one
 * it mounted with and any that replaces it later.
 */
function fillDefaults(settings: Record<string, any> | undefined) {
  if (!settings) return
  Object.keys(defaultConfig).forEach((key) => {
    // A missing or primitive value is wrapped; a plain JSON object with a
    // value - a board stored before the wrappers were modelled - is
    // re-hydrated, and anything else falls back to the default.
    const val = settings[key];

    if (val === undefined || val === null) {
      settings[key] = new VariableWrapper(defaultConfig[key as keyof typeof defaultConfig]);
    } else if (typeof val !== 'object') {
      settings[key] = new VariableWrapper(val);
    } else if (!(val instanceof VariableWrapper)) {
      if ('value' in val) {
        const v = new VariableWrapper(val.value);
        if ('variable' in val) v.variable = val.variable;
        settings[key] = v;
      } else {
        settings[key] = new VariableWrapper(defaultConfig[key as keyof typeof defaultConfig]);
      }
    }
  });
}

fillDefaults(widget.wrapperConfig)
watch(frame, (settings) => fillDefaults(settings as Record<string, any> | undefined))

/*
 * Under a widget fed by MDX, where its numbers come from: the statement,
 * the server, and the members the server filled in for every hierarchy the
 * statement left out. Shown where the frame's settings ask for it.
 *
 * A setting of the frame, not of the widget: every kind that reads a
 * source gets it alike, and none of them has to know. Nothing is listened
 * to while it is off.
 */
const showQueryDetails = computed(() => {
  const value = wrapperConfig().showQueryDetails?.value
  return value === true || String(value).toLowerCase() === 'true'
})
const received = provideReceivedAnswer()
const { queries: queryDetails } = useMdxQueries(
  computed(() => (showQueryDetails.value && !frameless.value ? datasourceId.value : undefined)),
  received,
)
const queryDetailsOpen = ref(false)

const getShadow = computed(() => {
  let post = ''
  const shadowTransparence = wrapperConfig().shadowTransparence?.value;
  if (isByte(shadowTransparence)) {
    post = shadowTransparence.toString(16)
  }
  let color = (wrapperConfig().shadowColor?.value || '#FFFFFF').replace('#', '')
  if (color.length == 3) {
    color = color[0] + color[0] + color[1] + color[1] + color[2] + color[2]
  }

  const ret = `${wrapperConfig().shadowX?.value}px ${wrapperConfig().shadowY?.value}px ${wrapperConfig().shadowBlur?.value}px #${color}${post}`
  return ret
})

const getBackground = computed(() => {
  /*
   * The settings are modelled as strings, so a value from the form is
   * "128", not 128. Read as numbers: a string handed on as it is gave
   * "128" where the hex digits "80" belonged, and an invalid colour.
   */
  let bgAlpha = byteOf(wrapperConfig().backgroundColorTransparence?.value) ?? 255
  // Also factor in overall widget transparency
  const transparencyVal = byteOf(wrapperConfig().transparency?.value)
  if (transparencyVal !== undefined) {
    bgAlpha = Math.round(bgAlpha * (transparencyVal / 255))
  }

  /*
   * No colour of its own means "follow the theme" - white was a sensible
   * default while the app only had a light surface, but it burns a hole in
   * a dark board. Widgets that carry a stored colour keep it.
   *
   * The theme colour takes the same transparency as a stored one. It used
   * to stay opaque, and since new frames store no colour, most widgets
   * ignored their transparency - and their blur too, which only shows
   * through a background that lets something through (#1260).
   */
  const stored = wrapperConfig().backgroundColor?.value
  if (!stored) return withAlpha('var(--color-pane)', bgAlpha)

  let color = String(stored).trim().replace('#', '')
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) {
    // Not a plain hex colour (a name, rgb(), one with its own alpha)
    return withAlpha(String(stored).trim(), bgAlpha)
  }
  if (color.length == 3) {
    color = color[0] + color[0] + color[1] + color[1] + color[2] + color[2]
  }

  const post = bgAlpha < 255 ? bgAlpha.toString(16).padStart(2, '0') : ''
  const ret = `#${color}${post}`
  return ret
})

/** A colour with an alpha of 0 to 255, for colours that carry no hex digits to append it to */
function withAlpha(color: string, alpha: number): string {
  if (alpha >= 255) return color
  const percent = Math.round((alpha / 255) * 1000) / 10
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`
}

const borderColor = computed(() => {
  return wrapperConfig().borderColor?.value || 'var(--color-divider)'
})

const borderSize = computed(() => {
  return wrapperConfig().borderSize?.value || 0
})

const borderRadius = computed(() => {
  return wrapperConfig().borderRadius?.value || 0
})

const transparency = computed(() => {
  const t = wrapperConfig().transparency?.value;
  return isByte(t)
    ? t / 255
    : 1
})

const titleFontSize = computed(() => {
  return wrapperConfig().titleFontSize?.value || 16
})

const titleColor = computed(() => {
  return wrapperConfig().titleColor?.value || 'var(--color-divider)'
})

// Unused? But kept for consistency
const getShadowColor = computed(() => {
  let color = (wrapperConfig().shadowColor?.value || '#FFFFFF').replace('#', '')
  if (color.length == 3) {
    color = color[0] + color[0] + color[1] + color[1] + color[2] + color[2]
  }
  const t = wrapperConfig().shadowTransparence?.value;
  return (
    color +
    (isByte(t)
      ? t.toString(16)
      : '')
  )
})
function isByte(value: any): value is number {
  const parsedValue = parseInt(value);
  if (isNaN(parsedValue)) {
    return false;
  }
  return parsedValue >= 0 && parsedValue <= 255;
}
/** The value as a number from 0 to 255, or undefined when it is none */
function byteOf(value: any): number | undefined {
  return isByte(value) ? parseInt(String(value)) : undefined
}
const getBlur = computed(() => {
  const b = wrapperConfig().blur?.value;
  return (isByte(b)) ?
    b : ''
})
const getpadding = computed(() => {
  const int = parseInt(wrapperConfig().padding?.value);
  return isNaN(int) ? 0 : int;
})

</script>

<template>
  <div
    class="flex relative flex-col w-full h-full wrapper-container"
    :class="{ 'wrapper-container--frameless': frameless, 'wrapper-container--pass-through': passThrough }"
    v-bind="frameless ? { [FRAMELESS_ATTRIBUTE]: '' } : {}"
    :style="{ '--blur-amount': getBlur + 'px', '--title-color': titleColor, '--frame-background': getBackground }">
    <div
      v-if="wrapperConfig().title?.value && !frameless"
      class="font-semibold capitalize"
      :style="{
        fontSize: titleFontSize + 'px',
        color: titleColor,
        padding: getpadding + 'px',
        paddingBottom: 0,
        opacity: transparency,
      }"
    >
      {{ wrapperConfig().title.value }}
    </div>
    <template v-if="isWidgetRegistered">
      <div
        class="w-full h-full box-border cursor-pointer overflow-hidden sub"
        :style="{ position: 'relative', opacity: transparency }"
      >
        <div class="scroll">
          <component :is="availableWidgets[widget.type].component" :config="config"
            v-model:configv="config" :datasourceId="datasourceId" :id="widget.uid || widget.id"
            class="widget_component" />
        </div>
      </div>
      <DQueryDetails
        v-if="queryDetails.length"
        v-model:open="queryDetailsOpen"
        class="query-details"
        :class="{ 'query-details--open': queryDetailsOpen }"
        :details="queryDetails"
        :style="{ opacity: transparency }"
        @click.stop
      />
      <!--
        While editing, hovering a widget dims it and offers what can be done
        with it. Dimmed rather than covered: you have to see which widget you
        are about to change, and a widget that disappears under its own menu
        is the wrong one half the time.
      -->
      <div class="actions" v-if="editEnabled" aria-hidden="false">
        <div class="actions__row">
          <button
            v-for="action in actions"
            :key="action.id"
            type="button"
            :class="['action', { 'action--danger': action.danger }]"
            :title="action.label"
            @click.stop="action.run()"
          >
            <DIcon :name="action.icon" size="lg" />
            <span class="action__label">{{ action.label }}</span>
          </button>
        </div>
      </div>
    </template>
    <div v-else>
      <p>{{ t('NotRegistered', { type: widget.type }) }}</p>
    </div>

    <DModal v-model="showDeleteConfirm" size="sm" @cancel="cancelDelete">
      <template #header>
        <DIcon name="warning" size="lg" tone="color-err" />
        <h2 class="confirm__title">{{ t('Delete.title') }}</h2>
      </template>

      <p class="confirm__text">
        {{ t('Delete.text') }}
      </p>

      <template #actions>
        <DButton intent="quiet" @click="cancelDelete">{{ t('common:Action.cancel') }}</DButton>
        <DButton intent="danger" @click="confirmDelete">{{ t('common:Action.delete') }}</DButton>
      </template>
    </DModal>
  </div>
</template>
<style scoped>
.absolute {
  position: absolute;
}

.wrapper-container {

  /* Set on the element itself, beside the blur it lets show through */
  background-color: var(--frame-background);
  border-color: v-bind(borderColor);
  border-width: v-bind(borderSize + "px");
  border-style: solid;


  width: 100%;
  height: 100%;
  box-Shadow: v-bind(getShadow);
  border-radius: v-bind(borderRadius + "px");
  backdrop-filter: blur(var(--blur-amount));
}

/* No picture on the board: nothing of the frame is drawn */
.wrapper-container--frameless {
  background-color: transparent;
  border-color: transparent;
  box-shadow: none;
  backdrop-filter: none;
}

.wrapper-container--pass-through,
.wrapper-container--pass-through * {
  pointer-events: none;
}

.sub {
  border-radius: v-bind(borderRadius + "px");
  padding: v-bind(getpadding + "px");
}

/*
 * The widget scrolls inside its frame rather than pushing it open.
 *
 * Nothing here paints the bar: the app styles every scrollbar from the
 * theme tokens in main.css, which is what the third-party container this
 * replaced was being asked - and refusing - to do.
 */
.scroll {
  width: 100%;
  height: 100%;
  overflow: auto;
}

/*
 * The widget gives up the room its query details take, rather than
 * pushing them out of the frame; opened, they take at most half of it
 * and scroll.
 */
.sub {
  flex: 1 1 auto;
  min-height: 0;
}

.query-details {
  flex: 0 0 auto;
  padding: 4px 10px 6px;
  border-top: 1px solid var(--color-divider);
}

.query-details--open {
  max-height: 50%;
  overflow: auto;
}

.confirm__title {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-base);
  font-weight: 600;
  color: var(--color-fg);
}

.confirm__text {
  margin: 0;
  color: var(--color-dim);
  line-height: 1.5;
}

/*
 * The overlay covers the widget but does not take the pointer: only the
 * buttons do. Everything between them stays draggable, so a widget can
 * still be moved and resized while its actions are showing.
 */
.actions {
  position: absolute;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: inherit;
  background: color-mix(in srgb, var(--color-bg, #121820) 70%, transparent);
  opacity: 0;
  transition: opacity 120ms ease;
  pointer-events: none;
}

.wrapper-container:hover .actions,
.actions:focus-within {
  opacity: 1;
}

/* A little above the middle: an optical centre sits higher than a measured one */
.actions__row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 2px;
  max-width: 100%;
  padding: 0 4px;
  margin-bottom: 6%;
}

.action {
  pointer-events: auto;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid transparent;
  border-radius: var(--radius-md, 4px);
  background: transparent;
  color: var(--color-dim, #8b98a8);
  font: inherit;
  cursor: pointer;
  transition: color 100ms ease, background-color 100ms ease, border-color 100ms ease;
}

.action:hover,
.action:focus-visible {
  color: var(--color-fg, #e6edf5);
  background: color-mix(in srgb, var(--color-pane, #1a222c) 88%, transparent);
  border-color: var(--color-divider, #2b3644);
}

.action:focus-visible {
  outline: 2px solid var(--color-accent, #4fa3d1);
  outline-offset: 1px;
}

.action--danger:hover,
.action--danger:focus-visible {
  color: var(--color-err, #d1584f);
  border-color: color-mix(in srgb, var(--color-err, #d1584f) 40%, transparent);
}

/*
 * The word for the icon, under the one being pointed at.
 *
 * Out of the flow rather than beneath every icon: seven labels side by side
 * need more width than a widget has, and wrapped onto two rows they filled
 * two thirds of a small one. An icon needs its word at the moment you are
 * about to press it, not before.
 */
.action__label {
  position: absolute;
  top: calc(100% + 2px);
  left: 50%;
  transform: translateX(-50%);
  padding: 2px 6px;
  border-radius: var(--radius-sm, 3px);
  background: var(--color-raised, #232d3a);
  color: var(--color-fg, #e6edf5);
  font-size: 11px;
  line-height: 1.4;
  letter-spacing: 0.01em;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 90ms ease;
}

.action:hover .action__label,
.action:focus-visible .action__label {
  opacity: 1;
}
</style>
