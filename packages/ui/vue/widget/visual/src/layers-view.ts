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

/**
 * Flows in layers, drawn by three.js: each layer a sankey of translucent
 * ribbons between thin nodes, the layers one behind the other.
 *
 * What is drawn is decided in kinds/sankey3d.ts, without a canvas; this
 * only builds the scene. A pointer over a ribbon or a node says what it is
 * and how much, and dims the other layers, so that one layer can be read
 * through the ones in front of it. Drag turns the layers, scroll zooms, a
 * double click brings them back.
 */
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  AmbientLight,
  DirectionalLight,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Layers } from './kinds/sankey3d'

type Handler = (params: { name?: string; value?: unknown }) => void

export interface LayersView {
  show(layers: Layers): void
  resize(): void
  /** The camera back where it started. */
  home(): void
  on(event: 'click' | 'contextmenu', handler: Handler): void
  dispose(): void
}

/** The size of the scene: how wide the stages spread, how tall a layer is, how far apart the layers stand. */
const WIDTH = 160
const HEIGHT = 80
const DEPTH = 34
const NODE = 3.2
/** Steps along a ribbon: enough for a smooth S, few enough for dozens of ribbons. */
const STEPS = 24

const escape = (text: unknown) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

interface Hit {
  layer: number
  text: string
  name: string
  value: number
}

/** A ribbon from (x0, y0) to (x1, y1), as thick as `width`, flat in the plane z: an S between two nodes. */
function ribbon(x0: number, y0: number, x1: number, y1: number, width: number, z: number): BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  for (let step = 0; step <= STEPS; step++) {
    const t = step / STEPS
    // The same S as a flat sankey: leaving and arriving level, turning in the middle.
    const ease = t * t * (3 - 2 * t)
    const x = x0 + (x1 - x0) * t
    const y = y0 + (y1 - y0) * ease
    positions.push(x, y, z, x, y - width, z)
    if (step) {
      const at = step * 2
      indices.push(at - 2, at - 1, at, at - 1, at + 1, at)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  return geometry
}

export function createLayersView(host: HTMLElement): LayersView {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = SRGBColorSpace
  const canvas = renderer.domElement
  Object.assign(canvas.style, { display: 'block', position: 'absolute', inset: '0', outline: 'none' })
  host.append(canvas)

  const overlay = document.createElement('div')
  Object.assign(overlay.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden', font: '11px/1.25 system-ui, sans-serif' })
  host.append(overlay)
  const title = document.createElement('div')
  Object.assign(title.style, {
    position: 'absolute',
    left: '0',
    right: '0',
    top: '6px',
    textAlign: 'center',
    font: '600 14px/1.3 system-ui, sans-serif',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    padding: '0 8px',
  })
  overlay.append(title)
  const tooltip = document.createElement('div')
  Object.assign(tooltip.style, {
    position: 'absolute',
    display: 'none',
    padding: '6px 9px',
    borderRadius: '8px',
    background: 'rgba(24, 28, 38, 0.92)',
    color: '#fff',
    font: '12px/1.45 system-ui, sans-serif',
    boxShadow: '0 6px 24px rgba(0, 0, 0, 0.25)',
    whiteSpace: 'nowrap',
    zIndex: '2',
  })
  overlay.append(tooltip)

  const scene = new Scene()
  scene.add(new AmbientLight(0xffffff, 1.6))
  const sun = new DirectionalLight(0xffffff, 1.2)
  sun.position.set(60, 120, 160)
  scene.add(sun)
  const camera = new PerspectiveCamera(34, 1, 0.1, 5000)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.autoRotateSpeed = 0.9
  controls.enablePan = false

  let shown: Layers | undefined
  let content: Group | undefined
  const meshes: Mesh[] = []
  /** A name in the scene, and which side of its point it stands on: a layer's name and the last stage to the left. */
  const labels: { element: HTMLDivElement; at: Vector3; leftward: boolean }[] = []
  let focus = -1
  const handlers: Partial<Record<'click' | 'contextmenu', Handler>> = {}

  function clear() {
    if (content) scene.remove(content)
    for (const mesh of meshes) {
      mesh.geometry.dispose()
      ;(mesh.material as MeshBasicMaterial).dispose()
    }
    meshes.length = 0
    for (const { element } of labels) element.remove()
    labels.length = 0
    content = undefined
    focus = -1
    tooltip.style.display = 'none'
  }

  function label(text: string, at: Vector3, strong = false) {
    const element = document.createElement('div')
    element.textContent = text
    element.title = text
    Object.assign(element.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      color: shown!.text,
      whiteSpace: 'nowrap',
      maxWidth: '140px',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      fontWeight: strong ? '600' : '400',
      opacity: strong ? '0.95' : '0.85',
      willChange: 'transform',
    })
    overlay.append(element)
    labels.push({ element, at, leftward: strong || at.x > 0 })
  }

  /** Every layer in its plane: the front one nearest, the stages from left to right. */
  function build(next: Layers) {
    clear()
    shown = next
    title.textContent = next.title
    title.style.color = next.text
    title.style.display = next.title ? '' : 'none'
    content = new Group()
    const count = next.layers.length
    const stageX = (stage: number) => (next.stages > 1 ? (stage / (next.stages - 1) - 0.5) * WIDTH : 0)
    const yOf = (share: number) => (0.5 - share) * HEIGHT
    next.layers.forEach((layer, at) => {
      // The first layer in front: it is the one read first.
      const z = ((count - 1) / 2 - at) * DEPTH
      layer.flows.forEach((flow) => {
        const source = layer.nodes[flow.source]
        const target = layer.nodes[flow.target]
        if (flow.width <= 0) return
        const geometry = ribbon(stageX(source.stage) + NODE / 2, yOf(flow.from), stageX(target.stage) - NODE / 2, yOf(flow.to), flow.width * HEIGHT, z)
        const material = new MeshBasicMaterial({ color: new Color(source.colour), transparent: true, opacity: 0.38, side: DoubleSide, depthWrite: false })
        const mesh = new Mesh(geometry, material)
        mesh.userData = {
          layer: at,
          name: `${source.name} → ${target.name}`,
          value: flow.value,
          text: `${escape(layer.name)}<br/>${escape(source.name)} → ${escape(target.name)}<br/><b>${escape(next.format(flow.value))}</b>`,
        } satisfies Hit
        meshes.push(mesh)
        content!.add(mesh)
      })
      layer.nodes.forEach((node) => {
        if (node.height <= 0) return
        const height = Math.max(0.4, node.height * HEIGHT)
        const geometry = new BoxGeometry(NODE, height, 1.2)
        const material = new MeshStandardMaterial({ color: new Color(node.colour), roughness: 0.5, transparent: true, opacity: 1 })
        const mesh = new Mesh(geometry, material)
        mesh.position.set(stageX(node.stage), yOf(node.top) - height / 2, z)
        mesh.userData = {
          layer: at,
          name: node.name,
          value: node.value,
          text: `${escape(layer.name)}<br/>${escape(node.name)}<br/><b>${escape(next.format(node.value))}</b>`,
        } satisfies Hit
        meshes.push(mesh)
        content!.add(mesh)
      })
      label(layer.name, new Vector3(stageX(0) - NODE * 2, 0, z), true)
    })
    // The names of the nodes once, by the front layer: every layer has them at the same place.
    if (next.showLabels && next.layers.length) {
      const front = next.layers[0]
      const z = ((count - 1) / 2) * DEPTH
      for (const node of front.nodes) {
        const last = node.stage === next.stages - 1
        const x = stageX(node.stage) + (last ? -NODE : NODE)
        label(node.name, new Vector3(x, yOf(node.top + Math.max(node.height, 0.0001) / 2), z + 1))
      }
    }
    scene.add(content)
    home()
  }

  /** Looking at the layers slightly from above and from the side, all of them in view. */
  function home() {
    const count = shown?.layers.length ?? 1
    const depth = Math.max(1, count) * DEPTH
    const radius = Math.hypot(WIDTH, HEIGHT, depth) / 2
    // A little inside the sphere around the scene: its corners stay in view from this side, and the layers fill the tile.
    const distance = 0.8 * (radius / Math.sin(((camera.fov / 2) * Math.PI) / 180)) * Math.max(1, 1.2 / Math.max(0.6, camera.aspect))
    const direction = new Vector3(0.55, 0.32, 1).normalize()
    camera.position.copy(direction.multiplyScalar(distance))
    controls.target.set(0, 0, 0)
    controls.minDistance = distance * 0.3
    controls.maxDistance = distance * 3
    controls.update()
  }

  function paint() {
    for (const mesh of meshes) {
      const material = mesh.material as MeshBasicMaterial
      const hit = mesh.userData as Hit
      const flow = material.side === DoubleSide
      const dim = focus >= 0 && hit.layer !== focus
      material.opacity = flow ? (dim ? 0.06 : focus >= 0 ? 0.6 : 0.38) : dim ? 0.15 : 1
    }
  }

  const screen = new Vector3()
  function placeLabels() {
    const width = host.clientWidth
    const height = host.clientHeight
    for (const { element, at, leftward } of labels) {
      screen.copy(at).project(camera)
      const behind = screen.z > 1
      element.style.visibility = behind ? 'hidden' : ''
      const x = ((screen.x + 1) / 2) * width
      const y = ((1 - screen.y) / 2) * height
      element.style.transform = `translate(${Math.round(leftward ? x - element.offsetWidth - 4 : x + 4)}px, ${Math.round(y - element.offsetHeight / 2)}px)`
    }
  }

  let running = true
  function tick() {
    if (!running) return
    controls.update()
    renderer.render(scene, camera)
    placeLabels()
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  const raycaster = new Raycaster()
  const pointer = new Vector2()
  function hitAt(event: PointerEvent | MouseEvent): Mesh | undefined {
    const box = canvas.getBoundingClientRect()
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    return raycaster.intersectObjects(meshes, false)[0]?.object as Mesh | undefined
  }
  function onMove(event: PointerEvent) {
    const mesh = hitAt(event)
    const hit = mesh?.userData as Hit | undefined
    const next = hit ? hit.layer : -1
    if (next !== focus) {
      focus = next
      paint()
    }
    if (!hit) {
      tooltip.style.display = 'none'
      canvas.style.cursor = ''
      return
    }
    canvas.style.cursor = 'pointer'
    tooltip.innerHTML = hit.text
    tooltip.style.display = ''
    const box = host.getBoundingClientRect()
    const x = Math.min(event.clientX - box.left + 14, box.width - tooltip.offsetWidth - 4)
    tooltip.style.left = `${Math.max(4, x)}px`
    tooltip.style.top = `${Math.max(4, event.clientY - box.top + 14)}px`
  }
  function onLeave() {
    focus = -1
    paint()
    tooltip.style.display = 'none'
  }
  function fire(event: 'click' | 'contextmenu') {
    return (pointerEvent: MouseEvent) => {
      const hit = hitAt(pointerEvent)?.userData as Hit | undefined
      if (hit) handlers[event]?.({ name: hit.name, value: hit.value })
    }
  }
  const onClick = fire('click')
  const onContext = fire('contextmenu')
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('click', onClick)
  canvas.addEventListener('contextmenu', onContext)
  canvas.addEventListener('dblclick', home)

  function resize() {
    const width = host.clientWidth
    const height = host.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  resize()

  return {
    show(next) {
      resize()
      build(next)
      controls.autoRotate = next.autoRotate
    },
    resize,
    home,
    on(event, handler) {
      handlers[event] = handler
    },
    dispose() {
      running = false
      clear()
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('click', onClick)
      canvas.removeEventListener('contextmenu', onContext)
      canvas.removeEventListener('dblclick', home)
      controls.dispose()
      renderer.dispose()
      canvas.remove()
      overlay.remove()
    },
  }
}
