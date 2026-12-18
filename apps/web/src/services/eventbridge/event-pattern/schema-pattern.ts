import { AWS_EVENTS_REGISTRY, type SchemaDetail } from '../schema-registry/schema-types';
import { detailTypeOf, schemaEventName, schemaSource } from './aws-event-samples';
import type { SchemaCondition } from './event-pattern-draft';

/** A property that a pattern can match, such as detail.customer.id of the type string. */
export interface SchemaProperty {
  path: string;
  type: string;
}

interface ModelSchema {
  $ref?: string;
  type?: string;
  properties?: Record<string, ModelSchema>;
  items?: ModelSchema;
}

interface ModelDocument {
  info?: { title?: string };
  components?: { schemas?: Record<string, ModelSchema> };
}

const JSON_INDENT = 2;
// Recursive schemas would otherwise never end
const MAX_DEPTH = 8;
const REF_PREFIX = '#/components/schemas/';
const DETAIL = 'detail';
const PATH_SEPARATOR = '.';
const ENVELOPE_PROPERTIES: SchemaProperty[] = [
  { path: 'source', type: 'string' },
  { path: 'detail-type', type: 'string' },
  { path: 'account', type: 'string' },
  { path: 'region', type: 'string' },
];

function parseDocument(content: string): ModelDocument {
  try {
    return JSON.parse(content) as ModelDocument;
  } catch {
    return {};
  }
}

function resolve(
  schema: ModelSchema | undefined,
  components: Record<string, ModelSchema>,
): ModelSchema | undefined {
  if (!schema?.$ref?.startsWith(REF_PREFIX)) return schema;
  return components[schema.$ref.slice(REF_PREFIX.length)];
}

/**
 * The model of the detail. A discovered schema wraps it in an event with a detail property; an
 * AWS event schema names it after the event; other schemas name it in their title.
 */
function detailModel(schema: SchemaDetail, document: ModelDocument): ModelSchema | undefined {
  const components = document.components?.schemas ?? {};
  const envelope = Object.values(components).find((model) => model.properties?.[DETAIL]);
  if (envelope) return resolve(envelope.properties?.[DETAIL], components);
  const title = document.info?.title ?? '';
  return (
    components[schemaEventName(schema.name)] ?? components[title] ?? Object.values(components)[0]
  );
}

function leafProperties(
  model: ModelSchema | undefined,
  components: Record<string, ModelSchema>,
  path: string,
  depth: number,
): SchemaProperty[] {
  const schema = resolve(model, components);
  if (!schema || depth > MAX_DEPTH) return [];
  if (schema.properties && Object.keys(schema.properties).length > 0) {
    return Object.entries(schema.properties).flatMap(([name, property]) =>
      leafProperties(property, components, `${path}${PATH_SEPARATOR}${name}`, depth + 1),
    );
  }
  // A pattern on an array matches any of its elements, so the elements' type is what counts
  const valueType =
    schema.type === 'array' ? (resolve(schema.items, components)?.type ?? 'string') : schema.type;
  return [{ path, type: valueType ?? 'string' }];
}

/** The envelope fields and every leaf of the detail, for the property selects. */
export function schemaProperties(schema: SchemaDetail): SchemaProperty[] {
  const document = parseDocument(schema.content);
  const components = document.components?.schemas ?? {};
  return [
    ...ENVELOPE_PROPERTIES,
    ...leafProperties(detailModel(schema, document), components, DETAIL, 0),
  ];
}

/** An AWS event schema starts with the source and the detail type that it describes. */
export function defaultConditions(schema: SchemaDetail): SchemaCondition[] {
  if (schema.registryName !== AWS_EVENTS_REGISTRY) return [];
  return [
    { property: 'source', value: schemaSource(schema.name) },
    { property: 'detail-type', value: detailTypeOf(schema) },
  ];
}

function typedValue(value: string, type: string | undefined): string | number | boolean {
  const trimmed = value.trim();
  if (
    (type === 'number' || type === 'integer') &&
    trimmed !== '' &&
    !Number.isNaN(Number(trimmed))
  ) {
    return Number(trimmed);
  }
  if (type === 'boolean' && (trimmed === 'true' || trimmed === 'false')) return trimmed === 'true';
  return value;
}

type PatternNode = { [key: string]: PatternNode | Array<string | number | boolean> };

/** Each condition matches its value at its path; conditions on one property are alternatives. */
export function buildSchemaPattern(
  conditions: SchemaCondition[],
  properties: SchemaProperty[],
): string {
  const pattern: PatternNode = {};
  for (const { property, value } of conditions) {
    if (!property || value.trim() === '') continue;
    const type = properties.find(({ path }) => path === property)?.type;
    const keys = property.split(PATH_SEPARATOR);
    const leafKey = keys.pop() ?? property;
    let node = pattern;
    for (const key of keys) {
      const child = node[key];
      if (!child || Array.isArray(child)) node[key] = {};
      node = node[key] as PatternNode;
    }
    const values = node[leafKey];
    node[leafKey] = [...(Array.isArray(values) ? values : []), typedValue(value, type)];
  }
  return JSON.stringify(pattern, null, JSON_INDENT);
}
