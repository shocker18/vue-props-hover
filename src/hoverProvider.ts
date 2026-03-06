import * as vscode from 'vscode';
import { resolveComponentFile } from './componentResolver';
import { parseProps, PropInfo } from './propParser';
import { formatPropsHover, formatPropAttrHover } from './hoverFormatter';

export class VuePropsHoverProvider implements vscode.HoverProvider {
  async provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    _token: vscode.CancellationToken
  ): Promise<vscode.Hover | null> {
    const line = document.lineAt(position.line).text;

    // 1. Check if cursor is on a component tag name → show all props
    const tagMatch = this.getComponentTagAtPosition(line, position.character);
    if (tagMatch) {
      return this.handleTagHover(document, position, tagMatch);
    }

    // 2. Check if cursor is on an attribute of a component → show prop info or warning
    const attrMatch = this.getAttributeAtPosition(document, position);
    if (attrMatch) {
      return this.handleAttrHover(document, position, attrMatch);
    }

    return null;
  }

  private async handleTagHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    tagMatch: { name: string; start: number; end: number }
  ): Promise<vscode.Hover | null> {
    const componentName = tagMatch.name;

    const componentFilePath = await resolveComponentFile(document, componentName);
    if (!componentFilePath) {
      return null;
    }

    const props = await parseProps(componentFilePath);
    if (!props || props.length === 0) {
      return new vscode.Hover(
        new vscode.MarkdownString(`**${componentName}** — keine Props definiert`)
      );
    }

    const markdown = formatPropsHover(componentName, props);
    const range = new vscode.Range(
      position.line, tagMatch.start,
      position.line, tagMatch.end
    );

    return new vscode.Hover(markdown, range);
  }

  private async handleAttrHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    attrMatch: { attrName: string; componentName: string; start: number; end: number }
  ): Promise<vscode.Hover | null> {
    const componentFilePath = await resolveComponentFile(document, attrMatch.componentName);
    if (!componentFilePath) {
      return null;
    }

    const props = await parseProps(componentFilePath);

    // Normalize attr name: kebab-case → camelCase (e.g. my-prop → myProp)
    const camelAttr = kebabToCamel(attrMatch.attrName);

    // Also handle v-bind shorthand (:prop) — attrName already stripped of ':'
    const matchedProp = props.find(
      (p) => p.name === attrMatch.attrName || p.name === camelAttr
    );

    const markdown = formatPropAttrHover(
      attrMatch.componentName,
      attrMatch.attrName,
      matchedProp ?? null,
      props
    );

    const range = new vscode.Range(
      position.line, attrMatch.start,
      position.line, attrMatch.end
    );

    return new vscode.Hover(markdown, range);
  }

  /**
   * Extracts the component name from a tag at the given cursor position.
   */
  private getComponentTagAtPosition(
    line: string,
    charPos: number
  ): { name: string; start: number; end: number } | null {
    const tagRegex = /<\/?([A-Z][A-Za-z0-9]*(?:-[a-z][a-z0-9]*)*)/g;

    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(line)) !== null) {
      const fullMatchStart = match.index;
      const prefix = match[0].startsWith('</') ? 2 : 1;
      const nameStart = fullMatchStart + prefix;
      const nameEnd = nameStart + match[1].length;

      if (charPos >= fullMatchStart && charPos <= nameEnd) {
        const name = match[1];
        if (this.isPascalCase(name) || name.includes('-')) {
          return { name, start: nameStart, end: nameEnd };
        }
      }
    }

    return null;
  }

  /**
   * Checks if the cursor is on an attribute within a component tag.
   * Scans backwards to find the owning component tag.
   */
  private getAttributeAtPosition(
    document: vscode.TextDocument,
    position: vscode.Position
  ): { attrName: string; componentName: string; start: number; end: number } | null {
    const line = document.lineAt(position.line).text;
    const charPos = position.character;

    // Find the attribute name at the cursor position
    // Matches: prop-name, :prop-name, v-bind:prop, @event (we skip events)
    const attrRegex = /(?::|v-bind:)?([a-zA-Z_][\w-]*)/g;

    let attrMatch: RegExpExecArray | null;
    let foundAttr: { raw: string; name: string; start: number; end: number } | null = null;

    while ((attrMatch = attrRegex.exec(line)) !== null) {
      const start = attrMatch.index;
      const end = start + attrMatch[0].length;

      if (charPos >= start && charPos <= end) {
        const raw = attrMatch[0];
        // Skip Vue directives (v-if, v-for, etc.) and events (@click)
        if (raw.startsWith('v-') && !raw.startsWith('v-bind:')) continue;
        if (raw.startsWith('@')) continue;

        // Strip the : or v-bind: prefix to get the prop name
        let propName = attrMatch[1];
        if (raw.startsWith('v-bind:')) {
          propName = raw.slice(7);
        }

        foundAttr = { raw, name: propName, start, end };
        break;
      }
    }

    if (!foundAttr) {
      return null;
    }

    // Now find the owning component tag — scan backwards from current line
    const componentName = this.findParentComponentTag(document, position.line);
    if (!componentName) {
      return null;
    }

    return {
      attrName: foundAttr.name,
      componentName,
      start: foundAttr.start,
      end: foundAttr.end,
    };
  }

  /**
   * Scans backwards from the given line to find the opening component tag.
   */
  private findParentComponentTag(
    document: vscode.TextDocument,
    startLine: number
  ): string | null {
    // Search up to 20 lines back for an opening component tag
    const searchStart = Math.max(0, startLine - 20);

    for (let i = startLine; i >= searchStart; i--) {
      const lineText = document.lineAt(i).text;
      // Match opening tag: <ComponentName
      const tagMatch = lineText.match(/<([A-Z][A-Za-z0-9]*(?:-[a-z][a-z0-9]*)*)/);
      if (tagMatch) {
        const name = tagMatch[1];
        if (this.isPascalCase(name) || name.includes('-')) {
          return name;
        }
      }
    }

    return null;
  }

  private isPascalCase(str: string): boolean {
    return /^[A-Z][a-zA-Z0-9]+$/.test(str);
  }
}

function kebabToCamel(str: string): string {
  return str.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}
