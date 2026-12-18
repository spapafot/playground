import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { useAlarms, useCreateAlarm, useUpdateAlarm } from '../alarms-queries';
import type { AlarmSummary } from '../alarms-types';
import { ActionsStep } from './ActionsStep';
import {
  STEP_INDEX,
  STEP_TITLES,
  createInitialValues,
  isStepValid,
  metricWatchesInstance,
  toAlarmSettings,
  toCreateInput,
  validateActionsStep,
  validateDetailsStep,
  validateMetricStep,
  valuesFromAlarm,
  type AlarmWizardValues,
  type NameCheck,
} from './create-alarm-model';
import { DetailsStep } from './DetailsStep';
import { MetricStep } from './MetricStep';
import { ReviewStep } from './ReviewStep';

const LAST_STEP_INDEX = STEP_INDEX.review;
const HTTP_CONFLICT = 409;

export const WIZARD_I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  skipToButtonLabel: (targetStep) => `Skip to ${targetStep.title}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

interface AlarmWizardProps {
  /** The metric alarm to edit; without one the wizard creates an alarm. */
  alarm?: AlarmSummary;
}

/**
 * Create alarm, a four-step wizard (captures 03 and 11 for step 1, the rest by convention). With
 * an alarm it edits that alarm: every setting but the name, which CloudWatch can't change.
 */
export function AlarmWizard({ alarm }: AlarmWizardProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const isEdit = alarm !== undefined;
  const createAlarm = useCreateAlarm();
  const updateAlarm = useUpdateAlarm(alarm?.name ?? '');
  const alarms = useAlarms();
  const [values, setValues] = useState<AlarmWizardValues>(() =>
    alarm ? valuesFromAlarm(alarm) : createInitialValues(),
  );
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.metric);
  // A step shows its errors once the user has tried to leave it
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());
  // Names the API refused as taken, in case the list was out of date
  const [refusedNames, setRefusedNames] = useState<ReadonlySet<string>>(new Set());
  const nameCheck: NameCheck = useMemo(
    () => ({
      takenNames: isEdit
        ? new Set()
        : new Set([...(alarms.data ?? []).map((existing) => existing.name), ...refusedNames]),
    }),
    [alarms.data, isEdit, refusedNames],
  );
  const exitPath = alarm ? cloudwatchPaths.alarm(alarm.name) : cloudwatchPaths.alarms;

  function change(changes: Partial<AlarmWizardValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function findInvalidStep(targetStepIndex: number): number | undefined {
    for (let stepIndex = STEP_INDEX.metric; stepIndex < targetStepIndex; stepIndex += 1) {
      if (!isStepValid(stepIndex, values, nameCheck)) return stepIndex;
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

  function showNameTaken(name: string): void {
    setRefusedNames((current) => new Set([...current, name]));
    setValidatedSteps((current) => new Set([...current, STEP_INDEX.details]));
    setActiveStepIndex(STEP_INDEX.details);
  }

  function submit(): void {
    const invalidStep = findInvalidStep(LAST_STEP_INDEX);
    if (invalidStep !== undefined) {
      setValidatedSteps((current) => new Set([...current, invalidStep]));
      setActiveStepIndex(invalidStep);
      return;
    }
    if (alarm) {
      updateAlarm.mutate(toAlarmSettings(values), {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated alarm ${alarm.name}.` });
          navigate(cloudwatchPaths.alarm(alarm.name));
        },
        onError: (error) => reportError(error, `Failed to update alarm ${alarm.name}`),
      });
      return;
    }
    const input = toCreateInput(values);
    createAlarm.mutate(input, {
      onSuccess: (created) => {
        notify({ type: 'success', content: `Successfully created alarm ${created.name}.` });
        navigate(cloudwatchPaths.alarms);
      },
      onError: (error: ApiError) => {
        if (error.status === HTTP_CONFLICT) {
          showNameTaken(input.name);
          return;
        }
        reportError(error, `Failed to create alarm ${input.name}`);
      },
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
          actions={values.actions}
          keptActions={values.keptActions}
          errors={showsErrors(STEP_INDEX.actions) ? validateActionsStep(values) : []}
          watchesInstance={metricWatchesInstance(values)}
          onChange={(actions) => change({ actions })}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.details],
      content: (
        <DetailsStep
          values={values}
          isEdit={isEdit}
          errors={showsErrors(STEP_INDEX.details) ? validateDetailsStep(values, nameCheck) : {}}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.review],
      content: <ReviewStep values={values} isEdit={isEdit} onEdit={setActiveStepIndex} />,
    },
  ];

  return (
    <Wizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={WIZARD_I18N_STRINGS}
      submitButtonText={isEdit ? 'Update alarm' : 'Create alarm'}
      isLoadingNextStep={createAlarm.isPending || updateAlarm.isPending}
      onNavigate={({ detail }) => goToStep(detail)}
      onCancel={() => navigate(exitPath)}
      onSubmit={submit}
    />
  );
}

export function CreateAlarmPage() {
  return <AlarmWizard />;
}
