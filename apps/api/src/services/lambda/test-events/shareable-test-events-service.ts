import {
  CreateRegistryCommand,
  CreateSchemaCommand,
  DeleteSchemaCommand,
  DescribeSchemaCommand,
  UpdateSchemaCommand,
} from '@aws-sdk/client-schemas';
import { apiError, getConfiguration, isAwsError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

/** The registry and schema names the console uses, so the events are shared with it. */
const REGISTRY_NAME = 'lambda-testevent-schemas';
const SCHEMA_TYPE = 'OpenApi3';
const JSON_INDENT = 2;

export interface ShareableTestEvent {
  name: string;
  /** The event as formatted JSON text. */
  event: string;
}

interface SchemaContent {
  openapi: string;
  info: { version: string; title: string };
  paths: Record<string, unknown>;
  components: {
    schemas: Record<string, unknown>;
    examples: Record<string, { value: unknown }>;
  };
}

function schemaName(functionName: string): string {
  return `_${functionName}-schema`;
}

function emptyContent(): SchemaContent {
  return {
    openapi: '3.0.0',
    info: { version: '1.0.0', title: 'Event' },
    paths: {},
    components: { schemas: { Event: { type: 'object' } }, examples: {} },
  };
}

/** The schema's content, or null when the function has no shareable events. */
async function readContent(
  context: LambdaContext,
  functionName: string,
): Promise<SchemaContent | null> {
  try {
    const { Content: content = '' } = await context.schemas().send(
      new DescribeSchemaCommand({
        RegistryName: REGISTRY_NAME,
        SchemaName: schemaName(functionName),
      }),
    );
    const parsed = JSON.parse(content) as Partial<SchemaContent>;
    const base = emptyContent();
    return {
      ...base,
      ...parsed,
      components: {
        schemas: parsed.components?.schemas ?? base.components.schemas,
        examples: parsed.components?.examples ?? {},
      },
    };
  } catch (error) {
    // Both a missing registry and a missing schema mean no shareable events yet
    if (isAwsError(error, 'NotFoundException')) return null;
    throw error;
  }
}

export async function listShareableTestEvents(
  context: LambdaContext,
  functionName: string,
): Promise<ShareableTestEvent[]> {
  const content = await readContent(context, functionName);
  return Object.entries(content?.components.examples ?? {})
    .map(([name, example]) => ({
      name,
      event: JSON.stringify(example.value ?? {}, null, JSON_INDENT),
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

async function ensureRegistry(context: LambdaContext): Promise<void> {
  try {
    await context.schemas().send(new CreateRegistryCommand({ RegistryName: REGISTRY_NAME }));
  } catch (error) {
    if (!isAwsError(error, 'ConflictException')) throw error;
  }
}

async function writeContent(
  context: LambdaContext,
  functionName: string,
  content: SchemaContent,
  isNew: boolean,
): Promise<void> {
  const input = {
    RegistryName: REGISTRY_NAME,
    SchemaName: schemaName(functionName),
    Type: SCHEMA_TYPE,
    Content: JSON.stringify(content),
  } as const;
  if (isNew) {
    await ensureRegistry(context);
    await context.schemas().send(new CreateSchemaCommand(input));
  } else {
    await context.schemas().send(new UpdateSchemaCommand(input));
  }
}

/** Adds the event, or replaces the one with the same name. */
export async function saveShareableTestEvent(
  context: LambdaContext,
  functionName: string,
  name: string,
  event: string,
): Promise<void> {
  // A schema is only written for a function that exists
  await getConfiguration(context, functionName);
  const existing = await readContent(context, functionName);
  const content = existing ?? emptyContent();
  content.components.examples[name] = { value: JSON.parse(event) as unknown };
  await writeContent(context, functionName, content, existing === null);
}

/** Removes the event; the schema goes with the function's last shareable event. */
export async function deleteShareableTestEvent(
  context: LambdaContext,
  functionName: string,
  name: string,
): Promise<void> {
  const content = await readContent(context, functionName);
  if (!content || !(name in content.components.examples)) {
    throw apiError('NotFoundException', 404, `The shareable test event ${name} does not exist.`);
  }
  delete content.components.examples[name];
  if (Object.keys(content.components.examples).length > 0) {
    await writeContent(context, functionName, content, false);
    return;
  }
  await context.schemas().send(
    new DeleteSchemaCommand({
      RegistryName: REGISTRY_NAME,
      SchemaName: schemaName(functionName),
    }),
  );
}
