import { EMPTY_VALUE } from '../../../config';
import type { EnforcementMode, PolicyEngineMode } from './policy-types';

/** Shown on every page of this area: nobody should take a stored policy for a working one. */
export const POLICY_LIMITATION =
  'The emulator keeps policy engines and policies but enforces none of them: a gateway lets every call through, whatever its policies say.';

export const NO_CHANGE_WHILE_SETTLING = 'The service is still working on the last change.';

export const POLICY_ENGINE_MODE_LABELS: Record<PolicyEngineMode, string> = {
  ENFORCE: 'Enforce',
  LOG_ONLY: 'Log only',
};

export const ENFORCEMENT_MODE_LABELS: Record<EnforcementMode, string> = {
  ACTIVE: 'Active',
  LOG_ONLY: 'Log only',
};

export function formatPolicyEngineMode(mode: PolicyEngineMode | null): string {
  return mode ? POLICY_ENGINE_MODE_LABELS[mode] : EMPTY_VALUE;
}

export function formatEnforcementMode(mode: EnforcementMode | null): string {
  return mode ? ENFORCEMENT_MODE_LABELS[mode] : EMPTY_VALUE;
}

/** The ID at the end of ".../policy-engine/<id>". */
export function policyEngineId(arn: string): string {
  return arn.split('/').at(-1) ?? arn;
}
