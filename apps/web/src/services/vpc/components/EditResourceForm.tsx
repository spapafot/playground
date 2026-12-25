import type { UseMutationResult } from '@tanstack/react-query';
import Form from '@cloudscape-design/components/form';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { UNCHANGED, type Unchanged } from './changed-values';
import { useFormFlash } from '../../../shell/use-form-flash';

interface EditResourceFormProps<Input> {
  /** Groups the messages of the form, so a success replaces an earlier failure. */
  flashId: string;
  update: UseMutationResult<unknown, ApiError, Input>;
  /**
   * The change to save, null while a field is invalid, or UNCHANGED when there is nothing to save.
   */
  toInput: () => Input | null | Unchanged;
  successText: string;
  failureHeader: string;
  /** The page that opens when the form closes. */
  returnPath: string;
  submitLabel?: string;
  /** The form's containers. Errors show after the first submit. */
  children: (showErrors: boolean) => ReactNode;
}

/** The form of a page that changes one resource. Use it inside a ResourceDetailLayout. */
export function EditResourceForm<Input>({
  flashId,
  update,
  toInput,
  successText,
  failureHeader,
  returnPath,
  submitLabel = 'Save changes',
  children,
}: EditResourceFormProps<Input>) {
  const navigate = useNavigate();
  const flash = useFormFlash(flashId);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    const input = toInput();
    if (input === null || update.isPending) return;
    if (input === UNCHANGED) {
      navigate(returnPath);
      return;
    }
    update.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(successText);
        navigate(returnPath);
      },
      onError: (error) => {
        flash.reportFailure(error, failureHeader);
        // The answer can be about one field
        focusInvalidField(form);
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={update.isPending}
            onCancel={() => navigate(returnPath)}
          />
        }
      >
        <SpaceBetween size="l">{children(hasSubmitted)}</SpaceBetween>
      </Form>
    </form>
  );
}
