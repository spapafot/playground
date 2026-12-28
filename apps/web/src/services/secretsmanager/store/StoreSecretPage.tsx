import type { WizardProps } from '@cloudscape-design/components/wizard';
import { type SetStateAction, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { RotationFields } from '../components/RotationFields';
import type { PolicyEdit } from '../policy-edit';
import { validateRotationDraft } from '../rotation-form';
import { secretsManagerApi } from '../secretsmanager-api';
import { secretsManagerPaths } from '../secretsmanager-paths';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import type { CreateSecretInput, RotationInput } from '../secretsmanager-types';
import { ConfigureSecretStep } from './ConfigureSecretStep';
import { ReviewStep } from './ReviewStep';
import { SecretTypeStep } from './SecretTypeStep';
import {
  buildCreateSecretInput,
  buildRotationInput,
  createDefaultForm,
  findInvalidStep,
  hasRotationStrategy,
  rotationOf,
  STEP_INDEX,
  STEP_TITLES,
  type StoreSecretForm,
  validateConfigureStep,
  validateSecretTypeStep,
} from './store-secret-model';

const HTTP_CONFLICT = 409;
const STRATEGY_NOTE =
  'With alternating users, the key masterarn in the value of your secret holds the ARN of the secret that performs rotation.';

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

interface StoreSecretRequest {
  input: CreateSecretInput;
  policy: string | null;
  rotation: RotationInput | null;
}

interface StoreSecretResult {
  name: string;
  /** The message of a follow-up call that failed after the secret was stored. */
  policyError: string | null;
  rotationError: string | null;
}

async function failureMessage(call: () => Promise<void>): Promise<string | null> {
  try {
    await call();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * The spec's store sequence: CreateSecret, then the resource policy and the rotation. Only the
 * create can fail the whole request; the follow-ups report what they could not apply.
 */
async function storeSecret({
  input,
  policy,
  rotation,
}: StoreSecretRequest): Promise<StoreSecretResult> {
  const created = await secretsManagerApi.createSecret(input);
  const policyError = policy
    ? await failureMessage(() => secretsManagerApi.putPolicy(created.name, { policy }))
    : null;
  const rotationError = rotation
    ? await failureMessage(() => secretsManagerApi.configureRotation(created.name, rotation))
    : null;
  return { name: created.name, policyError, rotationError };
}

export function StoreSecretPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const store = useSecretsManagerMutation(storeSecret, (request) => [request.input.name]);
  const [form, setForm] = useState<StoreSecretForm>(createDefaultForm);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.secretType);
  // A step shows its errors once the user has tried to leave it with "Next" or "Store"
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());
  const [rejectedName, setRejectedName] = useState<{ name: string; message: string } | null>(null);

  function change(changes: Partial<StoreSecretForm>): void {
    setForm((current) => ({ ...current, ...changes }));
  }

  function changePolicyEdit(update: SetStateAction<PolicyEdit | null>): void {
    setForm((current) => ({
      ...current,
      policyEdit: typeof update === 'function' ? update(current.policyEdit) : update,
    }));
  }

  function markValidated(stepIndex: number): void {
    setValidatedSteps((current) => new Set([...current, stepIndex]));
  }

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex <= activeStepIndex) {
      setActiveStepIndex(requestedStepIndex);
      return;
    }
    markValidated(activeStepIndex);
    const invalidStep = findInvalidStep(form, requestedStepIndex);
    if (invalidStep !== undefined) markValidated(invalidStep);
    setActiveStepIndex(invalidStep ?? requestedStepIndex);
  }

  function submit(): void {
    const invalidStep = findInvalidStep(form);
    if (invalidStep !== undefined) {
      markValidated(invalidStep);
      setActiveStepIndex(invalidStep);
      return;
    }
    const request: StoreSecretRequest = {
      input: buildCreateSecretInput(form),
      policy: form.policy,
      rotation: buildRotationInput(form),
    };
    store.mutate(request, {
      onSuccess: ({ name, policyError, rotationError }) => {
        notify({ type: 'success', content: `Secret ${name} stored.` });
        if (policyError) {
          notify({
            type: 'error',
            content: `The secret was stored, but its resource policy was not saved: ${policyError}`,
          });
        }
        if (rotationError) {
          notify({
            type: 'error',
            content: `The secret was stored, but its rotation was not configured: ${rotationError}`,
          });
        }
        navigate(secretsManagerPaths.secret(name));
      },
      onError: (error) => {
        if (error.status === HTTP_CONFLICT) {
          setRejectedName({ name: request.input.name, message: error.message });
          setActiveStepIndex(STEP_INDEX.configure);
          return;
        }
        reportError(error, 'Failed to store secret');
      },
    });
  }

  const showsErrors = (stepIndex: number) => validatedSteps.has(stepIndex);
  const configureErrors = showsErrors(STEP_INDEX.configure) ? validateConfigureStep(form) : null;
  const nameRejected = rejectedName !== null && rejectedName.name === form.name.trim();
  const shownConfigureErrors = nameRejected
    ? {
        ...(configureErrors ?? { hasUnsavedPolicy: false, tagKeys: [], replicas: [] }),
        name: rejectedName.message,
      }
    : configureErrors;

  const steps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.secretType],
      content: (
        <SecretTypeStep
          form={form}
          errors={showsErrors(STEP_INDEX.secretType) ? validateSecretTypeStep(form) : {}}
          showErrors={showsErrors(STEP_INDEX.secretType)}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.configure],
      content: (
        <ConfigureSecretStep
          form={form}
          errors={shownConfigureErrors}
          onChange={change}
          onPolicyEditChange={changePolicyEdit}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.rotation],
      isOptional: true,
      content: (
        <RotationFields
          hasInfoLinks
          draft={form.rotation}
          errors={showsErrors(STEP_INDEX.rotation) ? validateRotationDraft(rotationOf(form)) : {}}
          onChange={(rotation) => change({ rotation })}
          strategy={hasRotationStrategy(form) ? { note: STRATEGY_NOTE } : undefined}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.review],
      content: <ReviewStep form={form} />,
    },
  ];

  return (
    <FormWizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={I18N_STRINGS}
      submitButtonText="Store"
      isLoadingNextStep={store.isPending}
      onNavigate={({ detail }) => navigateTo(detail)}
      onCancel={() => navigate(secretsManagerPaths.secrets)}
      onSubmit={submit}
    />
  );
}
