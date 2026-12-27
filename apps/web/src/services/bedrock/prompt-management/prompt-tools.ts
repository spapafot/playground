import type { ToolChoice, ToolConfiguration, ToolDefinition } from '../catalog/catalog-types';
import { parseJsonObject } from './prompt-form';

const TOOL_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;
const TOOL_NAME_CONSTRAINT =
  'The name must start with a letter and can have up to 64 letters, digits and _ (underscore).';
const NEW_TOOL_SCHEMA = { type: 'object', properties: {}, required: [] };

/** The choice of a stored prompt that names none of its tools. */
export const MISSING_TOOL = 'missing';

/** One tool as typed in the "Configure tools" dialog. */
export interface ToolDraft {
  /** Stays the same while the name is typed, so that the tool choice follows the tool. */
  id: string;
  /** The tool that the dialog was opened with, or null for a new one. */
  opened: ToolDefinition | null;
  name: string;
  description: string;
  inputSchema: string;
}

export interface ToolsDraft {
  tools: ToolDraft[];
  /** "auto", "any", the id of a tool or MISSING_TOOL. Empty after the chosen tool was removed. */
  choice: string;
  /** The name behind MISSING_TOOL. */
  missingToolName: string | null;
}

export interface ToolDraftErrors {
  name?: string;
  inputSchema?: string;
}

export interface ToolsDraftErrors {
  /** One per tool. */
  tools: ToolDraftErrors[];
  choice?: string;
}

function schemaText(schema: unknown): string {
  return JSON.stringify(schema, null, 2);
}

function toToolDraft(tool: ToolDefinition, index: number): ToolDraft {
  return {
    id: `tool-${index}`,
    opened: tool,
    name: tool.name,
    description: tool.description ?? '',
    inputSchema: schemaText(tool.inputSchema),
  };
}

export function toToolsDraft({ tools, toolChoice }: ToolConfiguration): ToolsDraft {
  const drafts = tools.map(toToolDraft);
  if (toolChoice.type !== 'tool') {
    return { tools: drafts, choice: toolChoice.type, missingToolName: null };
  }
  const chosen = drafts.find((draft) => draft.name === toolChoice.name);
  return {
    tools: drafts,
    choice: chosen?.id ?? MISSING_TOOL,
    missingToolName: chosen ? null : toolChoice.name,
  };
}

export function withNewTool(draft: ToolsDraft): ToolsDraft {
  const newTool: ToolDraft = {
    id: `tool-${crypto.randomUUID()}`,
    opened: null,
    name: '',
    description: '',
    inputSchema: schemaText(NEW_TOOL_SCHEMA),
  };
  return { ...draft, tools: [...draft.tools, newTool] };
}

export function withoutTool(draft: ToolsDraft, id: string): ToolsDraft {
  return {
    ...draft,
    tools: draft.tools.filter((tool) => tool.id !== id),
    choice: draft.choice === id ? '' : draft.choice,
  };
}

function isUnchanged({ opened, name, description, inputSchema }: ToolDraft): boolean {
  return (
    opened !== null &&
    name === opened.name &&
    description === (opened.description ?? '') &&
    inputSchema === schemaText(opened.inputSchema)
  );
}

function toolNameError(
  { id, name }: ToolDraft,
  index: number,
  tools: readonly ToolDraft[],
): string | undefined {
  if (!name) return 'Enter a name.';
  if (!TOOL_NAME_PATTERN.test(name)) return TOOL_NAME_CONSTRAINT;
  const isTaken = tools.some(
    (other, position) =>
      other.id !== id && other.name === name && (position < index || isUnchanged(other)),
  );
  return isTaken ? 'Another tool has this name.' : undefined;
}

/** A tool that the user left alone passes, also when it would be refused as a new one. */
export function validateToolsDraft({ tools, choice }: ToolsDraft): ToolsDraftErrors {
  return {
    tools: tools.map((tool, index) =>
      isUnchanged(tool)
        ? {}
        : {
            name: toolNameError(tool, index, tools),
            inputSchema: parseJsonObject(tool.inputSchema) ? undefined : 'Enter a JSON object.',
          },
    ),
    choice: tools.length > 0 && !choice ? 'Choose how the model uses the tools.' : undefined,
  };
}

export function hasToolsDraftErrors({ tools, choice }: ToolsDraftErrors): boolean {
  return (
    choice !== undefined ||
    tools.some((errors) => errors.name !== undefined || errors.inputSchema !== undefined)
  );
}

function toToolChoice({ tools, choice, missingToolName }: ToolsDraft): ToolChoice {
  if (tools.length === 0 || choice === 'auto') return { type: 'auto' };
  if (choice === 'any') return { type: 'any' };
  const name = tools.find((tool) => tool.id === choice)?.name ?? missingToolName ?? '';
  return { type: 'tool', name };
}

/** Call it on a draft without errors. */
export function toToolConfiguration(draft: ToolsDraft): ToolConfiguration {
  return {
    tools: draft.tools.map((tool) =>
      tool.opened && isUnchanged(tool)
        ? tool.opened
        : {
            name: tool.name,
            description: tool.description || null,
            inputSchema: parseJsonObject(tool.inputSchema) ?? {},
            strict: tool.opened?.strict ?? null,
          },
    ),
    toolChoice: toToolChoice(draft),
  };
}
