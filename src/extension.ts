import * as vscode from 'vscode';
import { VuePropsHoverProvider } from './hoverProvider';
import { createCacheWatcher } from './cache';

export function activate(context: vscode.ExtensionContext) {
  const hoverProvider = vscode.languages.registerHoverProvider(
    { language: 'vue', scheme: 'file' },
    new VuePropsHoverProvider()
  );

  const cacheWatcher = createCacheWatcher();

  context.subscriptions.push(hoverProvider, cacheWatcher);

  console.log('[Vue Props Hover] Extension activated');
}

export function deactivate() {}
