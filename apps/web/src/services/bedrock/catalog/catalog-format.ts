import { EMPTY_VALUE } from '../../../config';
import type { FoundationModel } from '../bedrock-types';
import { formatModality } from '../components/model-selection';

/** The console's order of modalities in the catalog filters ("Text, Image, Video"). */
const MODALITY_ORDER = ['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'SPEECH', 'EMBEDDING'];

const INFERENCE_TYPE_LABELS: Record<string, string> = {
  ON_DEMAND: 'On-demand',
  PROVISIONED: 'Provisioned',
};

const CUSTOMIZATION_LABELS: Record<string, string> = {
  FINE_TUNING: 'Fine-tuning',
  CONTINUED_PRE_TRAINING: 'Continued pre-training',
  DISTILLATION: 'Distillation',
};

const LIFECYCLE_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  LEGACY: 'Legacy',
};

/** The ARN of a foundation model, with its Region as the fourth field. */
const ARN_REGION_INDEX = 3;

function joinLabels(values: readonly string[], labels: Record<string, string>): string {
  return values.map((value) => labels[value] ?? value).join(', ') || EMPTY_VALUE;
}

export function compareModalities(first: string, second: string): number {
  const rank = (modality: string) => {
    const index = MODALITY_ORDER.indexOf(modality);
    return index === -1 ? MODALITY_ORDER.length : index;
  };
  return rank(first) - rank(second) || first.localeCompare(second);
}

export function formatModalities(modalities: readonly string[]): string {
  return [...modalities].sort(compareModalities).map(formatModality).join(', ') || EMPTY_VALUE;
}

export function formatInferenceTypes(types: readonly string[]): string {
  return joinLabels(types, INFERENCE_TYPE_LABELS);
}

export function formatCustomizations(customizations: readonly string[]): string {
  return joinLabels(customizations, CUSTOMIZATION_LABELS);
}

export function formatLifecycleStatus(status: string | null): string {
  if (!status) return EMPTY_VALUE;
  return LIFECYCLE_LABELS[status] ?? status;
}

export function formatStreaming(supported: boolean | null): string {
  if (supported === null) return EMPTY_VALUE;
  return supported ? 'Supported' : 'Not supported';
}

export function formatCount(count: number | null): string {
  return count === null ? EMPTY_VALUE : count.toLocaleString('en-US');
}

export function formatLatency(latencyMs: number | null): string {
  return latencyMs === null ? EMPTY_VALUE : `${latencyMs.toLocaleString('en-US')} ms`;
}

/** "us-east-1, us-west-2" from the model ARNs a system inference profile routes to. */
export function formatProfileRegions(modelArns: readonly string[]): string {
  const regions = modelArns.flatMap((arn) => {
    const region = arn.split(':')[ARN_REGION_INDEX];
    return region ? [region] : [];
  });
  return [...new Set(regions)].join(', ') || EMPTY_VALUE;
}

/** Converse answers text only for models with text output; embedding models refuse it. */
export function hasTextOutput(model: FoundationModel): boolean {
  return model.outputModalities.includes('TEXT');
}
