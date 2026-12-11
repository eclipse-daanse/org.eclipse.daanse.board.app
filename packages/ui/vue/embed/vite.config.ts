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
 * A library build only: this package is for pages outside the board, so
 * it has no tsm bundle and no manifest. Everything it imports stays an
 * import - the widgets' packages, Vue, i18next - so the page's bundler
 * resolves them once.
 */
import { defineConfig } from 'vite'
import { resolve } from 'path'
import dts from 'vite-plugin-dts'
import vue from '@vitejs/plugin-vue'
import libCss from 'vite-plugin-libcss'

export default defineConfig({
  build: {
    minify: false,
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es', 'umd'],
      name: 'org.eclipse.daanse.board.app.ui.vue.embed',
      fileName: 'org.eclipse.daanse.board.app.ui.vue.embed',
    },
    rollupOptions: {
      external: (id) => !id.startsWith('.') && !id.startsWith('/') && !id.startsWith('\0'),
      output: { globals: { vue: 'Vue' } },
    },
  },
  plugins: [
    dts({ insertTypesEntry: true }),
    //@ts-ignore
    vue(),
    // The component's own styles arrive with its code, not as a file to import beside it.
    libCss(),
  ],
})
