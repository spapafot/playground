import { isNotFound } from '../../../api/client';
import { RouterLink } from '../../../components/RouterLink';
import { policyEngineId } from './policy-format';
import { policyPaths } from './policy-paths';
import { usePolicyEngine } from './policy-queries';

/** The policy engine that a gateway names. The gateway goes on naming one that was deleted. */
export function PolicyEngineLink({ arn }: { arn: string }) {
  const id = policyEngineId(arn);
  const { error } = usePolicyEngine(id);
  if (isNotFound(error)) return `${id} (deleted)`;
  return <RouterLink href={policyPaths.engine(id)}>{id}</RouterLink>;
}
