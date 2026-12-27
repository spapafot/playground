import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { formatDurationWithUnit } from '../../../utils/duration';
import type { NetworkMode, ServerProtocol } from './runtime-types';

/** The endpoint every agent runtime comes with; it always serves the latest version. */
export const DEFAULT_ENDPOINT_NAME = 'DEFAULT';

/** Runtimes and endpoints share the same statuses. */
const STATUSES: Record<string, { type: StatusIndicatorProps.Type; label: string }> = {
  READY: { type: 'success', label: 'Ready' },
  CREATING: { type: 'in-progress', label: 'Creating' },
  UPDATING: { type: 'in-progress', label: 'Updating' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
  CREATE_FAILED: { type: 'error', label: 'Create failed' },
  UPDATE_FAILED: { type: 'error', label: 'Update failed' },
  DELETE_FAILED: { type: 'error', label: 'Delete failed' },
};

const TRANSITIONAL_STATUSES = new Set(['CREATING', 'UPDATING', 'DELETING']);

export function runtimeStatus(
  status: string | null,
): { type: StatusIndicatorProps.Type; label: string } | null {
  if (!status) return null;
  return STATUSES[status] ?? { type: 'info', label: status };
}

/** True while the emulator is still moving the resource to its next state. */
export function isTransitional(status: string | null): boolean {
  return status !== null && TRANSITIONAL_STATUSES.has(status);
}

export interface ProtocolOption {
  value: ServerProtocol;
  label: string;
  description: string;
}

/** The SDK's documented default path and port for each protocol. */
export const SERVER_PROTOCOL_OPTIONS: readonly ProtocolOption[] = [
  { value: 'HTTP', label: 'HTTP', description: 'Requests to /invocations on port 8080.' },
  {
    value: 'MCP',
    label: 'MCP',
    description: 'A Model Context Protocol server at /mcp on port 8000.',
  },
  { value: 'A2A', label: 'A2A', description: 'Agent-to-agent requests at / on port 9000.' },
  {
    value: 'AGUI',
    label: 'AG-UI',
    description: 'Agent-user interaction events at /invocations on port 8080.',
  },
];

export function formatServerProtocol(protocol: string | null): string {
  if (!protocol) return EMPTY_VALUE;
  return SERVER_PROTOCOL_OPTIONS.find((option) => option.value === protocol)?.label ?? protocol;
}

/** The runtimes of an agent that runs code, the latest Python first. */
export const CODE_RUNTIMES: readonly string[] = [
  'PYTHON_3_14',
  'PYTHON_3_13',
  'PYTHON_3_12',
  'PYTHON_3_11',
  'PYTHON_3_10',
  'NODE_22',
];

/** "Python 3.13" for PYTHON_3_13. */
export function formatCodeRuntime(runtime: string): string {
  const [language = '', ...version] = runtime.split('_');
  const names: Record<string, string> = { PYTHON: 'Python', NODE: 'Node.js' };
  return names[language] ? `${names[language]} ${version.join('.')}` : runtime;
}

const NETWORK_MODE_LABELS: Record<NetworkMode, string> = { PUBLIC: 'Public', VPC: 'VPC' };

export function formatNetworkMode(mode: string | null): string {
  if (!mode) return EMPTY_VALUE;
  return NETWORK_MODE_LABELS[mode as NetworkMode] ?? mode;
}

export function versionLabel(version: string, latestVersion: string): string {
  return version === latestVersion ? `Version ${version} (latest)` : `Version ${version}`;
}

/** "15 minutes" for 900. */
export function formatSeconds(seconds: number | null): string {
  return seconds === null ? EMPTY_VALUE : formatDurationWithUnit(seconds).toLowerCase();
}
