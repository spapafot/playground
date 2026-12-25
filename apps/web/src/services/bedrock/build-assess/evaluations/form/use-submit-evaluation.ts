import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../../api/client';
import { useNotifications } from '../../../../../shell/notifications';
import { resolveServiceRoleArn, type ServiceRoleChoice } from '../../../components/service-role';
import { buildAssessPaths } from '../../build-assess-paths';
import { useCreateEvaluationJob } from '../../build-assess-queries';
import type { CreateEvaluationJobInput } from '../../build-assess-types';

interface SubmitOptions {
  serviceRole: ServiceRoleChoice;
  /** A retry after a failed create reuses the role instead of creating it again. */
  onRoleReady: (serviceRole: ServiceRoleChoice) => void;
  toInput: (roleArn: string) => CreateEvaluationJobInput;
}

/** Creates the role when it is new, then the job, and opens the page of the job. */
export function useSubmitEvaluation() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createJob = useCreateEvaluationJob();
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const [roleError, setRoleError] = useState<string>();

  async function submit({ serviceRole, onRoleReady, toInput }: SubmitOptions): Promise<void> {
    let roleArn: string;
    setRoleError(undefined);
    createJob.reset();
    setIsCreatingRole(true);
    try {
      // The emulator refuses a role that does not exist, so a new role is created first
      roleArn = await resolveServiceRoleArn(serviceRole);
      if (serviceRole.mode === 'new') onRoleReady({ mode: 'existing', roleArn });
    } catch (error) {
      setRoleError(`Failed to create the service role: ${(error as ApiError).message}`);
      return;
    } finally {
      setIsCreatingRole(false);
    }
    createJob.mutate(toInput(roleArn), {
      onSuccess: (job) => {
        notify({ type: 'success', content: `Evaluation job ${job.name} created.` });
        navigate(buildAssessPaths.evaluation(job.arn));
      },
    });
  }

  return {
    submit,
    isSubmitting: isCreatingRole || createJob.isPending,
    errorText: roleError ?? createJob.error?.message,
  };
}
