import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';

interface EditFunctionFormProps<Input> {
  functionName: string;
  title: string;
  description?: string;
  submitLabel?: string;
  /** Where Cancel and a successful save go. */
  backPath: string;
  mutation: UseMutationResult<unknown, ApiError, Input>;
  /** The request to send, or undefined while the form has errors, which the caller then shows. */
  getInput: () => Input | undefined;
  /** The green flash; defaults to the console's "Successfully updated the function ...". */
  successMessage?: string;
  children: ReactNode;
}

/** The frame of every edit page under a function: title, Cancel and Save, and their results. */
export function EditFunctionForm<Input>({
  functionName,
  title,
  description,
  submitLabel = 'Save',
  backPath,
  mutation,
  getInput,
  successMessage = `Successfully updated the function ${functionName}.`,
  children,
}: EditFunctionFormProps<Input>) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function submit(event: FormEvent): void {
    event.preventDefault();
    const input = getInput();
    if (input === undefined) return;
    mutation.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: successMessage });
        navigate(backPath);
      },
      onError: (error) => reportError(error, `Failed to update the function ${functionName}`),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" description={description}>
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={mutation.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">{children}</SpaceBetween>
      </Form>
    </form>
  );
}
