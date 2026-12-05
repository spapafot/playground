import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { BUILT_IN_BROWSER_ID, BUILT_IN_CODE_INTERPRETER_ID } from './tools-paths';

export interface StatusDisplay {
  type: StatusIndicatorProps.Type;
  label: string;
}

const STATUS_TYPES: Record<string, StatusIndicatorProps.Type> = {
  READY: 'success',
  CREATING: 'in-progress',
  UPDATING: 'in-progress',
  DELETING: 'in-progress',
  SYNCHRONIZING: 'in-progress',
  SAVING: 'in-progress',
  FAILED: 'error',
  CREATE_FAILED: 'error',
  DELETE_FAILED: 'error',
  UPDATE_UNSUCCESSFUL: 'error',
  SYNCHRONIZE_UNSUCCESSFUL: 'error',
  CREATE_PENDING_AUTH: 'pending',
  UPDATE_PENDING_AUTH: 'pending',
  SYNCHRONIZE_PENDING_AUTH: 'pending',
  DELETED: 'stopped',
};

/** Statuses the emulator leaves within seconds; pages refresh while one shows. */
const SETTLING_STATUSES = new Set(['CREATING', 'UPDATING', 'DELETING', 'SYNCHRONIZING', 'SAVING']);

/** "CREATE_PENDING_AUTH" reads "Create pending auth". */
export function sentenceCase(value: string): string {
  const words = value.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function toolStatus(status: string | null): StatusDisplay | null {
  if (!status) return null;
  return { type: STATUS_TYPES[status] ?? 'info', label: sentenceCase(status) };
}

export function isSettling(status: string | null): boolean {
  return status !== null && SETTLING_STATUSES.has(status);
}

/** The local offset as the console's column headers show it: "UTC+02:00". */
export function utcOffsetLabel(date = new Date()): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absolute = Math.abs(offsetMinutes);
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0');
  const minutes = String(absolute % 60).padStart(2, '0');
  return `UTC${sign}${hours}:${minutes}`;
}

interface BuiltInTool {
  name: string;
  description: string;
}

/** The console's names for the built-in tools; the emulator calls them aws_browser_v1 etc. */
const BUILT_IN_TOOLS: Record<string, BuiltInTool> = {
  [BUILT_IN_BROWSER_ID]: {
    name: 'AgentCore Browser Tool',
    description: 'AWS built-in browser sandbox for secure web browsing',
  },
  [BUILT_IN_CODE_INTERPRETER_ID]: {
    name: 'AgentCore Code Interpreter',
    description: 'AWS built-in code interpreter sandbox for secure code execution',
  },
};

interface ToolLike {
  id: string;
  name: string;
  description: string | null;
}

export function toolName(tool: ToolLike): string {
  return BUILT_IN_TOOLS[tool.id]?.name ?? tool.name;
}

export function toolDescription(tool: ToolLike): string {
  return tool.description ?? BUILT_IN_TOOLS[tool.id]?.description ?? EMPTY_VALUE;
}

const NETWORK_MODES: Record<string, string> = {
  PUBLIC: 'Public',
  SANDBOX: 'Sandbox',
  VPC: 'VPC',
};

export function formatNetworkMode(mode: string | null): string {
  if (!mode) return EMPTY_VALUE;
  return NETWORK_MODES[mode] ?? mode;
}

const AUTHORIZER_LABELS: Record<string, string> = {
  AWS_IAM: 'IAM permissions',
  CUSTOM_JWT: 'JSON Web Tokens (JWT)',
  NONE: 'No authorization',
};

export function formatAuthorizer(type: string | null): string {
  if (!type) return EMPTY_VALUE;
  return AUTHORIZER_LABELS[type] ?? type;
}

const TARGET_TYPE_LABELS: Record<string, string> = {
  LAMBDA: 'Lambda ARN',
  OPEN_API_SCHEMA: 'OpenAPI schema',
  MCP_SERVER: 'MCP server',
  SMITHY_MODEL: 'Smithy model',
  API_GATEWAY: 'API Gateway',
};

export function formatTargetType(type: string | null): string {
  if (!type) return EMPTY_VALUE;
  return TARGET_TYPE_LABELS[type] ?? sentenceCase(type);
}

const OUTBOUND_AUTH_LABELS: Record<string, string> = {
  GATEWAY_IAM_ROLE: 'IAM role',
  OAUTH: 'OAuth client',
  API_KEY: 'API key',
  NONE: 'No authorization',
};

export function formatOutboundAuth(type: string): string {
  return OUTBOUND_AUTH_LABELS[type] ?? sentenceCase(type);
}

const API_KEY_LOCATIONS: Record<string, string> = {
  HEADER: 'Header',
  QUERY_PARAMETER: 'Query parameter',
};

export function formatApiKeyLocation(location: string | null): string {
  if (!location) return EMPTY_VALUE;
  return API_KEY_LOCATIONS[location] ?? location;
}

/** Only MCP server targets can be synchronized (the emulator answers 400 for the others). */
export function canSynchronize(targetType: string | null): boolean {
  return targetType === 'MCP_SERVER';
}

/** "a, b ,,c" as ["a", "b", "c"]. */
export function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function formatList(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : EMPTY_VALUE;
}

/** A form's error object has an error when any field holds a message. */
export function hasErrors(errors: object): boolean {
  return Object.values(errors).some((error) => error !== null);
}

export function formatJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}
