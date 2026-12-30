import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useRef, useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { EVENT_LABELS, VIEWER_FUNCTION_FIELDS } from '../behaviors/function-choice';
import { behaviorLabel } from '../cloudfront-format';
import { useDistribution, useDistributions } from '../cloudfront-queries';
import type { Behavior, ViewerEventField } from '../cloudfront-types';
import { useAddAssociation } from './function-queries';

/** The option value of the default behavior, whose pattern is null. No pattern is empty. */
const DEFAULT_BEHAVIOR = '';

/** Why the behavior can't run one more function, or nothing when it can. */
function takenReason(behavior: Behavior, event: ViewerEventField): string | undefined {
  if (behavior[event]) return 'Runs a function for this event already.';
  return VIEWER_FUNCTION_FIELDS.some((field) => behavior[field]?.kind === 'lambda')
    ? 'Runs a Lambda@Edge function for a viewer event.'
    : undefined;
}

interface AddAssociationModalProps {
  functionName: string;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function AddAssociationModal({ functionName, onDismiss }: AddAssociationModalProps) {
  const { notify } = useNotifications();
  const add = useAddAssociation(functionName);
  const distributions = useDistributions();
  const [distributionId, setDistributionId] = useState('');
  const distribution = useDistribution(distributionId);
  const [event, setEvent] = useState<ViewerEventField>('viewerRequestFunction');
  const [pattern, setPattern] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const behaviors = (distribution.data?.behaviors ?? []).map((behavior) => {
    const reason = takenReason(behavior, event);
    return {
      value: behavior.pathPattern ?? DEFAULT_BEHAVIOR,
      label: behaviorLabel(behavior.pathPattern),
      disabled: reason !== undefined,
      disabledReason: reason,
    };
  });
  const behavior = behaviors.find(({ value }) => value === pattern);

  function save(): void {
    setHasSubmitted(true);
    if (!distributionId || !behavior || behavior.disabled) {
      if (fieldsRef.current) focusInvalidField(fieldsRef.current);
      return;
    }
    add.mutate(
      {
        distributionId,
        event,
        pathPattern: behavior.value === DEFAULT_BEHAVIOR ? null : behavior.value,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The function was associated with ${distributionId}, ${behavior.label}.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Add association"
      saveLabel="Add association"
      saving={add.isPending}
      error={dialogFailure(add.error, 'Failed to add association')}
      fieldsRef={fieldsRef}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Distribution"
          errorText={hasSubmitted && !distributionId ? 'Choose a distribution.' : undefined}
        >
          <Select
            selectedOption={distributionId ? { value: distributionId } : null}
            options={(distributions.data ?? []).map(({ id, name, description }) => ({
              value: id,
              description: name ?? (description || undefined),
            }))}
            placeholder="Choose a distribution"
            filteringType="auto"
            statusType={
              distributions.isPending ? 'loading' : distributions.isError ? 'error' : 'finished'
            }
            loadingText="Loading distributions"
            errorText="The distributions could not be loaded."
            recoveryText="Retry"
            onLoadItems={() => distributions.isError && void distributions.refetch()}
            empty="No distributions"
            onChange={({ detail }) => {
              setDistributionId(detail.selectedOption.value ?? '');
              setPattern(null);
            }}
          />
        </FormField>
        <FormField label="Event type">
          <Select
            selectedOption={{ value: event, label: EVENT_LABELS[event] }}
            options={VIEWER_FUNCTION_FIELDS.map((value) => ({
              value,
              label: EVENT_LABELS[value],
            }))}
            onChange={({ detail }) => setEvent(detail.selectedOption.value as ViewerEventField)}
          />
        </FormField>
        <FormField
          label="Cache behavior"
          errorText={
            (hasSubmitted && !behavior ? 'Choose a cache behavior.' : undefined) ??
            behavior?.disabledReason
          }
        >
          <Select
            selectedOption={behavior ?? null}
            options={behaviors}
            placeholder="Choose a cache behavior"
            disabled={!distributionId}
            statusType={distribution.isError ? 'error' : distribution.data ? 'finished' : 'loading'}
            loadingText="Loading cache behaviors"
            errorText="The cache behaviors could not be loaded."
            recoveryText="Retry"
            onLoadItems={() => distribution.isError && void distribution.refetch()}
            onChange={({ detail }) => setPattern(detail.selectedOption.value ?? null)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
