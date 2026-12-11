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
 * SELECT {[Measures].[Unit Sales], [Measures].[Store Sales]} ON 0,
 *        {[Time].[1997], [Time].[1998]} ON 1 FROM [Sales]
 * as a server answers it - the text an XMLA client's execute hands back.
 */
const member = (hierarchy: string, unique: string, caption: string) =>
  `<Member Hierarchy="${hierarchy}"><UName>${unique}</UName><Caption>${caption}</Caption><LName>${hierarchy}.[L]</LName><LNum>0</LNum></Member>`
const cell = (ordinal: number, value: number) =>
  `<Cell CellOrdinal="${ordinal}"><Value xsi:type="xsd:double">${value}</Value><FmtValue>${value}</FmtValue></Cell>`

export const ANSWER =
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
  '<ExecuteResponse xmlns="urn:schemas-microsoft-com:xml-analysis"><return>' +
  '<root xmlns="urn:schemas-microsoft-com:xml-analysis:mddataset" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">' +
  '<Axes><Axis name="Axis0"><Tuples>' +
  `<Tuple>${member('[Measures]', '[Measures].[Unit Sales]', 'Unit Sales')}</Tuple>` +
  `<Tuple>${member('[Measures]', '[Measures].[Store Sales]', 'Store Sales')}</Tuple>` +
  '</Tuples></Axis><Axis name="Axis1"><Tuples>' +
  `<Tuple>${member('[Time]', '[Time].[1997]', '1997')}</Tuple>` +
  `<Tuple>${member('[Time]', '[Time].[1998]', '1998')}</Tuple>` +
  '</Tuples></Axis></Axes>' +
  `<CellData>${cell(0, 10)}${cell(1, 20)}${cell(2, 30)}${cell(3, 40)}</CellData>` +
  '</root></return></ExecuteResponse></soap:Body></soap:Envelope>'
