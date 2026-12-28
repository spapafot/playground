import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';

import { type ApiError, isChangedSinceOpened } from '../../../api/client';
import { FormWizard } from '../../../components/FormWizard';
import { useReportError } from '../../../shell/notifications';
import { isConflict, type RejectedName, rejectedNameError } from '../components/rejected-name';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../../../components/use-wizard-steps';
import { deleteCreatedRole, resolveRoleArn } from '../service-roles/resolve-role';
import {
  buildScheduleInput,
  isScheduleStepValid,
  SCHEDULE_STEP,
  type ScheduleFormValues,
  validateSchedulePattern,
  validateScheduleSettings,
} from './schedule-form-model';
import { validateScheduleTargetChanges } from './schedule-target-model';
import { SchedulePatternStep } from './SchedulePatternStep';
import { ScheduleReviewStep } from './ScheduleReviewStep';
import type { ScheduleInput, ScheduleRef } from './scheduler-types';
import { ScheduleSettingsStep } from './ScheduleSettingsStep';
import { ScheduleTargetStep } from './ScheduleTargetStep';

const NO_SETTINGS_ERRORS = { delivery: {}, role: null };

interface ScheduleWizardProps {
  mode: 'create' | 'edit';
  values: ScheduleFormValues;
  onChange: (changes: Partial<ScheduleFormValues>) => void;
  /** The values of the schedule to edit as it is stored. */
  opened?: ScheduleFormValues;
  /** Shown below the review, above the buttons. */
  notice?: ReactNode;
  /**
   * Creates or updates the schedule. A rejection is shown as a flash message, except for a change
   * made elsewhere, which is for the notice.
   */
  onSave: (schedule: ScheduleRef, input: ScheduleInput) => Promise<void>;
  onCancel: () => void;
}

/** Built without a capture. */
export function ScheduleWizard({
  mode,
  values,
  onChange: change,
  opened,
  notice,
  onSave,
  onCancel,
}: ScheduleWizardProps) {
  const reportError = useReportError();
  const [isSaving, setIsSaving] = useState(false);
  const [rejectedName, setRejectedName] = useState<RejectedName | null>(null);
  const nameError = rejectedNameError(rejectedName, values.name);
  const { activeStepIndex, setActiveStepIndex, showsErrors, navigate, submit } = useWizardSteps(
    (stepIndex) =>
      isScheduleStepValid(stepIndex, values, opened) &&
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
      } else if (!isChangedSinceOpened(error)) {
        reportError(error as ApiError, `Failed to ${verb} schedule`);
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <FormWizard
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
                showsErrors(SCHEDULE_STEP.target)
                  ? validateScheduleTargetChanges(values.target, opened?.target)
                  : {}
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
            <SpaceBetween size="l">
              <ScheduleReviewStep
                values={values}
                stepTitles={stepTitles}
                onEdit={setActiveStepIndex}
              />
              {notice}
            </SpaceBetween>
          ),
        },
      ]}
    />
  );
}
