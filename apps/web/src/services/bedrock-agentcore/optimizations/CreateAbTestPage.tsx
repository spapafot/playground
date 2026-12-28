import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../../../components/use-wizard-steps';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { agentCorePaths } from '../agentcore-paths';
import { suggestRoleName } from '../components/service-role';
import { ROLE_NAME_PREFIX, toCreateAbTestInput } from './ab-test-form';
import { AbTestDetailsStep } from './AbTestDetailsStep';
import { ControlAndVariantStep } from './ControlAndVariantStep';
import {
  type CreateAbTestForm,
  isStepValid,
  newCreateAbTestForm,
  STEP_INDEX,
  STEP_TITLES,
  validateCreateAbTestForm,
} from './create-ab-test-form';
import { AB_TEST_LIMITATION } from './optimizations-format';
import { optimizationsPaths } from './optimizations-paths';
import { useCreateAbTest } from './optimizations-queries';
import { ReviewAbTestStep } from './ReviewAbTestStep';

export function CreateAbTestPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createAbTest = useCreateAbTest();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [form, setForm] = useState<CreateAbTestForm>(() => newCreateAbTestForm(defaultRoleName));
  const steps = useWizardSteps((stepIndex) => isStepValid(form, stepIndex), STEP_INDEX.review);
  const errors = validateCreateAbTestForm(form);

  function change(changes: Partial<CreateAbTestForm>): void {
    setForm((current) => ({ ...current, ...changes }));
  }

  function create(): void {
    createAbTest.mutate(toCreateAbTestInput(form), {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `A/B test ${name} created.` });
        navigate(optimizationsPaths.abTest(id));
      },
      onError: (error) => reportError(error, 'Failed to create A/B test'),
    });
  }

  const stepProps = (stepIndex: number) => ({
    form,
    errors: steps.showsErrors(stepIndex) ? errors : null,
    onChange: change,
  });
  const wizardSteps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.details],
      description: AB_TEST_LIMITATION,
      content: (
        <AbTestDetailsStep {...stepProps(STEP_INDEX.details)} defaultRoleName={defaultRoleName} />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.variants],
      content: <ControlAndVariantStep {...stepProps(STEP_INDEX.variants)} />,
    },
    {
      title: STEP_TITLES[STEP_INDEX.review],
      content: <ReviewAbTestStep form={form} />,
    },
  ];

  return (
    <FormWizard
      steps={wizardSteps}
      activeStepIndex={steps.activeStepIndex}
      i18nStrings={WIZARD_I18N_STRINGS}
      submitButtonText="Create"
      isLoadingNextStep={createAbTest.isPending}
      onNavigate={({ detail }) => steps.navigate(detail.requestedStepIndex)}
      onCancel={() => navigate(agentCorePaths.optimizations)}
      onSubmit={() => steps.submit(create)}
    />
  );
}
