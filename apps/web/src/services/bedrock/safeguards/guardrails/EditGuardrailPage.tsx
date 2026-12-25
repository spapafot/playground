import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { freshData } from '../../../../api/fresh-data';
import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { isMissingResource } from '../../bedrock-errors';
import { safeguardsPaths } from '../safeguards-paths';
import { guardrailKeys, useGuardrail, useUpdateGuardrail } from '../safeguards-queries';
import type { Guardrail, GuardrailChanges } from '../safeguards-types';
import { ChangedGuardrailAlert } from './ChangedGuardrailAlert';
import {
  changedGuardrailFields,
  GUARDRAIL_STEP,
  listsChangedElsewhere,
  loadedLists,
  valuesFromGuardrail,
  type GuardrailFormValues,
} from './guardrail-form';
import { GuardrailWizard } from './wizard/GuardrailWizard';

/** The step a details page section's Edit asked for (?step=<n>), or the first one. */
function stepFrom(searchParams: URLSearchParams): number {
  const step = Number(searchParams.get('step'));
  return Number.isInteger(step) && step >= GUARDRAIL_STEP.details && step <= GUARDRAIL_STEP.review
    ? step
    : GUARDRAIL_STEP.details;
}

interface EditGuardrailFormProps {
  guardrail: Guardrail;
  initialStepIndex: number;
}

function EditGuardrailForm({ guardrail, initialStepIndex }: EditGuardrailFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateGuardrail = useUpdateGuardrail(guardrail.id);
  // Kept from the start: a background refetch must not make a change from elsewhere look like the
  // user's own
  const [openedGuardrail] = useState(guardrail);
  const [initialValues] = useState(() => valuesFromGuardrail(guardrail));
  const loadedGuardrail = useLoadedState(guardrailKeys.guardrail(guardrail.id), guardrail);
  const [refusedChanges, setRefusedChanges] = useState<GuardrailChanges>({});
  const failure = saveFailure(updateGuardrail.error, 'Failed to update guardrail');

  function close(): void {
    navigate(safeguardsPaths.guardrail(guardrail.id));
  }

  function submit(values: GuardrailFormValues): void {
    const changes = changedGuardrailFields(initialValues, values);
    if (Object.keys(changes).length === 0) {
      close();
      return;
    }
    updateGuardrail.mutate(
      { ...changes, loaded: loadedLists(loadedGuardrail.state, changes) },
      {
        onSuccess: (updated) => {
          notify({ type: 'success', content: `Guardrail ${updated.name} updated.` });
          close();
        },
        onError: (error) => {
          if (loadedGuardrail.reloadAfter(error)) setRefusedChanges(changes);
        },
      },
    );
  }

  return (
    <GuardrailWizard
      mode="edit"
      initialValues={initialValues}
      initialStepIndex={initialStepIndex}
      isSubmitting={updateGuardrail.isPending}
      errorText={failure?.content}
      notice={
        loadedGuardrail.hasChanged && (
          <ChangedGuardrailAlert
            stored={loadedGuardrail.state}
            lists={listsChangedElsewhere(openedGuardrail, loadedGuardrail.state, refusedChanges)}
          />
        )
      }
      onSubmit={submit}
      onCancel={close}
    />
  );
}

/** Built without a capture: the create wizard on the working draft (UpdateGuardrail). */
export function EditGuardrailPage() {
  const { guardrailId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const query = useGuardrail(guardrailId);
  const { error, refetch } = query;
  const guardrail = freshData(query);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Guardrail not found"
        message={`No guardrail has the ID ${guardrailId}.`}
        backHref={safeguardsPaths.guardrails}
        backText="View guardrails"
      />
    );
  }
  if (guardrail) {
    return <EditGuardrailForm guardrail={guardrail} initialStepIndex={stepFrom(searchParams)} />;
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="guardrail" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading guardrail" />;
}
