import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../../api/client';
import { useNotifications } from '../../../../../shell/notifications';
import { resolveServiceRoleArn } from '../../../components/service-role';
import { buildAssessPaths } from '../../build-assess-paths';
import { useCreateEvaluationJob } from '../../build-assess-queries';
import type { CreateEvaluationJobInput } from '../../build-assess-types';
import { type CommonEvaluationValues, hasErrors } from './common-form';

interface EvaluationFormOptions<Values, Errors> {
  initialValues: (now: Date) => Values;
  validate: (values: Values) => Errors;
  toInput: (values: Values, roleArn: string) => CreateEvaluationJobInput;
}

/**
 * The state of a create form. `create` makes the role when it is new, then the job, and opens the
 * page of the job.
 */
export function useEvaluationForm<Values extends CommonEvaluationValues, Errors>({
  initialValues,
  validate,
  toInput,
}: EvaluationFormOptions<Values, Errors>) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createJob = useCreateEvaluationJob();
  const [values, setValues] = useState(() => initialValues(new Date()));
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const [roleError, setRoleError] = useState<string>();
  const errors = validate(values);

  function change(changes: Partial<Values>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  /** Null when the role could not be created. */
  async function resolveRoleArn(): Promise<string | null> {
    const { serviceRole } = values;
    setIsCreatingRole(true);
    try {
      // The emulator refuses a role that does not exist, so a new role is created first
      const roleArn = await resolveServiceRoleArn(serviceRole);
      if (serviceRole.mode === 'new') {
        // A retry after a failed create reuses the role instead of creating it again
        setValues((current) => ({ ...current, serviceRole: { mode: 'existing', roleArn } }));
      }
      return roleArn;
    } catch (error) {
      setRoleError(`Failed to create the service role: ${(error as ApiError).message}`);
      return null;
    } finally {
      setIsCreatingRole(false);
    }
  }

  async function create(): Promise<void> {
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    setRoleError(undefined);
    createJob.reset();
    const roleArn = await resolveRoleArn();
    if (roleArn === null) return;
    createJob.mutate(toInput(values, roleArn), {
      onSuccess: (job) => {
        notify({ type: 'success', content: `Evaluation job ${job.name} created.` });
        navigate(buildAssessPaths.evaluation(job.arn));
      },
    });
  }

  return {
    values,
    /** Null until the first submit. */
    errors: hasSubmitted ? errors : null,
    change,
    create: () => void create(),
    isSubmitting: isCreatingRole || createJob.isPending,
    errorText: roleError ?? createJob.error?.message,
  };
}
