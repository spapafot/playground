import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import type { LoadedState } from '../../../api/use-loaded-state';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';

/** The request of a form without changes. */
export type UnchangedInput = Record<string, never>;

interface EditFunctionFormProps<Input> {
  functionName: string;
  title: string;
  description?: string;
  submitLabel?: string;
  /** Where Cancel and a successful save go. */
  backPath: string;
  mutation: UseMutationResult<unknown, ApiError, Input>;
  /**
   * The request to send, or undefined while the form has errors, which the caller then shows. An
   * empty one means that nothing was changed: the form closes without a request.
   */
  getInput: () => Input | UnchangedInput | undefined;
  /** For a request with the only value of the page: what that value was when the page opened. */
  openedWith?: Input;
  /** For a setting that a save replaces: takes over the new state after a change elsewhere. */
  reloadAfter?: LoadedState<unknown>['reloadAfter'];
  /** Why a save was refused, shown above the buttons, such as a ChangedElsewhereAlert. */
  notice?: ReactNode;
  /** The green flash; defaults to the console's "Successfully updated the function ...". */
  successMessage?: string;
  children: ReactNode;
}

function isUnchanged(input: unknown): input is UnchangedInput {
  return typeof input === 'object' && input !== null && Object.keys(input).length === 0;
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
  openedWith,
  reloadAfter,
  notice,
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
    if (isUnchanged(input) || input === openedWith) {
      navigate(backPath);
      return;
    }
    mutation.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: successMessage });
        navigate(backPath);
      },
      onError: (error) => {
        if (reloadAfter?.(error)) return;
        reportError(error, `Failed to update the function ${functionName}`);
      },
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
        <SpaceBetween size="l">
          {children}
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
