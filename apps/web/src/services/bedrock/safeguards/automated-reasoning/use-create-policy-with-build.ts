import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { safeguardsPaths } from '../safeguards-paths';
import { useCreatePolicy, useStartBuildWorkflow } from '../safeguards-queries';
import type { CreatePolicyInput, StartBuildInput } from '../safeguards-types';

/**
 * Creates a policy, starts its first build and opens it. A refused policy rejects, for the form to
 * show. A build that doesn't start only gets a message: the policy exists by then, and its page
 * can start another build.
 */
export function useCreatePolicyWithBuild() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createPolicy = useCreatePolicy();
  const startBuild = useStartBuildWorkflow();

  async function create(input: CreatePolicyInput, build: StartBuildInput): Promise<void> {
    const policy = await createPolicy.mutateAsync(input);
    try {
      await startBuild.mutateAsync({ policyId: policy.id, build });
      const buildName =
        build.type === 'INGEST_CONTENT' ? `The build of ${build.document.name}` : 'Its build';
      notify({
        type: 'success',
        content: `Policy ${policy.name} created. ${buildName} has started.`,
      });
    } catch (error) {
      notify({ type: 'success', content: `Policy ${policy.name} created.` });
      reportError(error as ApiError, 'Failed to start the policy build');
    }
    navigate(safeguardsPaths.policy(policy.id));
  }

  return {
    create,
    error: createPolicy.error,
    isPending: createPolicy.isPending || startBuild.isPending,
  };
}
