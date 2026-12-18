import type { SampleEventContext } from '../rule-wizard/rule-wizard-model';
import type { SchemaDetail } from '../schema-registry/schema-types';

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

interface OpenApiSchema {
  $ref?: string;
  type?: string;
  format?: string;
  enum?: JsonValue[];
  properties?: Record<string, OpenApiSchema>;
  items?: OpenApiSchema;
}

interface OpenApiDocument {
  info?: { title?: string };
  components?: { schemas?: Record<string, OpenApiSchema> };
}

const JSON_INDENT = 2;
// Recursive schemas would otherwise never end
const MAX_EXAMPLE_DEPTH = 8;
const REF_PREFIX = '#/components/schemas/';
const EXAMPLE_TIME = '2026-01-01T00:00:00Z';
const SEPARATOR = '@';

/** "aws.ec2@EC2InstanceStateChangeNotification" is published by "aws.ec2". */
export function schemaSource(schemaName: string): string {
  const index = schemaName.indexOf(SEPARATOR);
  return index === -1 ? schemaName : schemaName.slice(0, index);
}

/** "aws.ec2@EC2InstanceStateChangeNotification" describes "EC2InstanceStateChangeNotification". */
export function schemaEventName(schemaName: string): string {
  const index = schemaName.indexOf(SEPARATOR);
  return index === -1 ? schemaName : schemaName.slice(index + 1);
}

function parseDocument(content: string): OpenApiDocument {
  try {
    return JSON.parse(content) as OpenApiDocument;
  } catch {
    return {};
  }
}

/**
 * The detail type of the events: the title of an AWS event schema reads
 * "<detail type> published by <source>".
 */
export function detailTypeOf(schema: SchemaDetail): string {
  const source = schemaSource(schema.name);
  const title = parseDocument(schema.content).info?.title ?? '';
  const suffix = ` published by ${source}`;
  return title.endsWith(suffix) ? title.slice(0, -suffix.length) : schemaEventName(schema.name);
}

function exampleOf(
  schema: OpenApiSchema | undefined,
  components: Record<string, OpenApiSchema>,
  depth: number,
): JsonValue {
  if (!schema || depth > MAX_EXAMPLE_DEPTH) return null;
  if (schema.$ref?.startsWith(REF_PREFIX)) {
    return exampleOf(components[schema.$ref.slice(REF_PREFIX.length)], components, depth + 1);
  }
  if (schema.enum && schema.enum.length > 0) return schema.enum[0] ?? null;
  switch (schema.type) {
    case 'string':
      return schema.format === 'date-time' ? EXAMPLE_TIME : 'string';
    case 'integer':
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'array':
      return [exampleOf(schema.items, components, depth + 1)];
    default:
      return Object.fromEntries(
        Object.entries(schema.properties ?? {}).map(([key, property]) => [
          key,
          exampleOf(property, components, depth + 1),
        ]),
      );
  }
}

/** A detail with a placeholder value of the right type for each property of the schema. */
export function buildExampleDetail(schema: SchemaDetail): JsonValue {
  const components = parseDocument(schema.content).components?.schemas ?? {};
  return exampleOf(components[schemaEventName(schema.name)], components, 0);
}

/** A sample event of an AWS event schema, in the envelope that EventBridge adds. */
export function buildAwsSampleEvent(schema: SchemaDetail, envelope: SampleEventContext): string {
  return JSON.stringify(
    {
      version: '0',
      id: envelope.id,
      'detail-type': detailTypeOf(schema),
      source: schemaSource(schema.name),
      account: envelope.accountId,
      time: envelope.time,
      region: envelope.region,
      resources: [],
      detail: buildExampleDetail(schema),
    },
    null,
    JSON_INDENT,
  );
}

/** The pattern of the pattern form: one service, and one of its events or all of them. */
export function buildAwsPattern(source: string, detailType: string | null): string {
  const pattern: Record<string, string[]> = { source: [source] };
  if (detailType) pattern['detail-type'] = [detailType];
  return JSON.stringify(pattern, null, JSON_INDENT);
}
