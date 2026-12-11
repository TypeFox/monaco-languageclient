/* --------------------------------------------------------------------------------------------
 * Copyright (c) 2025 TypeFox and others.
 * Licensed under the MIT License. See LICENSE in the package root for license information.
 * ------------------------------------------------------------------------------------------ */

import type { editor } from '@codingame/monaco-vscode-editor-api';
import type { IReference, IResolvedTextEditorModel, OpenEditor, IEditorOptions } from '@codingame/monaco-vscode-editor-service-override';
import type { ILogger } from '@codingame/monaco-vscode-log-service-override';
import type { MonacoEnvironmentEnhanced } from './config.js';
import type { OpenEditor as ViewsServiceOpenEditor } from '@codingame/monaco-vscode-views-service-override';

export const getEnhancedMonacoEnvironment = (): MonacoEnvironmentEnhanced => {
  if (typeof MonacoEnvironment === 'undefined') {
    globalThis.MonacoEnvironment = {};
  }
  const envEnhanced = MonacoEnvironment as MonacoEnvironmentEnhanced;
  envEnhanced.vscodeApiInitialising ??= false;
  envEnhanced.vscodeApiInitialised ??= false;
  envEnhanced.viewServiceType ??= 'EditorService';

  return envEnhanced;
};

export const reportServiceLoading = (services: editor.IEditorOverrideServices, logger?: ILogger) => {
  for (const serviceName of Object.keys(services)) {
    logger?.debug(`Loading service: ${serviceName}`);
  }
};

export const mergeServices = (overrideServices: editor.IEditorOverrideServices, services?: editor.IEditorOverrideServices) => {
  if (services !== undefined) {
    for (const [name, service] of Object.entries(services)) {
      overrideServices[name] = service;
    }
  }
};

export const useOpenEditorStub: OpenEditor | ViewsServiceOpenEditor = async (
  modelRef: IReference<IResolvedTextEditorModel>,
  options: IEditorOptions | undefined,
  sideBySide?: boolean,
  logger?: ILogger
) => {
  logger?.info('Received open editor call with parameters: ', modelRef, options, sideBySide);
  return undefined;
};
