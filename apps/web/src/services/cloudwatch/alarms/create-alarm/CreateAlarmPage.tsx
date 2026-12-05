import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { useCreateAlarm } from '../alarms-queries';
import { ActionsStep } from './ActionsStep';
import {
  STEP_INDEX,
  STEP_TITLES,
  createInitialValues,
  isStepValid,
  toCreateInput,
  validateActionsStep,
  validateDetailsStep,
  validateMetricStep,
  type AlarmWizardValues,
} from './create-alarm-model';
import { DetailsStep } from './DetailsStep';
import { MetricStep } from './MetricStep';
import { ReviewStep } from './ReviewStep';

const LAST_STEP_INDEX = STEP_INDEX.review;

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  skipToButtonLabel: (targetStep) => `Skip to ${targetStep.title}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

/** Create alarm, a four-step wizard (captures 03 and 11 for step 1, the rest by convention). */
export function CreateAlarmPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createAlarm = useCreateAlarm();
  const [values, setValues] = useState<AlarmWizardValues>(createInitialValues);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.metric);
  // A step shows its errors once the user has tried to leave it
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());

  function change(changes: Partial<AlarmWizardValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function findInvalidStep(targetStepIndex: number): number | undefined {
    for (let stepIndex = STEP_INDEX.metric; stepIndex < targetStepIndex; stepIndex += 1) {
      if (!isStepValid(stepIndex, values)) return stepIndex;
    }
    return undefined;
  }

  function goToStep({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex <= activeStepIndex) {
      setActiveStepIndex(requestedStepIndex);
      return;
    }
    const checkedSteps = Array.from(
      { length: requestedStepIndex - activeStepIndex },
      (_unused, offset) => activeStepIndex + offset,
    );
    setValidatedSteps((current) => new Set([...current, ...checkedSteps]));
    setActiveStepIndex(findInvalidStep(requestedStepIndex) ?? requestedStepIndex);
  }

  function submit(): void {
    const invalidStep = findInvalidStep(LAST_STEP_INDEX);
    if (invalidStep !== undefined) {
      setValidatedSteps((current) => new Set([...current, invalidStep]));
      setActiveStepIndex(invalidStep);
      return;
    }
    const input = toCreateInput(values);
    createAlarm.mutate(input, {
      onSuccess: (alarm) => {
        notify({ type: 'success', content: `Successfully created alarm ${alarm.name}.` });
        navigate(cloudwatchPaths.alarms);
      },
      onError: (error) => reportError(error, `Failed to create alarm ${input.name}`),
    });
  }

  const showsErrors = (stepIndex: number) => validatedSteps.has(stepIndex);

  const steps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.metric],
      content: (
        <MetricStep
          values={values}
          errors={showsErrors(STEP_INDEX.metric) ? validateMetricStep(values) : {}}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.actions],
      content: (
        <ActionsStep
          notifications={values.notifications}
          errors={showsErrors(STEP_INDEX.actions) ? validateActionsStep(values) : []}
          onChange={(notifications) => change({ notifications })}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.details],
      content: (
        <DetailsStep
          values={values}
          errors={showsErrors(STEP_INDEX.details) ? validateDetailsStep(values) : {}}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.review],
      content: <ReviewStep values={values} onEdit={setActiveStepIndex} />,
    },
  ];

  return (
    <Wizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={I18N_STRINGS}
      submitButtonText="Create alarm"
      isLoadingNextStep={createAlarm.isPending}
      onNavigate={({ detail }) => goToStep(detail)}
      onCancel={() => navigate(cloudwatchPaths.alarms)}
      onSubmit={submit}
    />
  );
}
