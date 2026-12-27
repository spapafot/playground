import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormWizard } from '../../../../components/FormWizard';
import { suggestRoleName } from '../../../../components/service-role';
import { useNotifications } from '../../../../shell/notifications';
import { batchJobPaths } from '../batch-jobs-paths';
import { useCreateBatchJob } from '../batch-jobs-queries';
import {
  createDefaultForm,
  findInvalidStep,
  toCreateRequest,
  validateStep,
  type BatchJobForm,
} from './batch-job-form';
import { ObjectListStep } from './ObjectListStep';
import { OperationStep } from './OperationStep';
import { OptionsStep } from './OptionsStep';
import { ReviewStep } from './ReviewStep';

const ROLE_NAME_PREFIX = 'S3BatchOperationsRole';
const REVIEW_STEP_INDEX = 3;
const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

export function CreateBatchJobPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createJob = useCreateBatchJob();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [form, setForm] = useState<BatchJobForm>(() => createDefaultForm(defaultRoleName));
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  // A step shows its errors once the user tried to leave it
  const [submittedSteps, setSubmittedSteps] = useState<ReadonlySet<number>>(new Set());

  function navigateTo(requestedStepIndex: number): void {
    if (requestedStepIndex <= activeStepIndex) {
      setActiveStepIndex(requestedStepIndex);
      return;
    }
    const invalidStep = findInvalidStep(form, requestedStepIndex);
    setSubmittedSteps((current) => new Set([...current, activeStepIndex, invalidStep ?? 0]));
    setActiveStepIndex(invalidStep ?? requestedStepIndex);
  }

  function submit(): void {
    createJob.mutate(toCreateRequest(form), {
      onSuccess: (job) => {
        notify({
          type: 'success',
          content: `Successfully created job ${job.id}. It waits for your confirmation to run.`,
        });
        navigate(batchJobPaths.detail(job.id));
      },
    });
  }

  const showErrors = submittedSteps.has(activeStepIndex);
  const stepProps = {
    form,
    showErrors,
    errors: showErrors ? validateStep(form, activeStepIndex) : {},
    onChange: (changes: Partial<BatchJobForm>) =>
      setForm((current) => ({ ...current, ...changes })),
  };

  return (
    <FormWizard
      activeStepIndex={activeStepIndex}
      i18nStrings={I18N_STRINGS}
      submitButtonText="Create job"
      isLoadingNextStep={createJob.isPending}
      onNavigate={({ detail }) => navigateTo(detail.requestedStepIndex)}
      onCancel={() => navigate(batchJobPaths.list)}
      onSubmit={submit}
      steps={[
        { title: 'Choose object list', content: <ObjectListStep {...stepProps} /> },
        { title: 'Choose operation', content: <OperationStep {...stepProps} /> },
        {
          title: 'Configure additional options',
          content: <OptionsStep {...stepProps} defaultRoleName={defaultRoleName} />,
        },
        {
          title: 'Review',
          errorText: activeStepIndex === REVIEW_STEP_INDEX ? createJob.error?.message : undefined,
          content: <ReviewStep form={form} onEdit={setActiveStepIndex} />,
        },
      ]}
    />
  );
}
