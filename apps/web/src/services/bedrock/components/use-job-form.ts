import { useMutation, type UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { saveWithServiceRole } from '../../../components/save-with-service-role';
import type { ServiceRoleChoice } from '../../../components/service-role';
import { BEDROCK_SERVICE_ID } from './bedrock-service-ids';
import { hasErrors } from './form-errors';

interface JobFormOptions<Values, Errors, Input, Job> {
  initialValues: () => Values;
  validate: (values: Values) => Errors;
  toInput: (values: Values, roleArn: string) => Input;
  createJob: UseMutationResult<Job, ApiError, Input>;
  onCreated: (job: Job) => void;
  /** For a save that can fail after it stored the role, see saveWithServiceRole. */
  isRoleInUse?: (roleArn: string) => Promise<boolean>;
}

/** The state of a form that creates a job. `create` makes the role when it is new, then the job. */
export function useJobForm<Values extends { serviceRole: ServiceRoleChoice }, Errors, Input, Job>({
  initialValues,
  validate,
  toInput,
  createJob,
  onCreated,
  isRoleInUse,
}: JobFormOptions<Values, Errors, Input, Job>) {
  const [values, setValues] = useState(initialValues);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validate(values);
  const submission = useMutation<Job, ApiError, Values>({
    mutationFn: (submitted) =>
      saveWithServiceRole(
        submitted.serviceRole,
        BEDROCK_SERVICE_ID,
        (roleArn) => createJob.mutateAsync(toInput(submitted, roleArn)),
        { isRoleInUse },
      ),
  });

  function change(changes: Partial<Values>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function create(): void {
    setHasSubmitted(true);
    if (!hasErrors(errors)) submission.mutate(values, { onSuccess: onCreated });
  }

  return {
    values,
    /** Null until the first submit. */
    errors: hasSubmitted ? errors : null,
    change,
    create,
    isSubmitting: submission.isPending,
    errorText: submission.error?.message,
  };
}
