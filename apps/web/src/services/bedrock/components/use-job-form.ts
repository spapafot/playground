import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { hasErrors } from './form-errors';
import { resolveServiceRoleArn, type ServiceRoleChoice } from './service-role';

interface JobFormOptions<Values, Errors, Input, Job> {
  initialValues: () => Values;
  validate: (values: Values) => Errors;
  toInput: (values: Values, roleArn: string) => Input;
  createJob: UseMutationResult<Job, ApiError, Input>;
  onCreated: (job: Job) => void;
}

/** The state of a form that creates a job. `create` makes the role when it is new, then the job. */
export function useJobForm<Values extends { serviceRole: ServiceRoleChoice }, Errors, Input, Job>({
  initialValues,
  validate,
  toInput,
  createJob,
  onCreated,
}: JobFormOptions<Values, Errors, Input, Job>) {
  const [values, setValues] = useState(initialValues);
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
    createJob.mutate(toInput(values, roleArn), { onSuccess: onCreated });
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
