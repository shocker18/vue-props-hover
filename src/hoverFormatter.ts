import * as vscode from 'vscode';
import { PropInfo } from './propParser';

/**
 * Formats an array of PropInfo as a clean icon-list hover tooltip.
 */
export function formatPropsHover(
  componentName: string,
  props: PropInfo[]
): vscode.MarkdownString {
  const md = new vscode.MarkdownString();
  md.isTrusted = true;
  md.supportHtml = true;

  const reqCount = props.filter((p) => p.required).length;
  const optCount = props.length - reqCount;

  md.appendMarkdown(
    `**${componentName}** — ${props.length} props`
    + (reqCount > 0 ? ` (${reqCount} required, ${optCount} optional)` : '')
    + `\n\n`
  );

  for (const prop of props) {
    const icon = prop.required ? '🔹' : '🔸';
    const req = prop.required ? ' *(required)*' : '';
    const def = prop.default !== null
      ? ` \`= ${truncate(prop.default, 45)}\``
      : '';

    md.appendMarkdown(
      `${icon} \`${prop.name}\`: \`${prop.type}\`${def}${req}\n\n`
    );
  }

  return md;
}

function truncate(str: string, max: number): string {
  return str.length > max ? str.slice(0, max - 3) + '...' : str;
}

/**
 * Formats a hover for a specific attribute on a component.
 * Shows prop details if it exists, or a warning if it doesn't.
 */
export function formatPropAttrHover(
  componentName: string,
  attrName: string,
  prop: PropInfo | null,
  allProps: PropInfo[]
): vscode.MarkdownString {
  const md = new vscode.MarkdownString();
  md.isTrusted = true;
  md.supportHtml = true;

  if (prop) {
    // Prop exists — show its details
    const icon = prop.required ? '🔹' : '🔸';
    const req = prop.required ? 'required' : 'optional';

    md.appendMarkdown(
      `${icon} **${componentName}** → \`${prop.name}\` *(${req})*`
    );
  } else {
    // Prop does NOT exist — show warning + suggest similar props
    md.appendMarkdown(
      `⚠️ **\`${attrName}\`** is not a prop of **${componentName}**\n\n`
    );

    if (allProps.length > 0) {
      // Find similar prop names (simple fuzzy: starts with same letters or close edit distance)
      const suggestions = allProps
        .filter((p) => {
          const a = attrName.toLowerCase();
          const b = p.name.toLowerCase();
          return b.startsWith(a.slice(0, 2)) || a.startsWith(b.slice(0, 2)) || levenshtein(a, b) <= 3;
        })
        .slice(0, 3);

      if (suggestions.length > 0) {
        md.appendMarkdown(`Did you mean: ${suggestions.map((p) => `\`${p.name}\``).join(', ')}?\n\n`);
      }

      md.appendMarkdown(`Available props: ${allProps.map((p) => `\`${p.name}\``).join(', ')}`);
    } else {
      md.appendMarkdown(`This component has no props defined.`);
    }
  }

  return md;
}

/**
 * Simple Levenshtein distance for fuzzy matching.
 */
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }

  return dp[m][n];
}
