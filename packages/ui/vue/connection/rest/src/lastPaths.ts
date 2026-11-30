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
 * The path last read in the preview of each connection, by connection uid.
 *
 * For this session only, and on purpose not in the model: which path
 * someone looked at is a visit, not a setting of the connection. What
 * keeps a path for good is the data source made of it (#1161). Kept here
 * so that leaving the preview - another tab, another connection - and
 * coming back finds the path where it was, instead of an empty field.
 */
export const lastPaths = new Map<string, string>()
