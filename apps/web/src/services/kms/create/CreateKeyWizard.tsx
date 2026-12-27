import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useEffect, useState } from 'react';

import { FormWizard } from '../../../components/FormWizard';
import { ADMIN_STATEMENT_SID, GRANT_STATEMENT_SID, USE_STATEMENT_SID } from '../key-policy';
import { ConfigureKeyStep } from './ConfigureKeyStep';
import {
  type CreateKeyValues,
  isStepValid,
  STEP_INDEX,
  STEP_TITLES,
  validateConfigure,
  validateLabels,
  validatePolicy,
} from './create-key-model';
import { KeyPolicyStep } from './KeyPolicyStep';
import { LabelsStep } from './LabelsStep';
import { PrincipalsTable } from './PrincipalsTable';
import { ReviewStep } from './ReviewStep';
import { SidText } from './SidText';

const LAST_STEP_INDEX = STEP_INDEX.review;
const ADMINISTRATORS_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/key-policy-default.html#key-policy-default-allow-administrators';
const USERS_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/key-policy-default.html#key-policy-default-allow-users';

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  skipToButtonLabel: (step) => `Skip to ${step.title}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

/** An alias the API refused, shown under Alias until the user changes it. */
export interface RejectedAlias {
  alias: string;
  message: string;
}

interface CreateKeyWizardProps {
  initialValues: CreateKeyValues;
  isSubmitting: boolean;
  rejectedAlias: RejectedAlias | null;
  onSubmit: (values: CreateKeyValues) => void;
  onCancel: () => void;
}

export function CreateKeyWizard({
  initialValues,
  isSubmitting,
  rejectedAlias,
  onSubmit,
  onCancel,
}: CreateKeyWizardProps) {
  const [values, setValues] = useState(initialValues);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.configure);
  // A step shows its errors once the user has tried to leave it
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    if (rejectedAlias) setActiveStepIndex(STEP_INDEX.labels);
  }, [rejectedAlias]);

  function change(changes: Partial<CreateKeyValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  /** Steps 3 and 4 regenerate the policy, replacing an edit made in step 5. */
  function changePrincipals(changes: Partial<CreateKeyValues>): void {
    change({ ...changes, customPolicy: null });
  }

  function markValidatedBefore(targetStepIndex: number): void {
    setValidatedSteps((current) => {
      const next = new Set(current);
      for (let stepIndex = 0; stepIndex < targetStepIndex; stepIndex += 1) next.add(stepIndex);
      return next;
    });
  }

  function firstInvalidStepBefore(targetStepIndex: number): number | undefined {
    for (let stepIndex = 0; stepIndex < targetStepIndex; stepIndex += 1) {
      if (!isStepValid(stepIndex, values)) return stepIndex;
    }
    return undefined;
  }

  function navigate({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex <= activeStepIndex) {
      setActiveStepIndex(requestedStepIndex);
      return;
    }
    markValidatedBefore(requestedStepIndex);
    setActiveStepIndex(firstInvalidStepBefore(requestedStepIndex) ?? requestedStepIndex);
  }

  function submit(): void {
    const invalidStep = firstInvalidStepBefore(LAST_STEP_INDEX + 1);
    if (invalidStep !== undefined) {
      markValidatedBefore(LAST_STEP_INDEX + 1);
      setActiveStepIndex(invalidStep);
      return;
    }
    onSubmit(values);
  }

  const labelErrors = validatedSteps.has(STEP_INDEX.labels)
    ? validateLabels(values)
    : { alias: null, tags: [] };
  const aliasRejected = rejectedAlias !== null && rejectedAlias.alias === values.alias.trim();

  const steps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.configure],
      content: (
        <ConfigureKeyStep
          values={values}
          errors={validatedSteps.has(STEP_INDEX.configure) ? validateConfigure(values) : null}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.labels],
      content: (
        <LabelsStep
          values={values}
          errors={{
            alias: labelErrors.alias ?? (aliasRejected ? rejectedAlias.message : null),
            tags: labelErrors.tags,
          }}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.administrators],
      isOptional: true,
      content: (
        <SpaceBetween size="l">
          <PrincipalsTable
            title="Key administrators"
            description={
              <>
                Select the IAM users and roles authorized to manage this key via the KMS API. These
                administrators will be added to the key policy under the statement identifier (Sid){' '}
                <SidText sid={ADMIN_STATEMENT_SID} />. Modifying this Sid might impact the
                console&apos;s ability to update the administrator statement in the key policy.
              </>
            }
            helpUrl={ADMINISTRATORS_HELP_URL}
            helpAriaLabel="Learn more about allowing key administrators to administer the KMS key, opens in a new tab"
            selectedArns={values.administratorArns}
            onChange={(administratorArns) => changePrincipals({ administratorArns })}
          />
          <Container header={<Header variant="h2">Key deletion</Header>}>
            <FormField>
              <Checkbox
                checked={values.allowAdministratorsToDelete}
                onChange={({ detail }) =>
                  changePrincipals({ allowAdministratorsToDelete: detail.checked })
                }
              >
                Allow key administrators to delete this key.
              </Checkbox>
            </FormField>
          </Container>
        </SpaceBetween>
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.users],
      isOptional: true,
      content: (
        <PrincipalsTable
          title="Key users"
          description={
            <>
              Select the IAM users and roles authorized to use this key in cryptographic operations.
              These users will be added to the key policy under the statement identifiers (Sid){' '}
              <SidText sid={USE_STATEMENT_SID} /> and <SidText sid={GRANT_STATEMENT_SID} />.
              Modifying these Sids might impact the console&apos;s ability to update the user
              statements in the key policy.
            </>
          }
          helpUrl={USERS_HELP_URL}
          helpAriaLabel="Learn more about allowing key users to use the KMS key, opens in a new tab"
          selectedArns={values.userArns}
          onChange={(userArns) => changePrincipals({ userArns })}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.policy],
      isOptional: true,
      content: (
        <KeyPolicyStep
          values={values}
          errorText={validatedSteps.has(STEP_INDEX.policy) ? validatePolicy(values) : null}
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
    <FormWizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={I18N_STRINGS}
      submitButtonText="Finish"
      allowSkipTo
      isLoadingNextStep={isSubmitting}
      onNavigate={({ detail }) => navigate(detail)}
      onCancel={onCancel}
      onSubmit={submit}
    />
  );
}
