import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { iamPaths } from '../iam-paths';
import { useCreateAccessKey } from '../iam-queries';
import type { CreatedAccessKey } from '../iam-types';
import {
  type AccessKeyUseCase,
  type BestPracticesValues,
  findUseCaseOption,
  STEP_INDEX,
  STEP_TITLES,
  USE_CASE_OPTIONS,
  validateBestPractices,
  validateDescription,
} from './access-key-model';
import { RetrieveAccessKeys } from './RetrieveAccessKeys';

const SECURITY_CREDENTIALS_TAB_ID = 'security-credentials';
const DESCRIPTION_CONSTRAINT =
  'Maximum 256 characters. Allowed characters are letters, numbers, spaces representable in ' +
  'UTF-8, and: _ . : / = + - @';

function buildI18nStrings(activeStepIndex: number): WizardProps.I18nStrings {
  return {
    stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
    collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
    navigationAriaLabel: 'Steps',
    cancelButton: 'Cancel',
    previousButton: 'Previous',
    // The key is created when the user leaves step 2, so its button says so
    nextButton: activeStepIndex === STEP_INDEX.description ? 'Create access key' : 'Next',
    optional: 'optional',
  };
}

interface BestPracticesStepProps {
  values: BestPracticesValues;
  showsErrors: boolean;
  onChange: (values: BestPracticesValues) => void;
}

function BestPracticesStep({ values, showsErrors, onChange }: BestPracticesStepProps) {
  const errors = showsErrors ? validateBestPractices(values) : {};
  const recommendation = findUseCaseOption(values.useCase)?.recommendation;

  return (
    <SpaceBetween size="l">
      <Container>
        <FormField label="Use case" errorText={errors.useCase}>
          <Tiles
            columns={1}
            value={values.useCase}
            ariaLabel="Use case"
            items={USE_CASE_OPTIONS.map(({ value, label, description }) => ({
              value,
              label,
              description,
            }))}
            onChange={({ detail }) =>
              onChange({ ...values, useCase: detail.value as AccessKeyUseCase })
            }
          />
        </FormField>
      </Container>
      {recommendation && (
        <Alert type="info" header="Alternative recommended">
          {recommendation}
        </Alert>
      )}
      {values.useCase && (
        <Container>
          <FormField label="Confirmation" errorText={errors.confirmation}>
            <Checkbox
              checked={values.isConfirmed}
              onChange={({ detail }) => onChange({ ...values, isConfirmed: detail.checked })}
            >
              I understand the above recommendation and want to proceed to create an access key.
            </Checkbox>
          </FormField>
        </Container>
      )}
    </SpaceBetween>
  );
}

export function CreateAccessKeyPage() {
  const { name: userName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createAccessKey = useCreateAccessKey(userName);
  const [bestPractices, setBestPractices] = useState<BestPracticesValues>({
    useCase: null,
    isConfirmed: false,
  });
  const [description, setDescription] = useState('');
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.bestPractices);
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());
  // Held in memory only: the console shows the secret once and never again
  const [createdKey, setCreatedKey] = useState<CreatedAccessKey | null>(null);
  const userPath = iamPaths.user(userName, SECURITY_CREDENTIALS_TAB_ID);

  if (createdKey) {
    return <RetrieveAccessKeys accessKey={createdKey} onDone={() => navigate(userPath)} />;
  }

  const descriptionError = validatedSteps.has(STEP_INDEX.description)
    ? validateDescription(description)
    : undefined;

  function create(): void {
    if (validateDescription(description)) return;
    createAccessKey.mutate(description.trim() || undefined, {
      onSuccess: (accessKey) => {
        notify({ type: 'success', content: `Access key ${accessKey.accessKeyId} created.` });
        setCreatedKey(accessKey);
      },
      onError: (error) => reportError(error, 'Failed to create access key'),
    });
  }

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex <= activeStepIndex) {
      setActiveStepIndex(requestedStepIndex);
      return;
    }
    setValidatedSteps((current) => new Set([...current, activeStepIndex]));
    if (Object.keys(validateBestPractices(bestPractices)).length > 0) {
      setActiveStepIndex(STEP_INDEX.bestPractices);
      return;
    }
    if (requestedStepIndex === STEP_INDEX.retrieve) {
      create();
      return;
    }
    setActiveStepIndex(requestedStepIndex);
  }

  const steps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.bestPractices] ?? '',
      info: <InfoLink topic="Access key best practices & alternatives" />,
      description:
        'Avoid using long-term credentials like access keys to improve your security. Consider the following use cases and alternatives.',
      content: (
        <BestPracticesStep
          values={bestPractices}
          showsErrors={validatedSteps.has(STEP_INDEX.bestPractices)}
          onChange={setBestPractices}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.description] ?? '',
      isOptional: true,
      info: <InfoLink topic="Set description tag" />,
      description:
        'The description for this access key will be attached to this user as a tag and shown alongside the access key.',
      content: (
        <Container>
          <FormField
            label="Description tag value"
            description="Describe the purpose of this access key and where it will be used. A good description will help you rotate this access key confidently later."
            constraintText={DESCRIPTION_CONSTRAINT}
            errorText={descriptionError}
          >
            <Input
              value={description}
              ariaLabel="Description tag value"
              onChange={({ detail }) => setDescription(detail.value)}
            />
          </FormField>
        </Container>
      ),
    },
    { title: STEP_TITLES[STEP_INDEX.retrieve] ?? '', content: null },
  ];

  return (
    <FormWizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={buildI18nStrings(activeStepIndex)}
      firstSavingStepIndex={STEP_INDEX.description}
      isLoadingNextStep={createAccessKey.isPending}
      onNavigate={({ detail }) => navigateTo(detail)}
      onCancel={() => navigate(userPath)}
      onSubmit={() => navigate(userPath)}
    />
  );
}
