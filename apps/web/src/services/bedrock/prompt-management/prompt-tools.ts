import { isSameJson } from '../../../utils/json';
import type { ToolChoice, ToolConfiguration, ToolDefinition } from '../catalog/catalog-types';
import { parseJsonObject } from './prompt-form';
import type { JsonObject } from './prompt-types';

const TOOL_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;
const TOOL_NAME_CONSTRAINT =
  'must start with a letter and can have up to 64 letters, digits and _ (underscore)';

const EXAMPLE_TOOLS: ToolConfiguration = {
  toolChoice: { type: 'auto' },
  tools: [
    {
      name: 'get_weather',
      description: 'Get the weather of a city.',
      inputSchema: {
        type: 'object',
        properties: { city: { type: 'string', description: 'The name of the city.' } },
        required: ['city'],
      },
      strict: null,
    },
  ],
};

type ParsedTools =
  | { toolConfiguration: ToolConfiguration; error?: undefined }
  | { toolConfiguration?: undefined; error: string };

/** What is wrong in the JSON, in words for the user. */
class ToolsError extends Error {}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toToolSpec({ name, description, inputSchema, strict }: ToolDefinition) {
  return {
    toolSpec: {
      name,
      description: description ?? undefined,
      inputSchema: { json: inputSchema },
      strict: strict ?? undefined,
    },
  };
}

function toChoiceJson(toolChoice: ToolChoice) {
  return toolChoice.type === 'tool'
    ? { tool: { name: toolChoice.name } }
    : { [toolChoice.type]: {} };
}

/** The tools in the JSON of the Converse API, as the console shows them. Blank without tools. */
export function toolConfigurationText({ tools, toolChoice }: ToolConfiguration): string {
  if (tools.length === 0) return '';
  return JSON.stringify(
    { toolChoice: toChoiceJson(toolChoice), tools: tools.map(toToolSpec) },
    null,
    2,
  );
}

export function exampleToolsText(): string {
  return toolConfigurationText(EXAMPLE_TOOLS);
}

function readTool(value: unknown, position: number, opened: ToolConfiguration): ToolDefinition {
  // A stored tool that the user left alone passes, also when it would be refused as a new one
  const stored = opened.tools.find((tool) =>
    isSameJson(JSON.stringify(toToolSpec(tool)), JSON.stringify(value)),
  );
  if (stored) return stored;
  const spec = isObject(value) ? value.toolSpec : undefined;
  if (!isObject(spec)) throw new ToolsError(`Tool ${position} needs a "toolSpec".`);
  const { name, description, inputSchema, strict } = spec;
  if (typeof name !== 'string' || !name) throw new ToolsError(`Tool ${position} needs a "name".`);
  if (!TOOL_NAME_PATTERN.test(name)) {
    throw new ToolsError(`The name of tool ${position} ${TOOL_NAME_CONSTRAINT}.`);
  }
  if (description !== undefined && (typeof description !== 'string' || !description)) {
    throw new ToolsError(`The "description" of ${name} must be a text that is not empty.`);
  }
  if (!isObject(inputSchema) || !isObject(inputSchema.json)) {
    throw new ToolsError(`The "inputSchema" of ${name} needs a JSON object under "json".`);
  }
  if (strict !== undefined && typeof strict !== 'boolean') {
    throw new ToolsError(`"strict" of ${name} must be true or false.`);
  }
  return {
    name,
    description: description ?? null,
    inputSchema: inputSchema.json,
    strict: strict ?? null,
  };
}

function readToolChoice(
  value: unknown,
  tools: readonly ToolDefinition[],
  opened: ToolConfiguration,
): ToolChoice {
  if (value === undefined || tools.length === 0) return { type: 'auto' };
  if (isObject(value) && Object.keys(value).length === 1) {
    if (isObject(value.auto)) return { type: 'auto' };
    if (isObject(value.any)) return { type: 'any' };
    if (isObject(value.tool) && typeof value.tool.name === 'string') {
      const { name } = value.tool;
      const isStored = opened.toolChoice.type === 'tool' && opened.toolChoice.name === name;
      const isKept = isStored && !opened.tools.some((tool) => tool.name === name);
      if (isKept || tools.some((tool) => tool.name === name)) return { type: 'tool', name };
      throw new ToolsError(`"toolChoice" names the tool ${name}, which is not in "tools".`);
    }
  }
  throw new ToolsError('"toolChoice" takes one of "auto", "any" and "tool" with a "name".');
}

/** Reads the JSON of the "Configure Tools" dialog. `opened` is what the prompt had before. */
export function parseToolConfiguration(text: string, opened: ToolConfiguration): ParsedTools {
  const value = parseJsonObject(text);
  if (value === null) return { toolConfiguration: { tools: [], toolChoice: { type: 'auto' } } };
  if (value === undefined || !Array.isArray(value.tools)) {
    return { error: 'Enter a JSON object with a list of "tools".' };
  }
  try {
    const tools = value.tools.map((tool, index) => readTool(tool, index + 1, opened));
    const isStoredList = isSameJson(JSON.stringify(tools), JSON.stringify(opened.tools));
    const repeated = tools.find(
      ({ name }, index) => tools.findIndex((tool) => tool.name === name) < index,
    );
    if (repeated && !isStoredList) return { error: `Two tools have the name ${repeated.name}.` };
    return {
      toolConfiguration: { tools, toolChoice: readToolChoice(value.toolChoice, tools, opened) },
    };
  } catch (error) {
    if (error instanceof ToolsError) return { error: error.message };
    throw error;
  }
}
