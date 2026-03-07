import * as fs from 'fs';
import { parse as parseSFC, compileScript, SFCDescriptor } from '@vue/compiler-sfc';
import { getCachedProps, setCachedProps } from './cache';

export interface PropInfo {
  name: string;
  type: string;
  required: boolean;
  default: string | null;
  description: string | null;
}

/**
 * Parses a Vue SFC file and extracts prop definitions.
 * Results are cached and invalidated when files change.
 */
export async function parseProps(filePath: string): Promise<PropInfo[]> {
  // Check cache first
  const stat = fs.statSync(filePath);
  const mtime = stat.mtimeMs;
  const cached = getCachedProps(filePath, mtime);
  if (cached) {
    return cached;
  }

  const source = fs.readFileSync(filePath, 'utf-8');
  const { descriptor } = parseSFC(source, { filename: filePath });

  // Try <script setup> first, then fallback to <script>
  const scriptContent = getScriptContent(descriptor);
  if (!scriptContent) {
    return [];
  }

  // Strategy 1: Type-based defineProps<{ ... }>() — parse from source directly
  const typeBasedProps = parseTypeBasedDefineProps(scriptContent);
  if (typeBasedProps.length > 0) {
    setCachedProps(filePath, mtime, typeBasedProps);
    return typeBasedProps;
  }

  // Strategy 2: Use @vue/compiler-sfc to compile and extract props from generated code
  const compiledProps = tryCompileScriptProps(descriptor, filePath, source);
  if (compiledProps && compiledProps.length > 0) {
    setCachedProps(filePath, mtime, compiledProps);
    return compiledProps;
  }

  // Strategy 3: Regex-based extraction for runtime defineProps({ ... })
  const runtimeProps = parseRuntimeDefineProps(scriptContent);
  if (runtimeProps.length > 0) {
    setCachedProps(filePath, mtime, runtimeProps);
    return runtimeProps;
  }

  // Strategy 4: Options API props
  const optionsProps = parseOptionsApiProps(scriptContent);
  if (optionsProps.length > 0) {
    setCachedProps(filePath, mtime, optionsProps);
    return optionsProps;
  }

  setCachedProps(filePath, mtime, []);
  return [];
}

// ──────── Strategy 1: Type-based defineProps<{ ... }>() ────────

function parseTypeBasedDefineProps(script: string): PropInfo[] {
  // Match: defineProps<{ ... }>()  or  withDefaults(defineProps<{ ... }>(), { ... })
  // Also handles: const { prop = default } = defineProps<{ ... }>()  (Vue 3.5+)

  let defaults: Record<string, string> = {};
  let typeBody: string | null = null;

  // Pattern A: withDefaults(defineProps<{ ... }>(), { ... })
  const withDefaultsMatch = script.match(
    /withDefaults\s*\(\s*defineProps\s*<([\s\S]*?)>\s*\(\s*\)\s*,\s*(\{[\s\S]*?\})\s*\)/
  );

  if (withDefaultsMatch) {
    typeBody = withDefaultsMatch[1].trim();
    defaults = parseDefaultsObject(withDefaultsMatch[2]);
  } else {
    // Pattern B: const { prop = default, ... } = defineProps<{ ... }>()  (Vue 3.5+)
    const destructureMatch = script.match(
      /(?:const|let)\s+(\{[\s\S]*?\})\s*=\s*defineProps\s*<([\s\S]*?)>\s*\(\s*\)/
    );

    if (destructureMatch) {
      defaults = parseDestructuringDefaults(destructureMatch[1]);
      typeBody = destructureMatch[2].trim();
    } else {
      // Pattern C: Plain defineProps<{ ... }>()
      const definePropsMatch = script.match(
        /defineProps\s*<([\s\S]*?)>\s*\(\s*\)/
      );
      if (definePropsMatch) {
        typeBody = definePropsMatch[1].trim();
      }
    }
  }

  if (!typeBody) {
    return [];
  }

  // Check if it's an inline object type { ... } or a reference to an interface
  if (typeBody.startsWith('{')) {
    return parseTypeFields(typeBody, defaults);
  }

  // It's a reference like defineProps<MyProps>() — try to find the interface in the script
  const interfaceName = typeBody.trim();
  const interfaceMatch = script.match(
    new RegExp(`(?:interface|type)\\s+${escapeRegex(interfaceName)}\\s*(?:=\\s*)?\\{([\\s\\S]*?)\\}`)
  );
  if (interfaceMatch) {
    return parseTypeFields(`{${interfaceMatch[1]}}`, defaults);
  }

  return [];
}

/**
 * Parses TypeScript type fields like:
 * { msg: string; count?: number; items: string[] }
 */
function parseTypeFields(
  typeBody: string,
  defaults: Record<string, string>
): PropInfo[] {
  const props: PropInfo[] = [];

  // Remove outer braces
  const inner = typeBody.slice(1, -1).trim();
  if (!inner) return [];

  // Split by semicolons or newlines at the top level
  const lines = splitTypeFields(inner);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/*')) {
      continue;
    }

    // Match: propName?: Type  or  propName: Type
    const fieldMatch = trimmed.match(
      /^(\w+)\s*(\?)?\s*:\s*([\s\S]+?)$/
    );
    if (fieldMatch) {
      const name = fieldMatch[1];
      const optional = fieldMatch[2] === '?';
      let type = fieldMatch[3].trim();

      // Remove trailing semicolons or commas
      type = type.replace(/[;,]\s*$/, '').trim();

      props.push({
        name,
        type,
        required: !optional,
        default: defaults[name] ?? null,
        description: null,
      });
    }
  }

  return props;
}

/**
 * Splits type fields by ; or newline, respecting nested generics < > and { }.
 */
function splitTypeFields(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';

  for (const char of str) {
    if (char === '<' || char === '{' || char === '(' || char === '[') {
      depth++;
    } else if (char === '>' || char === '}' || char === ')' || char === ']') {
      depth--;
    }

    if ((char === ';' || char === '\n') && depth === 0) {
      if (current.trim()) {
        parts.push(current);
      }
      current = '';
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    parts.push(current);
  }

  return parts;
}

/**
 * Parses the defaults object from withDefaults(defineProps<...>(), { key: value })
 */
function parseDefaultsObject(objStr: string): Record<string, string> {
  const defaults: Record<string, string> = {};
  const inner = objStr.slice(1, -1).trim();
  const entries = splitTopLevel(inner);

  for (const entry of entries) {
    const match = entry.trim().match(/^(\w+)\s*:\s*([\s\S]+)$/);
    if (match) {
      defaults[match[1]] = match[2].trim().replace(/,\s*$/, '');
    }
  }

  return defaults;
}

/**
 * Parses defaults from Vue 3.5+ destructuring pattern:
 * const { title = 'Untitled', maxItems = 10 } = defineProps<...>()
 */
function parseDestructuringDefaults(destructureStr: string): Record<string, string> {
  const defaults: Record<string, string> = {};

  // Remove outer braces
  const inner = destructureStr.slice(1, -1).trim();

  // Split by top-level commas
  const entries = splitTopLevel(inner);

  for (const entry of entries) {
    const trimmed = entry.trim();

    // Match: propName = defaultValue (with support for complex expressions)
    const match = trimmed.match(/^(\w+)\s*=\s*([\s\S]+)$/);
    if (match) {
      let value = match[2].trim().replace(/,\s*$/, '');
      // Remove outer parens if wrapped: ({ ... }) → { ... }
      if (value.startsWith('(') && value.endsWith(')')) {
        value = value.slice(1, -1).trim();
      }
      defaults[match[1]] = value;
    }
    // propName without default — skip, no default to record
  }

  return defaults;
}

// ──────── Strategy 2: Compiler-based ────────

function tryCompileScriptProps(
  descriptor: SFCDescriptor,
  filePath: string,
  source: string
): PropInfo[] | null {
  try {
    if (!descriptor.scriptSetup && !descriptor.script) {
      return null;
    }

    const compiled: any = compileScript(descriptor, {
      id: filePath,
      fs: {
        fileExists: (f: string) => fs.existsSync(f),
        readFile: (f: string) => fs.readFileSync(f, 'utf-8'),
      },
    });

    const props: PropInfo[] = [];

    // Check if there are type-declared props (from defineProps<T>())
    if (compiled.props) {
      for (const [name, prop] of Object.entries(compiled.props)) {
        const p = prop as any;
        props.push({
          name,
          type: extractTypeFromProp(p),
          required: p.required ?? false,
          default: extractDefaultFromProp(p),
          description: null,
        });
      }
    }

    return props.length > 0 ? props : null;
  } catch {
    return null;
  }
}

function extractTypeFromProp(prop: any): string {
  if (prop.type) {
    if (Array.isArray(prop.type)) {
      return prop.type.map((t: any) => (typeof t === 'string' ? t : t?.name ?? 'unknown')).join(' | ');
    }
    if (typeof prop.type === 'string') {
      return prop.type;
    }
    // Could be constructor references like String, Number
    return prop.type.name ?? 'unknown';
  }
  return 'any';
}

function extractDefaultFromProp(prop: any): string | null {
  if (prop.default !== undefined) {
    if (typeof prop.default === 'function') {
      return '() => ...';
    }
    return JSON.stringify(prop.default);
  }
  return null;
}

// ──────── Strategy 2: Runtime defineProps ────────

function parseRuntimeDefineProps(script: string): PropInfo[] {
  // Match defineProps({ ... }) — capturing the object literal
  const definePropsMatch = script.match(
    /defineProps\(\s*(\{[\s\S]*?\})\s*\)/
  );
  if (!definePropsMatch) {
    return [];
  }

  return parsePropsObject(definePropsMatch[1]);
}

// ──────── Strategy 3: Options API ────────

function parseOptionsApiProps(script: string): PropInfo[] {
  // Find "props:" and then extract the balanced { ... } block after it
  const propsKeyword = script.match(/props\s*:\s*\{/);
  if (!propsKeyword || propsKeyword.index === undefined) {
    return [];
  }

  // Start at the opening brace
  const start = propsKeyword.index + propsKeyword[0].length - 1;
  const block = extractBalancedBraces(script, start);
  if (!block) {
    return [];
  }

  return parsePropsObject(block);
}

/**
 * Extracts a balanced { ... } block from a string, starting at the opening brace.
 * Handles nested braces correctly.
 */
function extractBalancedBraces(str: string, start: number): string | null {
  if (str[start] !== '{') return null;

  let depth = 0;
  for (let i = start; i < str.length; i++) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}') depth--;

    if (depth === 0) {
      return str.slice(start, i + 1);
    }
  }
  return null;
}

// ──────── Shared object parser ────────

/**
 * Parses a props object literal string like:
 * {
 *   title: { type: String, required: true, default: 'Hello' },
 *   count: Number,
 *   items: { type: Array as PropType<Item[]>, default: () => [] }
 * }
 */
function parsePropsObject(objStr: string): PropInfo[] {
  const props: PropInfo[] = [];

  // Remove outer braces
  const inner = objStr.slice(1, -1).trim();

  // Split by top-level commas (not inside nested braces)
  const entries = splitTopLevel(inner);

  for (const entry of entries) {
    const trimmed = entry.trim();
    if (!trimmed) continue;

    // Match: propName: TypeConstructor  (shorthand)
    const shorthandMatch = trimmed.match(
      /^(\w+)\s*:\s*([A-Z]\w+(?:\s+as\s+\w+(?:<[^>]+>)?)?)\s*$/
    );
    if (shorthandMatch) {
      props.push({
        name: shorthandMatch[1],
        type: shorthandMatch[2].replace(/\s+as\s+PropType<(.+)>/, '$1'),
        required: false,
        default: null,
        description: null,
      });
      continue;
    }

    // Match: propName: [Type1, Type2]  (shorthand array)
    const arrayShorthandMatch = trimmed.match(
      /^(\w+)\s*:\s*\[([^\]]+)\]\s*$/
    );
    if (arrayShorthandMatch) {
      const types = arrayShorthandMatch[2]
        .split(',')
        .map((t) => t.trim())
        .join(' | ');
      props.push({
        name: arrayShorthandMatch[1],
        type: types,
        required: false,
        default: null,
        description: null,
      });
      continue;
    }

    // Match: propName: { type: ..., required: ..., default: ... }
    const fullMatch = trimmed.match(/^(\w+)\s*:\s*\{([\s\S]*)\}$/);
    if (fullMatch) {
      const name = fullMatch[1];
      const body = fullMatch[2];

      const type = extractField(body, 'type') ?? 'any';
      const required = extractField(body, 'required') === 'true';
      const def = extractField(body, 'default');

      props.push({
        name,
        type: cleanType(type),
        required,
        default: def,
        description: null,
      });
      continue;
    }

    // Last resort: just capture the name
    const nameOnly = trimmed.match(/^(\w+)/);
    if (nameOnly) {
      props.push({
        name: nameOnly[1],
        type: 'any',
        required: false,
        default: null,
        description: null,
      });
    }
  }

  return props;
}

/**
 * Splits a string by commas that are not nested inside { } or [ ].
 */
function splitTopLevel(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';

  for (const char of str) {
    if (char === '{' || char === '[' || char === '(') {
      depth++;
    } else if (char === '}' || char === ']' || char === ')') {
      depth--;
    }

    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    parts.push(current);
  }

  return parts;
}

function extractField(body: string, field: string): string | null {
  const regex = new RegExp(`${field}\\s*:\\s*([^,}]+)`);
  const match = body.match(regex);
  if (match) {
    return match[1].trim();
  }
  return null;
}

function cleanType(type: string): string {
  // Remove `as PropType<...>` wrapper
  const propTypeMatch = type.match(/\w+\s+as\s+PropType<(.+)>/);
  if (propTypeMatch) {
    return propTypeMatch[1];
  }
  // Handle array types like [String, Number]
  if (type.startsWith('[') && type.endsWith(']')) {
    return type
      .slice(1, -1)
      .split(',')
      .map((t) => t.trim())
      .join(' | ');
  }
  return type;
}

// ──────── Script content extractor ────────

function getScriptContent(descriptor: SFCDescriptor): string | null {
  if (descriptor.scriptSetup) {
    return descriptor.scriptSetup.content;
  }
  if (descriptor.script) {
    return descriptor.script.content;
  }
  return null;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
