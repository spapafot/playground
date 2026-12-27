import SpaceBetween from '@cloudscape-design/components/space-between';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { useEditForm } from '../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { FormWizard } from '../../../../components/FormWizard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import type { MetricSummary } from '../../metrics/metrics-types';
import { METRIC_NAME_SEARCH_PARAM, METRIC_NAMESPACE_SEARCH_PARAM } from '../alarm-paths';
import {
  alarmsQueryKeys,
  useAlarms,
  useCreateAlarm,
  useCreateLogAlarm,
  useCreateQueryAlarm,
  useUpdateAlarm,
  useUpdateLogAlarm,
  useUpdateQueryAlarm,
} from '../alarms-queries';
import type { AlarmEdit, AlarmSummary } from '../alarms-types';
import { ActionsStep } from './ActionsStep';
import {
  STEP_INDEX,
  STEP_TITLES,
  createInitialValues,
  isQueryAlarm,
  isStepValid,
  metricWatchesInstance,
  reapplyAlarmEdits,
  toAlarmSettings,
  toCreateInput,
  toCreateLogAlarmInput,
  toCreateQueryAlarmInput,
  toLogAlarmSettings,
  toQueryAlarmSettings,
  toWatchingSettings,
  validateActionsStep,
  validateDetailsStep,
  validateMetricStep,
  valuesFromAlarm,
  type AlarmWizardValues,
  type NameCheck,
} from './create-alarm-model';
import { describeAlarm } from './describe-alarm';
import { DetailsStep } from './DetailsStep';
import { useMathPreviewError } from './math-preview';
import { MetricStep } from './MetricStep';
import { ReviewStep } from './ReviewStep';

const LAST_STEP_INDEX = STEP_INDEX.review;
const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;
/** The API's refusal of a new role name another role has. */
const ROLE_TAKEN_PATTERN = /^A role named /;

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
  /** The metric or log alarm to edit; without one the wizard creates an alarm. */
  alarm?: AlarmSummary;
  /** The metric a new alarm starts with, for example a metric filter's. */
  initialMetric?: MetricSummary;
}

/**
 * Create alarm, a four-step wizard (captures 03 and 11 for step 1, the rest by convention). With
 * an alarm it edits that alarm: every setting but the name, which CloudWatch can't change.
 */
export function AlarmWizard({ alarm, initialMetric }: AlarmWizardProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const isEdit = alarm !== undefined;
  const createAlarm = useCreateAlarm();
  const updateAlarm = useUpdateAlarm(alarm?.name ?? '');
  const createLogAlarm = useCreateLogAlarm();
  const updateLogAlarm = useUpdateLogAlarm(alarm?.name ?? '');
  const createQueryAlarm = useCreateQueryAlarm();
  const updateQueryAlarm = useUpdateQueryAlarm(alarm?.name ?? '');
  const alarms = useAlarms();
  const { values, opened, change, hasChanged, replaced, reloadAfter } = useEditForm(
    alarmsQueryKeys.alarm(alarm?.name ?? ''),
    alarm,
    (current): AlarmWizardValues =>
      current
        ? valuesFromAlarm(current)
        : { ...createInitialValues(), metric: initialMetric ?? null },
    { reapply: reapplyAlarmEdits, describe: describeAlarm },
  );
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.metric);
  // A step shows its errors once the user has tried to leave it
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());
  // Names the API refused as taken, in case the list was out of date
  const [refusedNames, setRefusedNames] = useState<ReadonlySet<string>>(new Set());
  const [refusedRoleNames, setRefusedRoleNames] = useState<ReadonlySet<string>>(new Set());
  const expressionError = useMathPreviewError(values);
  const nameCheck: NameCheck = useMemo(
    () => ({
      takenNames: isEdit
        ? new Set()
        : new Set([...(alarms.data ?? []).map((existing) => existing.name), ...refusedNames]),
      refusedRoleNames,
      expressionError,
      opened: isEdit ? opened : undefined,
    }),
    [alarms.data, isEdit, refusedNames, refusedRoleNames, expressionError, opened],
  );
  const isLogAlarm = values.dataSource === 'logs';
  const exitPath = alarm ? cloudwatchPaths.alarm(alarm.name) : cloudwatchPaths.alarms;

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

  /** A new role whose name another role has goes back to the role field. */
  function showRoleNameTaken(error: ApiError): boolean {
    const role = values.log.role;
    if (role.mode !== 'new' || error.status !== HTTP_BAD_REQUEST) return false;
    if (!ROLE_TAKEN_PATTERN.test(error.message)) return false;
    setRefusedRoleNames((current) => new Set([...current, role.roleName]));
    setValidatedSteps((current) => new Set([...current, STEP_INDEX.metric]));
    setActiveStepIndex(STEP_INDEX.metric);
    return true;
  }

  function update(name: string): void {
    const handlers = {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated alarm ${name}.` });
        navigate(cloudwatchPaths.alarm(name));
      },
      onError: (error: ApiError) => {
        if (showRoleNameTaken(error) || reloadAfter(error)) return;
        reportError(error, `Failed to update alarm ${name}`);
      },
    };
    function save<Settings, Loaded>(
      edit: AlarmEdit<Settings, Loaded>,
      mutate: (edit: AlarmEdit<Settings, Loaded>, options: typeof handlers) => void,
    ): void {
      if (isSameValue(edit.settings, edit.loaded)) {
        navigate(exitPath);
        return;
      }
      mutate(edit, handlers);
    }
    if (isLogAlarm) {
      save(
        { settings: toLogAlarmSettings(values), loaded: toLogAlarmSettings(opened) },
        updateLogAlarm.mutate,
      );
    } else if (isQueryAlarm(values)) {
      save(
        { settings: toQueryAlarmSettings(values), loaded: toWatchingSettings(opened) },
        updateQueryAlarm.mutate,
      );
    } else {
      save(
        { settings: toAlarmSettings(values), loaded: toWatchingSettings(opened) },
        updateAlarm.mutate,
      );
    }
  }

  function create(): void {
    const name = values.name.trim();
    const handlers = {
      onSuccess: (created: AlarmSummary) => {
        notify({ type: 'success', content: `Successfully created alarm ${created.name}.` });
        navigate(cloudwatchPaths.alarms);
      },
      onError: (error: ApiError) => {
        if (error.status === HTTP_CONFLICT) {
          showNameTaken(name);
          return;
        }
        if (showRoleNameTaken(error)) return;
        reportError(error, `Failed to create alarm ${name}`);
      },
    };
    if (isLogAlarm) {
      createLogAlarm.mutate(toCreateLogAlarmInput(values), handlers);
    } else if (isQueryAlarm(values)) {
      createQueryAlarm.mutate(toCreateQueryAlarmInput(values), handlers);
    } else {
      createAlarm.mutate(toCreateInput(values), handlers);
    }
  }

  function submit(): void {
    const invalidStep = findInvalidStep(LAST_STEP_INDEX);
    if (invalidStep !== undefined) {
      setValidatedSteps((current) => new Set([...current, invalidStep]));
      setActiveStepIndex(invalidStep);
      return;
    }
    if (alarm) {
      update(alarm.name);
    } else {
      create();
    }
  }

  const showsErrors = (stepIndex: number) => validatedSteps.has(stepIndex);

  const steps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.metric],
      content: (
        <MetricStep
          values={values}
          errors={showsErrors(STEP_INDEX.metric) ? validateMetricStep(values, nameCheck) : {}}
          isEdit={isEdit}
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
          errors={
            showsErrors(STEP_INDEX.actions) ? validateActionsStep(values, nameCheck.opened) : []
          }
          watchesInstance={metricWatchesInstance(values)}
          isLogAlarm={isLogAlarm}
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
      content: (
        <SpaceBetween size="l">
          <ReviewStep values={values} isEdit={isEdit} onEdit={setActiveStepIndex} />
          {hasChanged && <ChangedFieldsAlert setting="The alarm" replaced={replaced} />}
        </SpaceBetween>
      ),
    },
  ];

  return (
    <FormWizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={WIZARD_I18N_STRINGS}
      submitButtonText={isEdit ? 'Update alarm' : 'Create alarm'}
      isLoadingNextStep={
        createAlarm.isPending ||
        updateAlarm.isPending ||
        createLogAlarm.isPending ||
        updateLogAlarm.isPending ||
        createQueryAlarm.isPending ||
        updateQueryAlarm.isPending
      }
      onNavigate={({ detail }) => goToStep(detail)}
      onCancel={() => navigate(exitPath)}
      onSubmit={submit}
    />
  );
}

export function CreateAlarmPage() {
  const [searchParams] = useSearchParams();
  const namespace = searchParams.get(METRIC_NAMESPACE_SEARCH_PARAM) ?? '';
  const metricName = searchParams.get(METRIC_NAME_SEARCH_PARAM) ?? '';
  const initialMetric =
    namespace !== '' && metricName !== '' ? { namespace, metricName, dimensions: [] } : undefined;
  return <AlarmWizard initialMetric={initialMetric} />;
}
