import { useNavigate } from 'react-router-dom';

import { useNotifications } from '../../../../shell/notifications';
import { safeguardsPaths } from '../safeguards-paths';
import { useCreateGuardrail } from '../safeguards-queries';
import {
  defaultGuardrailValues,
  toGuardrailInput,
  type GuardrailFormValues,
} from './guardrail-form';
import { GuardrailWizard } from './wizard/GuardrailWizard';

/** "Create guardrail", from 34-create-guardrail.html (step 1; the other steps without a capture). */
export function CreateGuardrailPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createGuardrail = useCreateGuardrail();

  function submit(values: GuardrailFormValues): void {
    createGuardrail.mutate(toGuardrailInput(values, true), {
      onSuccess: (guardrail) => {
        notify({ type: 'success', content: `Guardrail ${guardrail.name} created.` });
        navigate(safeguardsPaths.guardrail(guardrail.id));
      },
    });
  }

  return (
    <GuardrailWizard
      mode="create"
      initialValues={defaultGuardrailValues()}
      isSubmitting={createGuardrail.isPending}
      errorText={createGuardrail.error?.message}
      onSubmit={submit}
      onCancel={() => navigate(safeguardsPaths.guardrails)}
    />
  );
}
