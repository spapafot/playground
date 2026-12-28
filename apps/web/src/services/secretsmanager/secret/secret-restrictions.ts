import { formatOwningService } from '../secretsmanager-format';
import type { SecretDetail } from '../secretsmanager-types';

/**
 * Why the emulator refuses the changes that the owning service controls on a managed secret, for
 * example an RDS master user secret (docs/screens/secretsmanager.md, "Emulator behaviour").
 * Undefined for a secret of the user.
 */
export function managedReason({ owningService }: SecretDetail): string | undefined {
  if (!owningService) return undefined;
  const service = formatOwningService(owningService);
  return `This secret is managed by ${service}. Change it in ${service}.`;
}
