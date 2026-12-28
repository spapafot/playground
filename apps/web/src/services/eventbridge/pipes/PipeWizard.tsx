import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';

import { type ApiError, isChangedSinceOpened } from '../../../api/client';
import { FormWizard } from '../../../components/FormWizard';
import { useReportError } from '../../../shell/notifications';
import { isConflict, type RejectedName, rejectedNameError } from '../components/rejected-name';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../../../components/use-wizard-steps';
import { deleteCreatedRole, resolveRoleArn } from '../service-roles/resolve-role';
import {
  buildPipeInput,
  isPipeStepValid,
  PIPE_STEP,
  type PipeFormValues,
  pipeRoleUsage,
  validatePipeFilters,
  validatePipeName,
  validatePipeSettings,
} from './pipe-form-model';
import { validatePipeSource } from './pipe-source-model';
import { validatePipeEnrichment, validatePipeTargetChanges } from './pipe-target-model';
import type { PipeInput } from './pipe-types';
import { PipeEnrichmentStep } from './PipeEnrichmentStep';
import { PipeFilterStep } from './PipeFilterStep';
import { PipeReviewStep } from './PipeReviewStep';
import { PipeSettingsStep } from './PipeSettingsStep';
import { PipeSourceStep } from './PipeSourceStep';
import { PipeTargetStep } from './PipeTargetStep';

const NO_SETTINGS_ERRORS = { role: null, tags: [] };

interface PipeWizardProps {
  mode: 'create' | 'edit';
  values: PipeFormValues;
  onChange: (changes: Partial<PipeFormValues>) => void;
  /** The values of the pipe to edit as it is stored. */
  opened?: PipeFormValues;
  /** Shown below the review, above the buttons. */
  notice?: ReactNode;
  /**
   * Creates or updates the pipe. A rejection is shown as a flash message, except for a change made
   * elsewhere, which is for the notice.
   */
  onSave: (input: PipeInput) => Promise<void>;
  onCancel: () => void;
}

/** Built without a capture. */
export function PipeWizard({
  mode,
  values,
  onChange: change,
  opened,
  notice,
  onSave,
  onCancel,
}: PipeWizardProps) {
  const reportError = useReportError();
  const [isSaving, setIsSaving] = useState(false);
  const [rejectedName, setRejectedName] = useState<RejectedName | null>(null);
  const nameError = rejectedNameError(rejectedName, values.name);
  const { activeStepIndex, setActiveStepIndex, showsErrors, navigate, submit } = useWizardSteps(
    (stepIndex) =>
      isPipeStepValid(stepIndex, values, opened) &&
      !(stepIndex === PIPE_STEP.source && nameError !== undefined),
    PIPE_STEP.review,
  );
  const verb = mode === 'create' ? 'create' : 'save';
  const stepTitles = [
    'Specify source',
    'Filtering',
    'Enrichment',
    'Select target',
    'Pipe settings',
    `Review and ${verb} pipe`,
  ];
  const { source, filters, enrichment, target } = values;

  async function discardRole(roleName: string): Promise<void> {
    try {
      await deleteCreatedRole(roleName);
    } catch (error) {
      reportError(error as ApiError, `Failed to delete the role ${roleName} made for this pipe`);
    }
  }

  async function save(): Promise<void> {
    setIsSaving(true);
    let createdRoleName: string | null = null;
    try {
      const draft = buildPipeInput(values, '');
      const roleArn = await resolveRoleArn(
        values.role,
        'pipes',
        pipeRoleUsage(source.arn.trim(), draft),
      );
      if (values.role.mode === 'new') createdRoleName = values.role.roleName;
      await onSave({ ...draft, roleArn });
    } catch (error) {
      // The role was made for these settings; the next try makes it again for its own
      if (createdRoleName !== null) await discardRole(createdRoleName);
      if (mode === 'create' && isConflict(error)) {
        setRejectedName({ name: values.name.trim(), message: error.message });
        setActiveStepIndex(PIPE_STEP.source);
      } else if (!isChangedSinceOpened(error)) {
        reportError(error as ApiError, `Failed to ${verb} pipe`);
      }
    } finally {
      setIsSaving(false);
    }
  }

  const steps = [
    {
      content: (
        <PipeSourceStep
          mode={mode}
          values={values}
          nameErrors={{
            ...(showsErrors(PIPE_STEP.source) ? validatePipeName(values) : {}),
            ...(nameError === undefined ? {} : { name: nameError }),
          }}
          sourceErrors={showsErrors(PIPE_STEP.source) ? validatePipeSource(source) : {}}
          onChange={change}
        />
      ),
    },
    {
      isOptional: true,
      content: (
        <PipeFilterStep
          filters={filters}
          errors={showsErrors(PIPE_STEP.filtering) ? validatePipeFilters(filters) : []}
          onChange={(changed) => change({ filters: changed })}
        />
      ),
    },
    {
      isOptional: true,
      content: (
        <PipeEnrichmentStep
          enrichment={enrichment}
          errors={showsErrors(PIPE_STEP.enrichment) ? validatePipeEnrichment(enrichment) : {}}
          onChange={(changed) => change({ enrichment: changed })}
        />
      ),
    },
    {
      content: (
        <PipeTargetStep
          target={target}
          errors={
            showsErrors(PIPE_STEP.target)
              ? validatePipeTargetChanges(target, opened?.target, source.batchSize)
              : {}
          }
          onChange={(changed) => change({ target: changed })}
        />
      ),
    },
    {
      content: (
        <PipeSettingsStep
          mode={mode}
          values={values}
          errors={
            showsErrors(PIPE_STEP.settings) ? validatePipeSettings(values) : NO_SETTINGS_ERRORS
          }
          onChange={change}
        />
      ),
    },
    {
      content: (
        <SpaceBetween size="l">
          <PipeReviewStep
            mode={mode}
            values={values}
            stepTitles={stepTitles}
            onEdit={setActiveStepIndex}
          />
          {notice}
        </SpaceBetween>
      ),
    },
  ];

  return (
    <FormWizard
      activeStepIndex={activeStepIndex}
      i18nStrings={WIZARD_I18N_STRINGS}
      submitButtonText={mode === 'create' ? 'Create pipe' : 'Save pipe'}
      isLoadingNextStep={isSaving}
      onNavigate={({ detail }) => navigate(detail.requestedStepIndex)}
      onCancel={onCancel}
      onSubmit={() => submit(() => void save())}
      steps={steps.map((step, index) => ({ ...step, title: stepTitles[index] ?? '' }))}
    />
  );
}
