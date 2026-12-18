import Wizard from '@cloudscape-design/components/wizard';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { useReportError } from '../../../shell/notifications';
import { isConflict, type RejectedName, rejectedNameError } from '../components/rejected-name';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../components/use-wizard-steps';
import { deleteCreatedRole, resolveRoleArn } from '../service-roles/resolve-role';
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
  const [rejectedName, setRejectedName] = useState<RejectedName | null>(null);
  const nameError = rejectedNameError(rejectedName, values.name);
  const { activeStepIndex, setActiveStepIndex, showsErrors, navigate, submit } = useWizardSteps(
    (stepIndex) =>
      isScheduleStepValid(stepIndex, values) &&
      !(stepIndex === SCHEDULE_STEP.pattern && nameError !== undefined),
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

  async function discardRole(roleName: string): Promise<void> {
    try {
      await deleteCreatedRole(roleName);
    } catch (error) {
      reportError(
        error as ApiError,
        `Failed to delete the role ${roleName} made for this schedule`,
      );
    }
  }

  async function save(): Promise<void> {
    setIsSaving(true);
    let createdRoleName: string | null = null;
    try {
      const draft = buildScheduleInput(values, '');
      const { arn, deadLetterQueueArn, ecsTask } = draft.target;
      const roleArn = await resolveRoleArn(values.role, 'scheduler', {
        targetArns: deadLetterQueueArn ? [arn, deadLetterQueueArn] : [arn],
        taskDefinitionArns: ecsTask ? [ecsTask.taskDefinitionArn] : [],
        kmsKeyArns: draft.kmsKeyArn ? [draft.kmsKeyArn] : [],
      });
      if (values.role.mode === 'new') createdRoleName = values.role.roleName;
      await onSave(
        { groupName: values.groupName, name: values.name.trim() },
        { ...draft, target: { ...draft.target, roleArn } },
      );
    } catch (error) {
      // The role was made for these settings; the next try makes it again for its own
      if (createdRoleName !== null) await discardRole(createdRoleName);
      if (mode === 'create' && isConflict(error)) {
        setRejectedName({ name: values.name.trim(), message: error.message });
        setActiveStepIndex(SCHEDULE_STEP.pattern);
      } else {
        reportError(error as ApiError, `Failed to ${verb} schedule`);
      }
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
              errors={{
                ...(showsErrors(SCHEDULE_STEP.pattern) ? validateSchedulePattern(values) : {}),
                ...(nameError === undefined ? {} : { name: nameError }),
              }}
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
