import type { SelectProps } from '@cloudscape-design/components/select';

import type { AutoDeploymentMode, RevisionWeight, WebAuthType } from './web-functions-api';

/** The runtimes whose web servers the emulator runs. */
export const WEB_RUNTIME_OPTIONS: SelectProps.Option[] = [
  { value: 'nodejs24.x', label: 'Node.js 24.x' },
  { value: 'nodejs26.x', label: 'Node.js 26.x' },
  { value: 'nodejs22.x', label: 'Node.js 22.x' },
  { value: 'nodejs20.x', label: 'Node.js 20.x' },
  { value: 'nodejs18.x', label: 'Node.js 18.x' },
];

export const AUTH_TYPE_OPTIONS = [
  {
    value: 'ApplicationManaged',
    label: 'Application managed',
    description: 'Anyone can call the endpoint; your code checks the requests.',
  },
  {
    value: 'IamAuth',
    label: 'AWS IAM',
    description: 'Callers sign their requests with SigV4 for the lambda service.',
  },
];

export function authTypeLabel(authType: WebAuthType): string {
  return authType === 'IamAuth' ? 'AWS IAM' : 'Application managed';
}

export function deploymentLabel(mode: AutoDeploymentMode): string {
  return mode === 'LatestRevision' ? 'Latest revision' : 'Manual';
}

export function formatWeights(weights: readonly RevisionWeight[]): string {
  return weights.map((weight) => `${weight.revisionId}: ${weight.weight}%`).join(', ');
}
