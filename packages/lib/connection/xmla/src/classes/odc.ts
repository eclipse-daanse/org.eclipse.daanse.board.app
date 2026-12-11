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

/*
 * An Office Data Connection file for an XMLA server: what Excel opens to
 * connect to the cube itself, rather than to a copy of one answer.
 *
 * The layout is the one [MS-ODCFF] specifies, written the way the Daanse
 * ODC writer writes it (org.eclipse.daanse.odc, writer/simple): an HTML
 * head carrying the ProgId and source type as meta tags, document
 * properties, and the connection in an <xml id=msodc> island. Excel reaches
 * an XMLA endpoint through the MSOLAP provider, which accepts an http(s)
 * URL as its Data Source.
 *
 * A password is never written. The file is meant to be passed around, and
 * Excel asks for the password when it connects; the user name, when there
 * is one, is written so it only has to be confirmed.
 */

export interface OdcSource {
  /** The XMLA endpoint, e.g. https://demo.emondrian.com/xmla */
  url: string
  catalog: string
  cube: string
  /** Basic sends a user name; Excel asks for the password. */
  security?: 'None' | 'Basic' | string
  user?: string
  /** Accepted and ignored: an ODC file never carries one. */
  password?: string
  /** LocaleIdentifier, when the queries should answer in a given locale. */
  localeIdentifier?: number
}

export interface OdcOptions {
  /**
   * An MDX statement. Without one the file connects to the cube (CommandType
   * Cube), which Excel opens as a PivotTable over the whole cube. With one,
   * the statement is the command (CommandType Default) - what Excel shows
   * of a statement depends on the Excel version.
   */
  statement?: string
  /** The title Excel shows for the connection; the cube's name by default. */
  title?: string
  description?: string
  keywords?: string
}

/** The five characters XML knows by name, & first so it is not escaped twice. */
export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * One value of an OLE DB connection string ([MS-OLEDBSTR]): quoted when it
 * holds a separator, a quote or edge spaces, with its own quote doubled.
 */
export function connectionValue(value: string): string {
  if (!/[;"'=]/.test(value) && value.trim() === value) return value
  if (!value.includes('"')) return `"${value}"`
  return `'${value.replace(/'/g, "''")}'`
}

/** The MSOLAP connection string for an XMLA server - without a password. */
export function odcConnectionString(source: OdcSource): string {
  const parts: [string, string][] = [
    ['Provider', 'MSOLAP'],
    ['Persist Security Info', 'False'],
    ['Data Source', source.url],
    ['Initial Catalog', source.catalog],
  ]
  if (source.security === 'Basic' && source.user) parts.push(['User ID', source.user])
  if (source.localeIdentifier) parts.push(['LocaleIdentifier', String(source.localeIdentifier)])
  return parts.map(([key, value]) => `${key}=${connectionValue(value)}`).join(';')
}

export function writeOdc(source: OdcSource, options: OdcOptions = {}): string {
  const statement = options.statement?.trim()
  const commandType = statement ? 'Default' : 'Cube'
  const commandText = statement || source.cube
  const title = options.title ?? source.cube
  const out: string[] = []

  out.push('<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns="http://www.w3.org/TR/REC-html40">')
  out.push('<head>')
  out.push('<meta http-equiv=Content-Type content="text/x-ms-odc; charset=utf-8">')
  // The ProgId says what the connection points at; a statement is not a cube.
  out.push(`<meta name=ProgId content=${statement ? 'ODC.Database' : 'ODC.Cube'}>`)
  out.push('<meta name=SourceType content=OLEDB>')
  out.push(`<meta name=Catalog content="${escapeXml(source.catalog)}">`)
  out.push(`<meta name=Table content="${escapeXml(source.cube)}">`)
  if (title) out.push(`<title>${escapeXml(title)}</title>`)

  if (options.description || title || options.keywords) {
    out.push('<xml id=docprops><o:DocumentProperties xmlns:o="urn:schemas-microsoft-com:office:office" xmlns="http://www.w3.org/TR/REC-html40">')
    if (options.description) out.push(` <o:Description>${escapeXml(options.description)}</o:Description>`)
    if (title) out.push(` <o:Name>${escapeXml(title)}</o:Name>`)
    if (options.keywords) out.push(` <o:Keywords>${escapeXml(options.keywords)}</o:Keywords>`)
    out.push('</o:DocumentProperties>')
    out.push('</xml>')
  }

  out.push('<xml id=msodc><odc:OfficeDataConnection xmlns:odc="urn:schemas-microsoft-com:office:odc" xmlns="http://www.w3.org/TR/REC-html40">')
  out.push(' <odc:Connection odc:Type="OLEDB">')
  out.push(` <odc:ConnectionString>${escapeXml(odcConnectionString(source))}</odc:ConnectionString>`)
  out.push(` <odc:CommandType>${commandType}</odc:CommandType>`)
  out.push(` <odc:CommandText>${escapeXml(commandText)}</odc:CommandText>`)
  out.push(' </odc:Connection>')
  out.push('</odc:OfficeDataConnection>')
  out.push('</xml>')
  out.push('</head>')
  out.push('</html>')
  return out.join('\r\n')
}

/** A file name for the connection: no characters a file system refuses. */
export function odcFileName(source: Pick<OdcSource, 'catalog' | 'cube'>, suffix = ''): string {
  const base = [source.catalog, source.cube].filter(Boolean).join(' - ') || 'connection'
  return `${base}${suffix}`.replace(/[\\/:*?"<>|]+/g, '_').trim() + '.odc'
}
