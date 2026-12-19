import SpaceBetween from '@cloudscape-design/components/space-between';
import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';
import { useEffect, useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { PolicyPickerTable } from '../components/PolicyPickerTable';
import { toKeyErrors, validateIamTags } from '../iam-tags';
import { validateBoundaryChoice } from '../permissions-boundary/boundary-choice';
import { BoundaryChooser } from '../permissions-boundary/BoundaryChooser';
import {
  isStepValid,
  type RoleWizardValues,
  selectService,
  STEP_INDEX,
  STEP_TITLES,
  validateRoleDetails,
  validateTrustedEntity,
} from './role-wizard-model';
import { RoleReviewStep } from './RoleReviewStep';
import { TrustedEntityStep } from './TrustedEntityStep';

const LAST_STEP_INDEX = STEP_INDEX.review;

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

/** A name the API refused, shown under Role name until the user changes it. */
export interface RejectedName {
  name: string;
  message: string;
}

interface RoleWizardProps {
  initialValues: RoleWizardValues;
  isSubmitting: boolean;
  rejectedName: RejectedName | null;
  onSubmit: (values: RoleWizardValues) => void;
  onCancel: () => void;
}

export function RoleWizard({
  initialValues,
  isSubmitting,
  rejectedName,
  onSubmit,
  onCancel,
}: RoleWizardProps) {
  const [values, setValues] = useState(initialValues);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.trustedEntity);
  // A step shows its errors once the user has tried to leave it with "Next"
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    if (rejectedName) setActiveStepIndex(STEP_INDEX.review);
  }, [rejectedName]);

  function change(changes: Partial<RoleWizardValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function findInvalidStep(targetStepIndex: number): number | undefined {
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
    const checkedSteps = Array.from(
      { length: requestedStepIndex - activeStepIndex },
      (_unused, offset) => activeStepIndex + offset,
    );
    setValidatedSteps((current) => new Set([...current, ...checkedSteps]));
    setActiveStepIndex(findInvalidStep(requestedStepIndex) ?? requestedStepIndex);
  }

  function submit(): void {
    const invalidStep = findInvalidStep(LAST_STEP_INDEX + 1);
    if (invalidStep !== undefined) {
      setValidatedSteps((current) => new Set([...current, invalidStep]));
      setActiveStepIndex(invalidStep);
      return;
    }
    onSubmit(values);
  }

  const showsErrors = (stepIndex: number) => validatedSteps.has(stepIndex);
  const detailErrors = showsErrors(STEP_INDEX.review) ? validateRoleDetails(values) : {};
  const nameRejected = rejectedName !== null && rejectedName.name === values.roleName.trim();

  const steps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.trustedEntity] ?? '',
      info: <InfoLink topic="Select trusted entity" />,
      content: (
        <TrustedEntityStep
          values={values}
          errors={showsErrors(STEP_INDEX.trustedEntity) ? validateTrustedEntity(values) : {}}
          onChange={change}
          onSelectService={(serviceValue) =>
            setValues((current) => selectService(current, serviceValue))
          }
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.permissions] ?? '',
      info: <InfoLink topic="Add permissions" />,
      content: (
        <SpaceBetween size="l">
          <PolicyPickerTable
            title="Permissions policies"
            description="Choose one or more policies to attach to your new role."
            columns={['type', 'description']}
            selectedArns={values.policyArns}
            onSelectionChange={(policyArns) => change({ policyArns })}
          />
          <BoundaryChooser
            principalLabel="role"
            usesBoundary={values.usesBoundary}
            boundaryArn={values.boundaryArn}
            errorText={
              showsErrors(STEP_INDEX.permissions) ? validateBoundaryChoice(values) : undefined
            }
            onChange={change}
          />
        </SpaceBetween>
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.review] ?? '',
      content: (
        <RoleReviewStep
          values={values}
          errors={nameRejected ? { ...detailErrors, roleName: rejectedName.message } : detailErrors}
          tagKeyErrors={
            showsErrors(STEP_INDEX.review) ? toKeyErrors(validateIamTags(values.tags)) : {}
          }
          onChange={change}
          onEdit={setActiveStepIndex}
        />
      ),
    },
  ];

  return (
    <Wizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={I18N_STRINGS}
      submitButtonText="Create role"
      isLoadingNextStep={isSubmitting}
      onNavigate={({ detail }) => navigate(detail)}
      onCancel={onCancel}
      onSubmit={submit}
    />
  );
}
