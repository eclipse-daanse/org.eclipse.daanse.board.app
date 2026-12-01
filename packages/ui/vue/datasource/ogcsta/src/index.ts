/**
Copyright (c) 2025 Contributors to the  Eclipse Foundation.
This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/
SPDX-License-Identifier: EPL-2.0

Contributors: Smart City Jena
*/

// Service id of lib.datasource.ogcsta; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const factorySymbol = Symbol.for('OgcStaStoreFactory')
/*
 * The model file itself, not the package around it: a value import from
 * the library would pull its runtime - and lib.core with it - into this
 * bundle, which has to share that, not carry a copy.
 */
import MODEL_ECORE from 'org.eclipse.daanse.board.app.lib.datasource.ogcsta/model/OgcstaDataSourceModel.ecore?raw'
import {
  type DatasourceRepository,
  DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
import MapPreview from './MapPreview.vue'
import OGCSTAStoreSettings from './OGCSTAStoreSettings.vue'
import { NAMESPACE } from './i18n'
import { recogniseOgcSta } from './recognise'

const symbolForOgcStaPreview = Symbol.for('OgcStaPreview')
const symbolForOgcStaSettings = Symbol.for('OgcStaSettings')
const symbolForOgcStaRecognise = Symbol.for('OgcStaRecognise')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: datasourceOgcsta:Type.*, i18n-keys: datasourceOgcsta:Fields.*, i18n-keys: datasourceOgcsta:Hints.*
 */
export function activate({ services }: ActivationContext) {
  services.register('OgcStaPreview', MapPreview)
  services.register('OgcStaSettings', OGCSTAStoreSettings)
  /* Whether a pasted address is a SensorThings service (#1512). */
  services.register('OgcStaRecognise', recogniseOgcSta)

  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .registerDatasourceType('ogcsta', {
      namespace: NAMESPACE,
      /* A table reads the latest values view (#1264); a source without
        one answers it with an empty table. */
      answers: ['OGCSTAData', 'DataTable'],
      icon: 'sensors',
      connections: ['rest'],
      Model: MODEL_ECORE,
      Store: factorySymbol,
      Preview: symbolForOgcStaPreview,
      Settings: symbolForOgcStaSettings,
      Recognise: symbolForOgcStaRecognise,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .unregisterDatasourceType('ogcsta')
  services.unregister('OgcStaPreview')
  services.unregister('OgcStaSettings')
  services.unregister('OgcStaRecognise')
}

export { symbolForOgcStaPreview, symbolForOgcStaSettings }
export { recogniseOgcSta } from './recognise'

/* Its texts - collected by lib.i18next, see src/i18n. */
export { DatasourceOgcstaTranslations } from './i18n'
