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
import { describe, expect, it } from 'vitest'
import { connectionValue, odcConnectionString, odcFileName, writeOdc } from './odc'

const FOODMART = { url: 'https://demo.emondrian.com/xmla', catalog: 'FoodMart', cube: 'Sales', security: 'None' }

describe('writeOdc', () => {
  it('connects Excel to the cube through MSOLAP', () => {
    const odc = writeOdc(FOODMART)
    expect(odc).toContain('<meta http-equiv=Content-Type content="text/x-ms-odc; charset=utf-8">')
    expect(odc).toContain('<meta name=ProgId content=ODC.Cube>')
    expect(odc).toContain('<meta name=SourceType content=OLEDB>')
    expect(odc).toContain('<meta name=Catalog content="FoodMart">')
    expect(odc).toContain('<odc:Connection odc:Type="OLEDB">')
    expect(odc).toContain(
      '<odc:ConnectionString>Provider=MSOLAP;Persist Security Info=False;Data Source=https://demo.emondrian.com/xmla;Initial Catalog=FoodMart</odc:ConnectionString>',
    )
    expect(odc).toContain('<odc:CommandType>Cube</odc:CommandType>')
    expect(odc).toContain('<odc:CommandText>Sales</odc:CommandText>')
    expect(odc.startsWith('<html')).toBe(true)
    expect(odc.endsWith('</html>')).toBe(true)
  })

  it('never writes the password, and writes the user name so Excel only asks for the password', () => {
    const odc = writeOdc({ ...FOODMART, security: 'Basic', user: 'analyst', password: 'hunter2' })
    expect(odc).not.toContain('hunter2')
    expect(odc).not.toMatch(/password|pwd/i)
    expect(odc).toContain('User ID=analyst')
  })

  it('carries an MDX statement as the command, escaped', () => {
    const mdx = 'SELECT {[Measures].[Unit Sales]} ON 0 FROM [Sales] WHERE [Time].&[1997] AND 1 < 2'
    const odc = writeOdc(FOODMART, { statement: mdx })
    expect(odc).toContain('<meta name=ProgId content=ODC.Database>')
    expect(odc).toContain('<odc:CommandType>Default</odc:CommandType>')
    expect(odc).toContain(
      '<odc:CommandText>SELECT {[Measures].[Unit Sales]} ON 0 FROM [Sales] WHERE [Time].&amp;[1997] AND 1 &lt; 2</odc:CommandText>',
    )
  })

  it('escapes names in the head and in the document properties', () => {
    const odc = writeOdc({ ...FOODMART, cube: 'Sales "R&D"' }, { description: '<b>' })
    expect(odc).toContain('<meta name=Table content="Sales &quot;R&amp;D&quot;">')
    expect(odc).toContain('<o:Description>&lt;b&gt;</o:Description>')
    expect(odc).toContain('<o:Name>Sales &quot;R&amp;D&quot;</o:Name>')
  })
})

describe('odcConnectionString', () => {
  it('quotes a value that holds a separator', () => {
    expect(connectionValue('plain')).toBe('plain')
    expect(connectionValue('a;b')).toBe('"a;b"')
    expect(connectionValue('say "hi"; ok')).toBe(`'say "hi"; ok'`)
    expect(connectionValue(`it's "x"`)).toBe(`'it''s "x"'`)
    expect(odcConnectionString({ ...FOODMART, url: 'https://h/xmla?x=1', localeIdentifier: 1031 })).toBe(
      'Provider=MSOLAP;Persist Security Info=False;Data Source="https://h/xmla?x=1";Initial Catalog=FoodMart;LocaleIdentifier=1031',
    )
  })
})

describe('odcFileName', () => {
  it('names the file after catalog and cube, without characters a file system refuses', () => {
    expect(odcFileName({ catalog: 'FoodMart', cube: 'Sales' })).toBe('FoodMart - Sales.odc')
    expect(odcFileName({ catalog: 'A/B', cube: 'C:D' }, ' - query')).toBe('A_B - C_D - query.odc')
  })
})
