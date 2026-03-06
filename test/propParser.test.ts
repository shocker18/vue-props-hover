import { describe, it, expect } from 'vitest';
import { parseProps } from '../src/propParser';
import * as path from 'path';

function fixture(name: string): string {
  return path.resolve(__dirname, 'fixtures', name);
}

function findProp(props: any[], name: string) {
  return props.find((p) => p.name === name);
}

// ─────────────────────────────────────────────────
// Test-Suite 1: Type-based defineProps<{ ... }>()
// ─────────────────────────────────────────────────
describe('Type-based defineProps', () => {

  it('should parse all 3 props', async () => {
    const props = await parseProps(fixture('TypeBased.vue'));
    expect(props).toHaveLength(3);
  });

  it('should detect required props (no ? = required)', async () => {
    const props = await parseProps(fixture('TypeBased.vue'));

    const title = findProp(props, 'title');
    expect(title.required).toBe(true);

    const isActive = findProp(props, 'isActive');
    expect(isActive.required).toBe(true);
  });

  it('should detect optional props (? = optional)', async () => {
    const props = await parseProps(fixture('TypeBased.vue'));

    const count = findProp(props, 'count');
    expect(count.required).toBe(false);
  });

  it('should extract correct types', async () => {
    const props = await parseProps(fixture('TypeBased.vue'));

    expect(findProp(props, 'title').type).toBe('string');
    expect(findProp(props, 'count').type).toBe('number');
    expect(findProp(props, 'isActive').type).toBe('boolean');
  });
});

// ─────────────────────────────────────────────────
// Test-Suite 2: Vue 3.5+ Destructuring mit Defaults
// ─────────────────────────────────────────────────
describe('Destructured defineProps with defaults', () => {

  it('should parse all 4 props', async () => {
    const props = await parseProps(fixture('Destructured.vue'));
    expect(props).toHaveLength(4);
  });

  it('should extract string defaults', async () => {
    const props = await parseProps(fixture('Destructured.vue'));
    const title = findProp(props, 'title');
    expect(title.default).toBe("'Untitled'");
  });

  it('should extract number defaults', async () => {
    const props = await parseProps(fixture('Destructured.vue'));
    const count = findProp(props, 'count');
    expect(count.default).toBe('10');
  });

  it('should extract array defaults (unwrapped from parens)', async () => {
    const props = await parseProps(fixture('Destructured.vue'));
    const tags = findProp(props, 'tags');
    expect(tags.default).toBe("['vue', 'typescript']");
  });

  it('should have no default for props without destructuring default', async () => {
    const props = await parseProps(fixture('Destructured.vue'));
    const isActive = findProp(props, 'isActive');
    expect(isActive.default).toBeNull();
  });
});

// ─────────────────────────────────────────────────
// Test-Suite 3: withDefaults(defineProps<...>(), {})
// ─────────────────────────────────────────────────
describe('withDefaults', () => {
  it('should parse all 2 props', async () => {
    const props = await parseProps(fixture('WithDefaults.vue'));
    expect(props).toHaveLength(2);
  });

  it('should extract defaults from withDefaults object', async () => {
    const props = await parseProps(fixture('WithDefaults.vue'));

    expect(findProp(props, 'title').default).toBe("'Hello'");
    expect(findProp(props, 'count').default).toBe('42');
  });

  it('should mark both props as optional', async () => {
    const props = await parseProps(fixture('WithDefaults.vue'));

    expect(findProp(props, 'title').required).toBe(false);
    expect(findProp(props, 'count').required).toBe(false);
  });
});

// ─────────────────────────────────────────────────
// Test-Suite 4: Runtime defineProps({ ... })
// ─────────────────────────────────────────────────
describe('Runtime defineProps', () => {

  it('should parse all 3 props', async () => {
    const props = await parseProps(fixture('Runtime.vue'));
    expect(props).toHaveLength(3);
  });

  it('should detect required from runtime object', async () => {
    const props = await parseProps(fixture('Runtime.vue'));

    const title = findProp(props, 'title');
    expect(title.required).toBe(true);
  });

  it('should extract type constructors', async () => {
    const props = await parseProps(fixture('Runtime.vue'));

    expect(findProp(props, 'title').type).toBe('String');
    expect(findProp(props, 'count').type).toBe('Number');
  });

  it('should extract defaults from runtime objects', async () => {
    const props = await parseProps(fixture('Runtime.vue'));
    const title = findProp(props, 'title');
    expect(title.default).toBe("'Hello'");
  });
});

// ─────────────────────────────────────────────────
// Test-Suite 5: Options API
// ─────────────────────────────────────────────────
describe('Options API props', () => {
  it('should parse all 2 props', async () => {
    const props = await parseProps(fixture('OptionsApi.vue'));
    expect(props).toHaveLength(2);
  });

  it('should detect required and defaults', async () => {
    const props = await parseProps(fixture('OptionsApi.vue'));

    const title = findProp(props, 'title');
    expect(title.required).toBe(true);
    expect(title.type).toBe('String');

    const count = findProp(props, 'count');
    expect(count.required).toBe(false);
    expect(count.default).toBe('0');
  });
});

// ─────────────────────────────────────────────────
// Test-Suite 6: No Props
// ─────────────────────────────────────────────────
describe('No props', () => {
  it('should return empty array when no props defined', async () => {
    const props = await parseProps(fixture('NoProps.vue'));
    expect(props).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────
// Test-Suite 7: Interface-based
// ─────────────────────────────────────────────────
describe('Interface-based defineProps', () => {

  it('should resolve local interface and parse props', async () => {
    const props = await parseProps(fixture('InterfaceProps.vue'));
    expect(props).toHaveLength(2);
  });

  it('should extract correct types from interface', async () => {
    const props = await parseProps(fixture('InterfaceProps.vue'));

    expect(findProp(props, 'title').type).toBe('string');
    expect(findProp(props, 'title').required).toBe(true);

    expect(findProp(props, 'subtitle').type).toBe('string');
    expect(findProp(props, 'subtitle').required).toBe(false);
  });
});
