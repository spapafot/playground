import { changedFields } from '../../../utils/changed-fields';
import type {
  CapacityProvider,
  CapacityProviderScaling,
  CapacityProviderScalingUpdate,
} from './capacity-providers-api';

const MIN_VCPUS = 2;
const MAX_VCPUS = 15_000;
const MAX_PERCENT = 100;
const DEFAULT_TARGET_CPU = '50';

/** The "Auto scaling" fields as typed. */
export interface ScalingDraft {
  maxVCpuCount: string;
  mode: 'Auto' | 'Manual';
  targetCpuUtilization: string;
}

export interface ScalingErrors {
  maxVCpuCount?: string;
  targetCpuUtilization?: string;
}

export const DEFAULT_SCALING: ScalingDraft = {
  maxVCpuCount: '',
  mode: 'Auto',
  targetCpuUtilization: DEFAULT_TARGET_CPU,
};

export function toScalingDraft(provider: CapacityProvider): ScalingDraft {
  const { maxVCpuCount, targetCpuUtilization } = provider;
  return {
    maxVCpuCount: maxVCpuCount === null ? '' : String(maxVCpuCount),
    mode: targetCpuUtilization === null ? 'Auto' : 'Manual',
    targetCpuUtilization:
      targetCpuUtilization === null ? DEFAULT_TARGET_CPU : String(targetCpuUtilization),
  };
}

function isWholeNumberBetween(text: string, min: number, max: number): boolean {
  const value = Number(text);
  return text.trim() !== '' && Number.isInteger(value) && value >= min && value <= max;
}

export function validateScaling(draft: ScalingDraft): ScalingErrors {
  const errors: ScalingErrors = {};
  if (draft.maxVCpuCount && !isWholeNumberBetween(draft.maxVCpuCount, MIN_VCPUS, MAX_VCPUS)) {
    errors.maxVCpuCount = `Enter a whole number from ${MIN_VCPUS} to ${MAX_VCPUS}.`;
  }
  if (
    draft.mode === 'Manual' &&
    !isWholeNumberBetween(draft.targetCpuUtilization, 1, MAX_PERCENT)
  ) {
    errors.targetCpuUtilization = `Enter a whole number from 1 to ${MAX_PERCENT}.`;
  }
  return errors;
}

export function toScaling(draft: ScalingDraft): CapacityProviderScaling {
  return {
    maxVCpuCount: draft.maxVCpuCount ? Number(draft.maxVCpuCount) : undefined,
    targetCpuUtilization: draft.mode === 'Manual' ? Number(draft.targetCpuUtilization) : null,
  };
}

/** The settings that differ from the scaling that the form was opened with. */
export function toScalingChanges(
  opened: ScalingDraft,
  draft: ScalingDraft,
): CapacityProviderScalingUpdate {
  const toUpdate = (values: ScalingDraft): Required<CapacityProviderScalingUpdate> => {
    const { maxVCpuCount = null, targetCpuUtilization } = toScaling(values);
    return { maxVCpuCount, targetCpuUtilization };
  };
  return changedFields(toUpdate(opened), toUpdate(draft));
}
