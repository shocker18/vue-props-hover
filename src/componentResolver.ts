import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Resolves a component name (PascalCase or kebab-case) to its file path
 * by scanning the <script setup> or <script> imports of the current document.
 */
export async function resolveComponentFile(
  document: vscode.TextDocument,
  componentName: string
): Promise<string | null> {
  const text = document.getText();
  const docDir = path.dirname(document.uri.fsPath);

  // Normalize: convert kebab-case to PascalCase for matching
  const pascalName = kebabToPascal(componentName);

  // 1. Try to find an import statement that imports this component
  const importPath = findImportPath(text, pascalName);
  if (importPath) {
    const resolved = resolveImportPath(importPath, docDir);
    if (resolved) {
      return resolved;
    }
  }

  // 2. Fallback: look in the same directory or common component folders
  const fallback = await findComponentByConvention(pascalName, docDir);
  if (fallback) {
    return fallback;
  }

  return null;
}

/**
 * Scans the document text for `import ComponentName from '...'` patterns.
 */
function findImportPath(text: string, pascalName: string): string | null {
  // Match: import MyComp from './path'   or   import MyComp from "@/path"
  const importRegex = new RegExp(
    `import\\s+${escapeRegex(pascalName)}\\s+from\\s+['"]([^'"]+)['"]`,
    'm'
  );
  const match = text.match(importRegex);
  if (match) {
    return match[1];
  }

  // Also handle: import { MyComp } from '...'  (named exports, less common for SFCs)
  const namedImportRegex = new RegExp(
    `import\\s+\\{[^}]*\\b${escapeRegex(pascalName)}\\b[^}]*\\}\\s+from\\s+['"]([^'"]+)['"]`,
    'm'
  );
  const namedMatch = text.match(namedImportRegex);
  if (namedMatch) {
    return namedMatch[1];
  }

  return null;
}

/**
 * Resolves an import specifier to an absolute file path.
 * Handles relative paths and tries common extensions.
 */
function resolveImportPath(
  importPath: string,
  docDir: string
): string | null {
  // Handle alias paths like @/ — resolve relative to workspace root
  let basePath: string;

  if (importPath.startsWith('@/') || importPath.startsWith('~/')) {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
      return null;
    }
    const root = workspaceFolders[0].uri.fsPath;
    basePath = path.join(root, 'src', importPath.slice(2));
  } else if (importPath.startsWith('.')) {
    basePath = path.resolve(docDir, importPath);
  } else {
    // node_modules or absolute — skip
    return null;
  }

  return tryResolveFile(basePath);
}

/**
 * Tries to find a file, appending common extensions if necessary.
 */
function tryResolveFile(basePath: string): string | null {
  // If the path already has a known extension
  if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) {
    return basePath;
  }

  const extensions = ['.vue', '.ts', '.tsx', '.js', '.jsx', '/index.vue', '/index.ts', '/index.js'];
  for (const ext of extensions) {
    const candidate = basePath + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  return null;
}

/**
 * Convention-based fallback: looks for ComponentName.vue in common locations.
 */
async function findComponentByConvention(
  pascalName: string,
  docDir: string
): Promise<string | null> {
  // Try the same directory
  const sameDir = path.join(docDir, `${pascalName}.vue`);
  if (fs.existsSync(sameDir)) {
    return sameDir;
  }

  // Try common component directories relative to workspace root
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders) {
    return null;
  }

  const root = workspaceFolders[0].uri.fsPath;
  const commonDirs = [
    'src/components',
    'src/components/common',
    'src/components/shared',
    'components',
  ];

  for (const dir of commonDirs) {
    const candidate = path.join(root, dir, `${pascalName}.vue`);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // Try VS Code workspace search as last resort
  const results = await vscode.workspace.findFiles(
    `**/${pascalName}.vue`,
    '**/node_modules/**',
    1
  );
  if (results.length > 0) {
    return results[0].fsPath;
  }

  return null;
}

// ──────── Helpers ────────

function kebabToPascal(str: string): string {
  if (!str.includes('-')) {
    return str;
  }
  return str
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
