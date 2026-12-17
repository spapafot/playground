import Wizard from '@cloudscape-design/components/wizard';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { useReportError } from '../../../shell/notifications';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../components/use-wizard-steps';
import { resolveRoleArn } from '../service-roles/resolve-role';
import {
  buildScheduleInput,
  isScheduleStepValid,
  SCHEDULE_STEP,
  type ScheduleFormValues,
  validateSchedulePattern,
  validateScheduleSettings,
} from './schedule-form-model';
import { validateScheduleTarget } from './schedule-target-model';
import { SchedulePatternStep } from './SchedulePatternStep';
import { ScheduleReviewStep } from './ScheduleReviewStep';
import type { ScheduleInput, ScheduleRef } from './scheduler-types';
import { ScheduleSettingsStep } from './ScheduleSettingsStep';
import { ScheduleTargetStep } from './ScheduleTargetStep';

const NO_SETTINGS_ERRORS = { delivery: {}, role: null };

interface ScheduleWizardProps {
  mode: 'create' | 'edit';
  initialValues: ScheduleFormValues;
  /** Creates or updates the schedule. A rejection is shown as a flash message. */
  onSave: (schedule: ScheduleRef, input: ScheduleInput) => Promise<void>;
  onCancel: () => void;
}

/** Built without a capture. */
export function ScheduleWizard({ mode, initialValues, onSave, onCancel }: ScheduleWizardProps) {
  const reportError = useReportError();
  const [values, setValues] = useState(initialValues);
  const [isSaving, setIsSaving] = useState(false);
  const { activeStepIndex, setActiveStepIndex, showsErrors, navigate, submit } = useWizardSteps(
    (stepIndex) => isScheduleStepValid(stepIndex, values),
    SCHEDULE_STEP.review,
  );
  const verb = mode === 'create' ? 'create' : 'save';
  const stepTitles = [
    'Specify schedule detail',
    'Select target',
    'Settings',
    `Review and ${verb} schedule`,
  ];

  function change(changes: Partial<ScheduleFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function save(): Promise<void> {
    setIsSaving(true);
    try {
      const draft = buildScheduleInput(values, '');
      const { arn, deadLetterQueueArn, ecsTask } = draft.target;
      const roleArn = await resolveRoleArn(values.role, 'scheduler', {
        targetArns: deadLetterQueueArn ? [arn, deadLetterQueueArn] : [arn],
        taskDefinitionArns: ecsTask ? [ecsTask.taskDefinitionArn] : [],
        kmsKeyArns: draft.kmsKeyArn ? [draft.kmsKeyArn] : [],
      });
      // A second try after a failure must not create the role again
      change({ role: { mode: 'existing', roleArn } });
      await onSave(
        { groupName: values.groupName, name: values.name.trim() },
        { ...draft, target: { ...draft.target, roleArn } },
      );
    } catch (error) {
      reportError(error as ApiError, `Failed to ${verb} schedule`);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Wizard
      activeStepIndex={activeStepIndex}
      i18nStrings={WIZARD_I18N_STRINGS}
      submitButtonText={mode === 'create' ? 'Create schedule' : 'Save schedule'}
      isLoadingNextStep={isSaving}
      onNavigate={({ detail }) => navigate(detail.requestedStepIndex)}
      onCancel={onCancel}
      onSubmit={() => submit(() => void save())}
      steps={[
        {
          title: stepTitles[SCHEDULE_STEP.pattern] ?? '',
          content: (
            <SchedulePatternStep
              mode={mode}
              values={values}
              errors={showsErrors(SCHEDULE_STEP.pattern) ? validateSchedulePattern(values) : {}}
              onChange={change}
            />
          ),
        },
        {
          title: stepTitles[SCHEDULE_STEP.target] ?? '',
          content: (
            <ScheduleTargetStep
              target={values.target}
              errors={
                showsErrors(SCHEDULE_STEP.target) ? validateScheduleTarget(values.target) : {}
              }
              onChange={(target) => change({ target })}
            />
          ),
        },
        {
          title: stepTitles[SCHEDULE_STEP.settings] ?? '',
          content: (
            <ScheduleSettingsStep
              values={values}
              errors={
                showsErrors(SCHEDULE_STEP.settings)
                  ? validateScheduleSettings(values)
                  : NO_SETTINGS_ERRORS
              }
              onChange={change}
            />
          ),
        },
        {
          title: stepTitles[SCHEDULE_STEP.review] ?? '',
          content: (
            <ScheduleReviewStep
              values={values}
              stepTitles={stepTitles}
              onEdit={setActiveStepIndex}
            />
          ),
        },
      ]}
    />
  );
}
