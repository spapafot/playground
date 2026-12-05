import { formatOwningService } from '../secretsmanager-format';
import type { SecretDetail } from '../secretsmanager-types';

/**
 * Why actions are disabled on a secret. The emulator refuses every change to a secret that is
 * scheduled for deletion, and the changes that the owning service controls on a managed secret
 * (docs/screens/secretsmanager.md, "Emulator behaviour").
 */
export interface SecretRestrictions {
  /** Set while the secret is scheduled for deletion. */
  deletionReason: string | undefined;
  /** Set for a secret that another service manages, for example an RDS master user secret. */
  managedReason: string | undefined;
}

export const SCHEDULED_FOR_DELETION_REASON =
  'This secret is scheduled for deletion. Cancel the deletion first.';

export function managedByReason(owningService: string): string {
  const service = formatOwningService(owningService);
  return `This secret is managed by ${service}. Change it in ${service}.`;
}

export function secretRestrictions(secret: SecretDetail): SecretRestrictions {
  return {
    deletionReason: secret.deletedDate ? SCHEDULED_FOR_DELETION_REASON : undefined,
    managedReason: secret.owningService ? managedByReason(secret.owningService) : undefined,
  };
}

/** The reason for an action that the owning service controls, or undefined when it is allowed. */
export function ownedActionReason(restrictions: SecretRestrictions): string | undefined {
  return restrictions.deletionReason ?? restrictions.managedReason;
}
