import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { refusedLocationError } from '../../components/refused-location';
import { knowledgeBasesPaths } from '../knowledge-bases-paths';
import { useKnowledgeBaseCreation } from '../use-knowledge-base-creation';
import { toVectorDataSourceInput } from './data-source-form';
import { DetailsStep } from './DetailsStep';
import { withCollectionHint } from './open-search-store';
import { ReviewStep } from './ReviewStep';
import { StorageStep } from './StorageStep';
import {
  collectionArnOf,
  firstInvalidStep,
  initialVectorKnowledgeBase,
  toVectorKnowledgeBaseInput,
  validateVectorKnowledgeBase,
  VECTOR_KB_STEP,
  type VectorKnowledgeBaseValues,
} from './vector-kb-form';
import { VectorDataSourceFields } from './VectorDataSourceFields';
import { useVectorIndexDimension } from './vector-store-options';

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
};

/** Create Knowledge Base (KB) with vector store, on S3 Vectors or OpenSearch Serverless. */
export function CreateVectorKnowledgeBasePage() {
  const navigate = useNavigate();
  const [values, setValues] = useState(initialVectorKnowledgeBase);
  const [activeStep, setActiveStep] = useState<number>(VECTOR_KB_STEP.details);
  // A step shows its errors once the user has tried to leave it
  const [checkedSteps, setCheckedSteps] = useState<ReadonlySet<number>>(new Set());
  const creation = useKnowledgeBaseCreation();
  const indexDimension = useVectorIndexDimension(values.vectorBucketName, values.indexArn);
  const errors = validateVectorKnowledgeBase(values, indexDimension.data ?? null);

  function change(changes: Partial<VectorKnowledgeBaseValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function showErrorsOf(step: number): void {
    setCheckedSteps((current) => new Set([...current, step]));
    setActiveStep(step);
  }

  /** Opens the first step before `step` with an error, or `step` itself. True when it did. */
  function goTo(step: number): boolean {
    const invalidStep = firstInvalidStep(errors, step);
    if (invalidStep === null) setActiveStep(step);
    else showErrorsOf(invalidStep);
    return invalidStep === null;
  }

  function submit(): void {
    if (!goTo(VECTOR_KB_STEP.review)) return;
    creation.create(
      {
        role: values.role,
        collectionArn: collectionArnOf(values),
        toKnowledgeBase: (roleArn) => toVectorKnowledgeBaseInput(values, roleArn),
        dataSource: toVectorDataSourceInput(values.dataSource),
      },
      () => showErrorsOf(VECTOR_KB_STEP.dataSource),
    );
  }

  const isChecked = (step: number) => checkedSteps.has(step);
  const dataSourceErrors = {
    ...errors.dataSource,
    s3Uri:
      errors.dataSource.s3Uri ??
      refusedLocationError(creation.refusedLocation, values.dataSource.s3Uri),
  };
  return (
    <DoubleClickGuard active={activeStep === VECTOR_KB_STEP.review}>
      <Wizard
        activeStepIndex={activeStep}
        i18nStrings={I18N_STRINGS}
        submitButtonText="Create Knowledge Base"
        isLoadingNextStep={creation.isCreating}
        onNavigate={({ detail }) => goTo(detail.requestedStepIndex)}
        onCancel={() => navigate(knowledgeBasesPaths.list)}
        onSubmit={submit}
        steps={[
          {
            title: 'Provide Knowledge Base details',
            content: (
              <DetailsStep
                values={values}
                errors={isChecked(VECTOR_KB_STEP.details) ? errors.details : null}
                onChange={change}
              />
            ),
          },
          {
            title: 'Configure data source',
            description: 'Configure for the chosen data source',
            content: (
              <VectorDataSourceFields
                value={values.dataSource}
                errors={isChecked(VECTOR_KB_STEP.dataSource) ? dataSourceErrors : null}
                onChange={(changes) => change({ dataSource: { ...values.dataSource, ...changes } })}
              />
            ),
          },
          {
            title: 'Configure data storage and processing',
            description:
              'Choose an embeddings model to convert the data that you will provide in the next step, and provide details for a vector data store in which Bedrock can store, manage, and update your embeddings. The embeddings model and vector store cannot be changed after creation of Knowledge Base.',
            content: (
              <StorageStep
                values={values}
                errors={isChecked(VECTOR_KB_STEP.storage) ? errors.storage : null}
                onChange={change}
              />
            ),
          },
          {
            title: 'Review and create',
            errorText: withCollectionHint(creation.errorText),
            content: <ReviewStep values={values} onEdit={setActiveStep} />,
          },
        ]}
      />
    </DoubleClickGuard>
  );
}
