import * as vscode from 'vscode';
import { PropInfo } from './propParser';

interface CacheEntry {
  props: PropInfo[];
  mtime: number;
}

const cache = new Map<string, CacheEntry>();

/**
 * Returns cached props if still valid, otherwise null.
 */
export function getCachedProps(filePath: string, currentMtime: number): PropInfo[] | null {
  const entry = cache.get(filePath);
  if (entry && entry.mtime === currentMtime) {
    return entry.props;
  }
  return null;
}

/**
 * Stores parsed props in the cache.
 */
export function setCachedProps(filePath: string, mtime: number, props: PropInfo[]): void {
  cache.set(filePath, { props, mtime });
}

/**
 * Invalidates cache for a specific file.
 */
export function invalidateCache(filePath: string): void {
  cache.delete(filePath);
}

/**
 * Clears the entire cache.
 */
export function clearCache(): void {
  cache.clear();
}

/**
 * Creates a FileSystemWatcher that invalidates cache when .vue files change.
 */
export function createCacheWatcher(): vscode.Disposable {
  const watcher = vscode.workspace.createFileSystemWatcher('**/*.vue');

  watcher.onDidChange((uri) => invalidateCache(uri.fsPath));
  watcher.onDidDelete((uri) => invalidateCache(uri.fsPath));
  watcher.onDidCreate(() => clearCache());

  return watcher;
}
