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
 * Reads the `$metadata` of an OData v4 service into a flat model: the entity
 * sets with their entity type, key, properties and navigation properties,
 * base types folded in (#1442).
 *
 * Both CSDL representations are read. JSON is asked for first, but many
 * services (Northwind, TripPin, SAP) answer XML regardless - the body
 * decides, not the request. XML is read with saxes, like the answers of the
 * WFS data source: it expands no entities and builds no DOM.
 */

import { SaxesParser, type SaxesTagNS } from 'saxes'

/** A structural property of an entity type. */
export interface ODataProperty {
  readonly name: string
  /** Qualified type: `Edm.String`, `Ns.Color`, `Collection(Edm.Int32)`. */
  readonly type: string
  readonly nullable: boolean
  /** A collection or a complex type: no single value to compare or sort by. */
  readonly structured: boolean
}

/** A link to another entity type. */
export interface ODataNavigation {
  readonly name: string
  /** The qualified entity type at the other end. */
  readonly target: string
  /** To-many: it is expanded as a list, not as columns. */
  readonly collection: boolean
}

export interface ODataEntityType {
  /** Qualified with the namespace of its schema. */
  readonly name: string
  readonly key: readonly string[]
  readonly properties: readonly ODataProperty[]
  readonly navigationProperties: readonly ODataNavigation[]
}

export interface ODataEntitySet {
  readonly name: string
  readonly entityType: ODataEntityType
}

export interface ODataServiceModel {
  /** `4.0`, `4.01` - from the document. */
  readonly version: string
  /** By name. */
  readonly entitySets: readonly ODataEntitySet[]
  readonly entityTypes: ReadonlyMap<string, ODataEntityType>
}

/** What both representations are read into before the types are resolved. */
interface RawType {
  name: string
  baseType?: string
  key: string[]
  properties: { name: string; type: string; nullable: boolean }[]
  navigation: { name: string; type: string }[]
}

interface RawSchema {
  version: string
  entityTypes: Map<string, RawType>
  complexTypes: Set<string>
  /** Alias to namespace. */
  aliases: Map<string, string>
  entitySets: { name: string; type: string }[]
}

const emptySchema = (version: string): RawSchema => ({
  version,
  entityTypes: new Map(),
  complexTypes: new Set(),
  aliases: new Map(),
  entitySets: [],
})

/** The model of a `$metadata` document, CSDL JSON or XML. Throws on anything else. */
export function parseMetadata(body: string): ODataServiceModel {
  const trimmed = body.trimStart()
  const raw = trimmed.startsWith('{') ? readJson(JSON.parse(trimmed)) : readXml(trimmed)
  return resolve(raw)
}

/* --------------------------------------------------------------------- XML */

function readXml(xml: string): RawSchema {
  // A document type declaration has no place in CSDL; its entities are not read.
  if (/<!DOCTYPE/i.test(xml)) throw new Error('$metadata has a document type declaration')
  const raw = emptySchema('4.0')
  const parser = new SaxesParser({ xmlns: true })
  let failure: Error | undefined
  let seenEdmx = false
  const attr = (tag: SaxesTagNS, name: string): string | undefined => tag.attributes[name]?.value

  /* The elements open around the current one: the local names CSDL defines,
   * whatever the namespace - it differs between 4.0, 4.01 and vendors. */
  const open: string[] = []
  let namespace = ''
  let type: RawType | undefined

  parser.on('error', (e) => {
    failure ??= e
  })
  parser.on('opentag', (tag) => {
    const name = tag.local
    const parent = open[open.length - 1]
    open.push(name)
    switch (name) {
      case 'Edmx':
        seenEdmx = true
        raw.version = attr(tag, 'Version') ?? '4.0'
        break
      case 'Schema':
        namespace = attr(tag, 'Namespace') ?? ''
        if (attr(tag, 'Alias')) raw.aliases.set(attr(tag, 'Alias')!, namespace)
        break
      case 'EntityType':
        if (parent !== 'Schema') break
        type = {
          name: `${namespace}.${attr(tag, 'Name') ?? ''}`,
          baseType: attr(tag, 'BaseType'),
          key: [],
          properties: [],
          navigation: [],
        }
        raw.entityTypes.set(type.name, type)
        break
      case 'ComplexType':
        if (parent === 'Schema') raw.complexTypes.add(`${namespace}.${attr(tag, 'Name') ?? ''}`)
        break
      case 'PropertyRef':
        if (type && open.includes('Key')) type.key.push(attr(tag, 'Name') ?? '')
        break
      case 'Property':
        if (type && parent === 'EntityType') {
          type.properties.push({
            name: attr(tag, 'Name') ?? '',
            type: attr(tag, 'Type') ?? 'Edm.String',
            nullable: attr(tag, 'Nullable') !== 'false',
          })
        }
        break
      case 'NavigationProperty':
        if (type && parent === 'EntityType') type.navigation.push({ name: attr(tag, 'Name') ?? '', type: attr(tag, 'Type') ?? '' })
        break
      case 'EntitySet':
        if (parent === 'EntityContainer') raw.entitySets.push({ name: attr(tag, 'Name') ?? '', type: attr(tag, 'EntityType') ?? '' })
        break
    }
  })
  parser.on('closetag', (tag) => {
    open.pop()
    if (tag.local === 'EntityType') type = undefined
  })
  try {
    parser.write(xml).close()
  } catch (e) {
    failure ??= e as Error
  }
  if (failure) throw new Error(`$metadata is not well-formed XML: ${failure.message}`)
  if (!seenEdmx) throw new Error('$metadata is neither CSDL JSON nor CSDL XML')
  return raw
}

/* -------------------------------------------------------------------- JSON */

type JsonObject = Record<string, unknown>

const isObject = (value: unknown): value is JsonObject => typeof value === 'object' && value !== null && !Array.isArray(value)

/** CSDL JSON leaves out `$Type` for strings and marks a collection apart. */
function jsonType(member: JsonObject): string {
  const type = typeof member.$Type === 'string' ? member.$Type : 'Edm.String'
  return member.$Collection === true ? `Collection(${type})` : type
}

function readJson(doc: JsonObject): RawSchema {
  const raw = emptySchema(String(doc.$Version ?? '4.01'))
  const container = typeof doc.$EntityContainer === 'string' ? doc.$EntityContainer : ''
  for (const [ns, schema] of Object.entries(doc)) {
    if (ns.startsWith('$') || !isObject(schema)) continue
    if (typeof schema.$Alias === 'string') raw.aliases.set(schema.$Alias, ns)
    for (const [name, element] of Object.entries(schema)) {
      if (name.startsWith('$') || !isObject(element)) continue
      const qualified = `${ns}.${name}`
      if (element.$Kind === 'EntityType') {
        const members = Object.entries(element).filter(([k, v]) => !k.startsWith('$') && !k.includes('@') && isObject(v)) as [string, JsonObject][]
        raw.entityTypes.set(qualified, {
          name: qualified,
          baseType: typeof element.$BaseType === 'string' ? element.$BaseType : undefined,
          // A key part is a name or `{ alias: path }`; only names are kept.
          key: Array.isArray(element.$Key) ? element.$Key.filter((k): k is string => typeof k === 'string') : [],
          properties: members
            .filter(([, m]) => m.$Kind === undefined || m.$Kind === 'Property')
            // Unlike in XML, an absent $Nullable is false in CSDL JSON.
            .map(([n, m]) => ({ name: n, type: jsonType(m), nullable: m.$Nullable === true })),
          navigation: members.filter(([, m]) => m.$Kind === 'NavigationProperty').map(([n, m]) => ({ name: n, type: jsonType(m) })),
        })
      } else if (element.$Kind === 'ComplexType') {
        raw.complexTypes.add(qualified)
      } else if (element.$Kind === 'EntityContainer' && (!container || container === qualified)) {
        for (const [setName, set] of Object.entries(element)) {
          if (setName.startsWith('$') || !isObject(set) || set.$Collection !== true) continue
          raw.entitySets.push({ name: setName, type: String(set.$Type ?? '') })
        }
      }
    }
  }
  return raw
}

/* ----------------------------------------------------------------- resolve */

const COLLECTION = /^Collection\((.+)\)$/

function resolve(raw: RawSchema): ODataServiceModel {
  /** `Alias.Type` to `Namespace.Type`; Edm and unknown names stay as they are. */
  const qualify = (name: string): string => {
    const collection = COLLECTION.exec(name)
    if (collection) return `Collection(${qualify(collection[1])})`
    const dot = name.lastIndexOf('.')
    const ns = raw.aliases.get(name.slice(0, dot))
    return ns ? `${ns}${name.slice(dot)}` : name
  }

  const resolved = new Map<string, ODataEntityType>()
  const typeOf = (name: string, seen = new Set<string>()): ODataEntityType | undefined => {
    const qualified = qualify(name)
    const done = resolved.get(qualified)
    if (done) return done
    const type = raw.entityTypes.get(qualified)
    // A cycle of base types is no valid CSDL; it ends here.
    if (!type || seen.has(qualified)) return undefined
    seen.add(qualified)
    const base = type.baseType ? typeOf(type.baseType, seen) : undefined
    const model: ODataEntityType = {
      name: qualified,
      // The key is declared once, at the root of the hierarchy.
      key: type.key.length ? type.key : (base?.key ?? []),
      properties: [
        ...(base?.properties ?? []),
        ...type.properties.map((p) => {
          const t = qualify(p.type)
          return { name: p.name, type: t, nullable: p.nullable, structured: COLLECTION.test(t) || raw.complexTypes.has(t) }
        }),
      ],
      navigationProperties: [
        ...(base?.navigationProperties ?? []),
        ...type.navigation.map((n) => {
          const t = qualify(n.type)
          const element = COLLECTION.exec(t)?.[1]
          return { name: n.name, target: element ?? t, collection: element !== undefined }
        }),
      ],
    }
    resolved.set(qualified, model)
    return model
  }

  const entitySets: ODataEntitySet[] = []
  for (const set of raw.entitySets) {
    const entityType = typeOf(set.type)
    if (entityType) entitySets.push({ name: set.name, entityType })
  }
  entitySets.sort((a, b) => a.name.localeCompare(b.name))

  // A navigation target need not be the type of any set.
  const entityTypes = new Map<string, ODataEntityType>()
  for (const name of raw.entityTypes.keys()) {
    const type = typeOf(name)
    if (type) entityTypes.set(name, type)
  }
  return { version: raw.version, entitySets, entityTypes }
}
