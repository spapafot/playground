import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { safeguardsPaths } from '../safeguards-paths';
import { useGuardrail, useUpdateGuardrail } from '../safeguards-queries';
import {
  GUARDRAIL_STEP,
  toGuardrailInput,
  valuesFromGuardrail,
  type GuardrailFormValues,
} from './guardrail-form';
import { GuardrailWizard } from './wizard/GuardrailWizard';
import { isMissingResource } from '../../bedrock-errors';

/** The step a details page section's Edit asked for (?step=<n>), or the first one. */
function stepFrom(searchParams: URLSearchParams): number {
  const step = Number(searchParams.get('step'));
  return Number.isInteger(step) && step >= GUARDRAIL_STEP.details && step <= GUARDRAIL_STEP.review
    ? step
    : GUARDRAIL_STEP.details;
}

/** Built without a capture: the create wizard on the working draft (UpdateGuardrail). */
export function EditGuardrailPage() {
  const { guardrailId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: guardrail, error, isPending, refetch } = useGuardrail(guardrailId);
  const updateGuardrail = useUpdateGuardrail(guardrailId);
  const detailsPath = safeguardsPaths.guardrail(guardrailId);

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
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="guardrail" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading guardrail" />;

  function submit(values: GuardrailFormValues): void {
    updateGuardrail.mutate(toGuardrailInput(values, false), {
      onSuccess: (updated) => {
        notify({ type: 'success', content: `Guardrail ${updated.name} updated.` });
        navigate(detailsPath);
      },
      onError: (updateError) => reportError(updateError, 'Failed to update guardrail'),
    });
  }

  return (
    <GuardrailWizard
      mode="edit"
      initialValues={valuesFromGuardrail(guardrail)}
      initialStepIndex={stepFrom(searchParams)}
      isSubmitting={updateGuardrail.isPending}
      onSubmit={submit}
      onCancel={() => navigate(detailsPath)}
    />
  );
}
