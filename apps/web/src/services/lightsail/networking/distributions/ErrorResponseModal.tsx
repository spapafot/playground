import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useEditForm } from '../../../../api/use-edit-form';
import { saveFailure } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import { errorsOfChanges } from '../../../../utils/edited-form';
import { lightsailQueryKeys } from '../../lightsail-queries';
import {
  describeErrorResponse,
  ERROR_CODES,
  ERROR_RESPONSE_TYPE_LABELS,
  type ErrorResponseErrors,
  errorResponseErrors,
  type ErrorResponseType,
  RESPONSE_CODES,
  toErrorResponseDraft,
  toErrorResponseInput,
} from '../error-response-form';
import { useSaveErrorResponse } from '../networking-queries';
import type { DistributionErrorResponse, DistributionSummary } from '../networking-types';

interface ErrorResponseModalProps {
  distribution: DistributionSummary;
  /** The code of the entry to edit; omit to add one. */
  editedCode?: number;
  onDismiss: () => void;
}

function findResponse(
  { errorResponses }: DistributionSummary,
  errorCode: number | null | undefined,
): DistributionErrorResponse | undefined {
  return errorResponses.find((response) => response.errorCode === errorCode);
}

/** A stored code that is not among the offered ones is still shown. */
function selectedCode(code: string | null): SelectProps.Option | null {
  return code === null ? null : { value: code, label: code };
}

/** "Add custom error response" and "Edit error response" (built without a capture). */
export function ErrorResponseModal({
  distribution,
  editedCode,
  onDismiss,
}: ErrorResponseModalProps) {
  const isEditing = editedCode !== undefined;
  const form = useEditForm(
    lightsailQueryKeys.distribution(distribution.name),
    distribution,
    (state) => toErrorResponseDraft(findResponse(state, editedCode)),
    // The code and its answer are one statement, so the entry stays as the user sees it
    { reapply: (_opened, current) => current },
  );
  const { values: draft, change } = form;
  const [isSubmitted, setSubmitted] = useState(false);
  const saveResponse = useSaveErrorResponse();
  const { notify } = useNotifications();
  const draftErrors = isEditing
    ? errorsOfChanges(errorResponseErrors(draft), draft, form.firstOpened, {
        responsePagePath: ['type', 'responsePagePath'],
        responseCode: ['type', 'responseCode'],
      })
    : errorResponseErrors(draft);
  const errors: ErrorResponseErrors = isSubmitted ? draftErrors : {};
  const targetCode = editedCode ?? draft.errorCode;
  const stored = findResponse(form.state, targetCode);

  function save(): void {
    setSubmitted(true);
    if (Object.keys(draftErrors).length > 0 || targetCode === null) return;
    if (isEditing && !form.hasChanged && isSameValue(form.opened, draft)) {
      onDismiss();
      return;
    }
    saveResponse.mutate(
      {
        name: distribution.name,
        errorCode: targetCode,
        errorResponse: toErrorResponseInput(draft),
        loaded: stored ?? null,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Saved the error response for ${draft.errorCode ?? targetCode}.`,
          });
          onDismiss();
        },
        onError: (error) => {
          form.reloadAfter(error);
        },
      },
    );
  }

  return (
    <FormModal
      header={isEditing ? 'Edit error response' : 'Add custom error response'}
      saveLabel={isEditing ? 'Save' : 'Add'}
      saving={saveResponse.isPending}
      error={saveFailure(saveResponse.error, 'Failed to save the error response')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Error response type">
          <RadioGroup
            ariaLabel="Error response type"
            value={draft.type}
            onChange={({ detail }) => change({ type: detail.value as ErrorResponseType })}
            items={[
              {
                value: 'default',
                label: ERROR_RESPONSE_TYPE_LABELS.default,
                description:
                  'Viewers get the error of the origin. You choose how long it is cached.',
              },
              {
                value: 'custom',
                label: ERROR_RESPONSE_TYPE_LABELS.custom,
                description: 'Viewers get a page of the bucket, with the code that you choose.',
              },
            ]}
          />
        </FormField>
        <FormField
          label="HTTP error code"
          description="The error of the origin that this response is for."
          errorText={errors.errorCode}
        >
          <Select
            ariaLabel="HTTP error code"
            placeholder="Choose an error code"
            selectedOption={selectedCode(draft.errorCode === null ? null : String(draft.errorCode))}
            options={ERROR_CODES.map((code) => ({
              value: String(code),
              label: String(code),
              disabled: code !== editedCode && findResponse(form.state, code) !== undefined,
              disabledReason: 'This error code has a response.',
            }))}
            onChange={({ detail }) => change({ errorCode: Number(detail.selectedOption.value) })}
          />
        </FormField>
        <FormField
          label="Minimum TTL (seconds)"
          description="How long the distribution keeps the error before it asks the origin again."
          constraintText="0 to 31,536,000 seconds."
          errorText={errors.minimumTtl}
        >
          <Input
            type="number"
            inputMode="numeric"
            ariaLabel="Minimum TTL (seconds)"
            value={draft.minimumTtl}
            onChange={({ detail }) => change({ minimumTtl: detail.value })}
          />
        </FormField>
        {draft.type === 'custom' && (
          <FormField
            label="Response path"
            description="The page in the bucket that viewers get."
            constraintText="Starts with /, without spaces, #, % and ^."
            errorText={errors.responsePagePath}
          >
            <Input
              ariaLabel="Response path"
              placeholder="/404.html"
              value={draft.responsePagePath}
              onChange={({ detail }) => change({ responsePagePath: detail.value })}
            />
          </FormField>
        )}
        {draft.type === 'custom' && (
          <FormField
            label="HTTP response code"
            description="The code that viewers get with the page."
            errorText={errors.responseCode}
          >
            <Select
              ariaLabel="HTTP response code"
              placeholder="Choose a response code"
              selectedOption={selectedCode(draft.responseCode)}
              options={RESPONSE_CODES.map((code) => ({ value: code, label: code }))}
              onChange={({ detail }) =>
                change({ responseCode: detail.selectedOption.value ?? null })
              }
            />
          </FormField>
        )}
        {form.hasChanged && targetCode !== null && (isEditing || stored) && (
          <ChangedElsewhereAlert setting={`The error response for ${targetCode}`}>
            {stored
              ? `Saving again replaces the stored one: ${describeErrorResponse(stored)}.`
              : 'It was deleted, and saving again adds it.'}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
