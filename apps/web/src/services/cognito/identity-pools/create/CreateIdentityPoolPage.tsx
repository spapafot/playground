import SpaceBetween from '@cloudscape-design/components/space-between';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormWizard } from '../../../../components/FormWizard';
import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications } from '../../../../shell/notifications';
import { cognitoPaths } from '../../cognito-paths';
import type { ProviderKind } from '../identity-pool-types';
import { identityPoolsPaths } from '../identity-pools-paths';
import { useCreateIdentityPool } from '../identity-pools-queries';
import { isRoleNameTaken } from '../role-form';
import {
  type CreateIdentityPoolValues,
  initialValues,
  isStepValid,
  type ProviderDraft,
  type StepId,
  stepIds,
  toCreateInput,
  validateTrust,
} from './create-identity-pool-form';
import { PermissionsStep } from './PermissionsStep';
import { PropertiesStep } from './PropertiesStep';
import { ProvidersStep } from './ProvidersStep';
import { ReviewStep } from './ReviewStep';
import { TrustStep } from './TrustStep';

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

const STEP_TEXTS: Record<StepId, { title: string; description?: string }> = {
  trust: { title: 'Configure identity pool trust' },
  permissions: {
    title: 'Configure permissions',
    description:
      "Each Amazon Cognito identity pool can have a default AWS Identity and Access Management (IAM) role for authenticated and unauthenticated identities. If you don't change the default authenticated role for an identity provider, your users will receive credentials for the authenticated identities role.",
  },
  providers: {
    title: 'Connect identity providers',
    description:
      'Amazon Cognito issues credentials for SAML assertions and tokens from trusted identity providers (IdPs). When you trust an Amazon Cognito user pool that uses third-party IdPs, you only need to configure trust between your user pool and identity pool.',
  },
  properties: { title: 'Configure properties' },
  review: { title: 'Review and create' },
};

export function CreateIdentityPoolPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createPool = useCreateIdentityPool();
  const [values, setValues] = useState(initialValues);
  const [activeStep, setActiveStep] = useState<StepId>('trust');
  // A step shows its errors once the user has tried to leave it
  const [checkedSteps, setCheckedSteps] = useState<ReadonlySet<StepId>>(new Set());
  const steps = stepIds(values);
  const failure = dialogFailure(createPool.error, 'Failed to create identity pool');

  function change(changes: Partial<CreateIdentityPoolValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function changeProvider(kind: ProviderKind, draft: ProviderDraft): void {
    setValues((current) => ({
      ...current,
      providers: { ...current.providers, [kind]: draft },
    }));
  }

  /** Opens the step, or the first step before it that is not valid. Answers whether it did. */
  function open(step: StepId): boolean {
    const stepsBefore = steps.slice(0, steps.indexOf(step));
    const invalidStep = stepsBefore.find((candidate) => !isStepValid(candidate, values));
    setCheckedSteps((current) => new Set([...current, ...stepsBefore]));
    setActiveStep(invalidStep ?? step);
    return invalidStep === undefined;
  }

  function goTo(step: StepId): void {
    createPool.reset();
    if (steps.indexOf(step) <= steps.indexOf(activeStep)) setActiveStep(step);
    else open(step);
  }

  function submit(): void {
    if (!open('review')) return;
    createPool.mutate(toCreateInput(values), {
      onSuccess: (pool) => {
        notify({ type: 'success', content: `Identity pool ${pool.name} created.` });
        navigate(identityPoolsPaths.pool(pool.id));
      },
      // The field with the name shows the refusal
      onError: (error) => {
        if (isRoleNameTaken(error)) setActiveStep('permissions');
      },
    });
  }

  const contents: Record<StepId, () => ReactNode> = {
    trust: () => (
      <TrustStep
        values={values}
        errors={checkedSteps.has('trust') ? validateTrust(values) : {}}
        onChange={change}
      />
    ),
    permissions: () => (
      <PermissionsStep
        values={values}
        showErrors={checkedSteps.has('permissions')}
        createError={createPool.error}
        onChange={change}
      />
    ),
    providers: () => (
      <ProvidersStep
        values={values}
        showErrors={checkedSteps.has('providers')}
        onChange={changeProvider}
      />
    ),
    properties: () => (
      <PropertiesStep
        values={values}
        showErrors={checkedSteps.has('properties')}
        onChange={change}
      />
    ),
    review: () => (
      <SpaceBetween size="l">
        <ReviewStep values={values} onEdit={goTo} />
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    ),
  };

  return (
    <FormWizard
      steps={steps.map((step) => ({
        ...STEP_TEXTS[step],
        info: <InfoLink topic={STEP_TEXTS[step].title} />,
        content: contents[step](),
      }))}
      activeStepIndex={steps.indexOf(activeStep)}
      i18nStrings={I18N_STRINGS}
      submitButtonText="Create identity pool"
      isLoadingNextStep={createPool.isPending}
      onNavigate={({ detail }) => {
        const step = steps[detail.requestedStepIndex];
        if (step) goTo(step);
      }}
      onCancel={() => navigate(cognitoPaths.identityPools)}
      onSubmit={submit}
    />
  );
}
