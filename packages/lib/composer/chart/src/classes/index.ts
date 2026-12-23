/*********************************************************************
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
 **********************************************************************/

import { forwardedQueries, type QueryDescribing, type QueryDetails } from 'org.eclipse.daanse.board.app.lib.core'
import { BaseDatasource, IBaseConnectionConfiguration, type ConfigurationOf } from 'org.eclipse.daanse.board.app.lib.datasource.base'
import { identifier, DatasourceRepository } from 'org.eclipse.daanse.board.app.lib.api.datasource';
import { chartDataOf, chartDatasets, seriesColor } from 'org.eclipse.daanse.board.app.lib.xmla.answer';

export interface IChartComposerConfiguration extends ConfigurationOf<IBaseConnectionConfiguration> {
  connectedDatasources: string[];
  composeBy: string;
  usedSets: string[];
  labelColumn: string;
  name: string;
  type: string;
  uid: string;
}

/*
 * The colours and the mapping from a table to Chart.js data are the
 * answer package's, shared with the XMLA store, the workbench and a page
 * that embeds the chart; kept exported here for who imported them here.
 */
export { seriesColor }

/** A period of a chart played through time: its rows by the label left once the member of time is taken out. */
export interface ChartFrame {
  label: string
  /** The labels of every period, in one order, so a bar keeps its place from one period to the next. */
  labels: string[]
  /** One per label; undefined where the period has no row for it. */
  items: (Record<string, unknown> | undefined)[]
}

interface Member {
  Caption?: unknown
  UName?: unknown
  LName?: unknown
}

/**
 * The periods of a composed table, where its sources said which member of a
 * row is time and the row has something beside it: rows of Drink - Q1,
 * Food - Q1, Drink - Q2 ... become a period per quarter, each with Drink and
 * Food. None otherwise - a row of time alone is a category, drawn along the
 * axis as it always was.
 */
export function chartFrames(table: any, labelColumn: string): ChartFrame[] | null {
  const time = new Set<string>((table?.timeLevels ?? []).map(String))
  const properties = table?.rowProperties as Record<string, unknown> | undefined
  if (!time.size || !properties || !Array.isArray(table?.items)) return null
  const tuples = table.items.map((item: Record<string, unknown>) => {
    const held = properties[String(item[labelColumn] ?? '')]
    return Array.isArray(held) ? (held as Member[]) : held ? [held as Member] : []
  })
  if (!tuples.length || tuples.some((members: Member[]) => members.length < 2)) return null
  const width = Math.min(...tuples.map((members: Member[]) => members.length))
  let at = -1
  for (let place = 0; place < width && at < 0; place++) {
    if (tuples.every((members: Member[]) => time.has(String(members[place]?.LName ?? '')))) at = place
  }
  if (at < 0) return null
  /*
   * A member is told by its unique name: Q1 of 1997 and Q1 of 1998 are two
   * periods, and Dairy of Drink and of Food two bars. Where a caption stands
   * for more than one member at its place, it is spelt out as its path.
   */
  const identity = (member: Member) => String(member?.UName ?? member?.Caption ?? '')
  const meanings = new Map<string, Set<string>>()
  for (const members of tuples as Member[][]) {
    members.forEach((member, place) => {
      const key = `${place}\u0000${String(member?.Caption ?? '').trim()}`
      const names = meanings.get(key) ?? meanings.set(key, new Set()).get(key)!
      names.add(identity(member))
    })
  }
  const named = (member: Member, place: number) => {
    const caption = String(member?.Caption ?? '').trim()
    return (meanings.get(`${place}\u0000${caption}`)?.size ?? 0) > 1 && member?.UName ? memberPath(String(member.UName)) : caption
  }
  const labels: string[] = []
  const periods = new Map<string, { label: string; rows: Map<string, Record<string, unknown>> }>()
  table.items.forEach((item: Record<string, unknown>, index: number) => {
    const members: Member[] = tuples[index]
    const period = identity(members[at])
    const label = members
      .map((member, place) => (place === at ? '' : named(member, place)))
      .filter((_, place) => place !== at)
      .join(' - ')
    if (!labels.includes(label)) labels.push(label)
    const entry = periods.get(period) ?? periods.set(period, { label: named(members[at], at), rows: new Map() }).get(period)!
    entry.rows.set(label, item)
  })
  if (periods.size < 2) return null
  return [...periods.values()].map(({ label, rows }) => ({ label, labels, items: labels.map((each) => rows.get(each)) }))
}

/** A member's place in its hierarchy, from its unique name: [Time].[1997].[Q1] is 1997 › Q1. */
function memberPath(uniqueName: string): string {
  const parts = (uniqueName.match(/\[(?:[^\]]|\]\])*\]/g) ?? [uniqueName]).map((part) => part.replace(/^\[|\]$/g, '').replace(/\]\]/g, ']'))
  return parts.length > 1 ? parts.slice(1).join(' › ') : parts[0]
}

export class ChartComposer extends BaseDatasource implements QueryDescribing {
  /**
   * Dependencies arrive through the constructor - the factory in this
   * package's activate passes them from the registry. No global lookups.
   */
  constructor(
    private readonly datasourceRepository: DatasourceRepository,
  ) {
    super()
  }

  destroy(): void {
    console.log("Destroying ChartComposer");
  }

  private connectedDatasources: string[] = [];

  /* The statements behind the data: those of the sources this composes. */
  private readonly forwarded = forwardedQueries(() =>
    this.connectedDatasources.filter(Boolean).map((id) => this.datasourceRepository.getDatasource(id)),
  )

  queryLanguages(): QueryDetails['language'][] {
    return this.forwarded.queryLanguages()
  }

  queryDetails(): QueryDetails[] {
    return this.forwarded.queryDetails()
  }

  onQueryDetails(listener: () => void): () => void {
    return this.forwarded.onQueryDetails(listener)
  }
  private composeBy: string = '';
  private usedSets: string[] = [];
  private labelColumn: string = '';

  init(configuration: ConfigurationOf<IChartComposerConfiguration>): void {
      super.init(configuration);

      this.connectedDatasources = configuration.connectedDatasources;

      const updateFn = async () => {
        await this.getData('DataTable');
        this.notify();
      };

      const datasourceRepository = this.datasourceRepository

      this.connectedDatasources
        .filter((datasourceId) => datasourceId)
        .forEach(function (ds) {
          const datasource = datasourceRepository.getDatasource(ds);
          datasource.subscribe(updateFn)
        });

      this.composeBy = configuration.composeBy;
      this.usedSets = configuration.usedSets;
      this.labelColumn = configuration.labelColumn;
  }

  async getData(type: string): Promise<any> {
    if (!this.composeBy) return null;

    const datasourceRepository = this.datasourceRepository

    const data = await Promise.all(
      this.connectedDatasources
      .filter((datasourceId) => datasourceId)
      .map(async (datasourceId) => {
        if (!datasourceRepository) {
          throw new Error('DatasourceRepository is not provided to DataSource Classes');
        }
        const datasourceInstance = datasourceRepository.getDatasource(datasourceId);

        return await datasourceInstance.getData('DataTable');
      })
    );

    if (type === "DataTable") {
      return this.composeArrays(data);
    } else if (type === "ChartData") {
      const composedData = this.composeArrays(data);
      return this.parseToChartData(composedData);
    } else {
      console.warn("Invalid data type");
      return null;
    }
  }

  async getOriginalData() {
    return [];
  }

  callEvent(event: string, params: any) {
    console.warn(`Event "${event}" is not available for this type of store`, params)
  };

  static async getHeaders(connectedDatasources: string[], datasourceRepository: DatasourceRepository): Promise<string[]> {
    const data = await Promise.all(
      connectedDatasources
        .filter((datasourceId) => datasourceId)
        .map(async (datasourceId) => {
        if (!datasourceRepository) {
          throw new Error('DatasourceRepository is not provided to DataSource Classes');
        }
        const datasourceInstance = datasourceRepository.getDatasource(datasourceId);

        return await datasourceInstance.getData('DataTable');
      })
    );

    return data.reduce((acc, table: any) => {
      table.headers.forEach((header: string) => {
        if (!acc.includes(header)) {
          acc.push(header);
        }
      });
      return acc;
    }, [] as string[]);
  }

  private composeArrays(data: any): any {
    const resultingDataTable: any = {
      headers: [],
      rows: [],
      items: [],
    };

    const rowMap = new Map<string, any>();

    data.forEach((table: any) => {
      table.items.forEach((row: any) => {
        const key = row[this.composeBy];

        if (!rowMap.has(key)) {
          rowMap.set(key, {});
        }

        rowMap.set(key, {
          ...rowMap.get(key),
          ...row,
        });
      });
    });

    resultingDataTable.items = Array.from(rowMap.values());

    resultingDataTable.headers = data.reduce((acc: any, table: any) => {
      table.headers.forEach((header: any) => {
        if (!acc.includes(header)) {
          acc.push(header);
        }
      });
      return acc;
    }, [] as string[]);

    const rows = [] as any[];

    resultingDataTable.items.forEach((row: any) => {
      const newRow = resultingDataTable.headers.map((header: any) => {
        return row[header];
      });

      rows.push(newRow);
    });

    resultingDataTable.rows = rows;

    /*
     * What the sources say about the members behind a row and which of them
     * are time, so that a chart can be played through its periods. Kept as
     * they come; the first source to name a caption names it.
     */
    const rowProperties: Record<string, unknown> = {};
    const timeLevels = new Set<string>();
    data.forEach((table: any) => {
      for (const [caption, members] of Object.entries(table?.rowProperties ?? {})) {
        if (!(caption in rowProperties)) rowProperties[caption] = members;
      }
      for (const level of table?.timeLevels ?? []) timeLevels.add(String(level));
    });
    if (Object.keys(rowProperties).length) resultingDataTable.rowProperties = rowProperties;
    if (timeLevels.size) resultingDataTable.timeLevels = [...timeLevels];
    return resultingDataTable
  }

  private parseToChartData(data: any): any {
    const chartData: any = chartDataOf(data, this.labelColumn, this.usedSets);
    const frames = chartFrames(data, this.labelColumn)
      ?.map((frame) => ({ label: frame.label, labels: frame.labels, datasets: chartDatasets(frame.items, this.usedSets) }))
      // A period nobody has a value in - 1998 asked beside 1997 - is one the cube does not hold, not one where everything fell to zero.
      .filter((frame) => frame.datasets.some((dataset) => dataset.data.some((value) => value !== null && Number.isFinite(value))));
    if (frames && frames.length > 1) chartData.frames = frames;

    return chartData;
  }

  /**
   * The settings a composer cannot be built without, in the order its form
   * asks for them. Named once, so that the check below and the form that
   * marks these fields required cannot come to disagree.
   */
  static readonly requiredConfiguration = [
    'connectedDatasources',
    'composeBy',
    'usedSets',
    'labelColumn',
  ] as const satisfies ReadonlyArray<keyof IChartComposerConfiguration>;

  /** The required settings this configuration leaves unset - none when it is complete. */
  static missingConfiguration(
    config: Partial<IChartComposerConfiguration> | undefined,
  ): Array<(typeof ChartComposer.requiredConfiguration)[number]> {
    return ChartComposer.requiredConfiguration.filter((key) => !config?.[key]);
  }

  static validateConfiguration(config: IChartComposerConfiguration): boolean {
    return ChartComposer.missingConfiguration(config).length === 0;
  }
}
