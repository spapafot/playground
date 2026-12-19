import Link from '@cloudscape-design/components/link';
import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { usePasswordPolicy } from '../account-settings/account-settings-queries';
import { iamPaths } from '../iam-paths';
import { useCreateUser } from '../iam-queries';
import { toKeyErrors, validateIamTags } from '../iam-tags';
import { validateBoundaryChoice } from '../permissions-boundary/boundary-choice';
import {
  buildCreateUserInput,
  createDefaultValues,
  isStepValid,
  STEP_INDEX,
  STEP_TITLES,
  type UserWizardValues,
  validatePermissionsStep,
  validateUserDetails,
} from './user-wizard-model';
import { RetrievePassword } from './RetrievePassword';
import { PermissionsStep, ReviewStep, UserDetailsStep } from './UserWizardSteps';

const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;
const LAST_STEP_INDEX = STEP_INDEX.review;
const GROUPS_DOCUMENTATION_URL = 'https://docs.aws.amazon.com/IAM/latest/UserGuide/id_groups.html';

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

export function CreateUserPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createUser = useCreateUser();
  const [values, setValues] = useState(createDefaultValues);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.details);
  // A step shows its errors once the user has tried to leave it with "Next"
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());
  const [rejectedName, setRejectedName] = useState<{ name: string; message: string } | null>(null);
  const [rejectedPassword, setRejectedPassword] = useState<{
    password: string;
    message: string;
  } | null>(null);
  const [createdUser, setCreatedUser] = useState<{ userName: string; password: string } | null>(
    null,
  );
  const { data: passwordPolicy = null } = usePasswordPolicy();

  function change(changes: Partial<UserWizardValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function findInvalidStep(beforeStepIndex: number): number | undefined {
    for (let stepIndex = 0; stepIndex < beforeStepIndex; stepIndex += 1) {
      if (!isStepValid(stepIndex, values, passwordPolicy)) return stepIndex;
    }
    return undefined;
  }

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex > activeStepIndex) {
      setValidatedSteps((current) => new Set([...current, activeStepIndex]));
    }
    const invalidStep =
      requestedStepIndex > activeStepIndex ? findInvalidStep(requestedStepIndex) : undefined;
    setActiveStepIndex(invalidStep ?? requestedStepIndex);
  }

  function submit(): void {
    const invalidStep = findInvalidStep(LAST_STEP_INDEX + 1);
    if (invalidStep !== undefined) {
      setValidatedSteps((current) => new Set([...current, invalidStep]));
      setActiveStepIndex(invalidStep);
      return;
    }
    const input = buildCreateUserInput(values);
    createUser.mutate(input, {
      onSuccess: ({ consolePassword }) => {
        notify({ type: 'success', content: `User ${input.userName} created.` });
        if (consolePassword === null) {
          navigate(iamPaths.user(input.userName));
          return;
        }
        setCreatedUser({ userName: input.userName, password: consolePassword });
      },
      onError: (error) => {
        if (error.status === HTTP_CONFLICT) {
          setRejectedName({ name: input.userName, message: error.message });
          setActiveStepIndex(STEP_INDEX.details);
          return;
        }
        // IAM refuses a custom password that breaks the account's password policy
        if (error.status === HTTP_BAD_REQUEST && input.consoleAccess?.password) {
          setRejectedPassword({ password: input.consoleAccess.password, message: error.message });
          setActiveStepIndex(STEP_INDEX.details);
          return;
        }
        reportError(error, 'Failed to create user');
      },
    });
  }

  const showsErrors = (stepIndex: number) => validatedSteps.has(stepIndex);
  const detailErrors = showsErrors(STEP_INDEX.details)
    ? validateUserDetails(values, passwordPolicy)
    : {};
  const nameRejected = rejectedName !== null && rejectedName.name === values.userName.trim();
  const passwordRejected =
    rejectedPassword !== null && rejectedPassword.password === values.password;

  if (createdUser) {
    return (
      <RetrievePassword
        userName={createdUser.userName}
        password={createdUser.password}
        onDone={() => navigate(iamPaths.users)}
      />
    );
  }

  const steps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.details] ?? '',
      content: (
        <UserDetailsStep
          values={values}
          errors={{
            ...detailErrors,
            ...(nameRejected ? { userName: rejectedName.message } : {}),
            ...(passwordRejected ? { password: rejectedPassword.message } : {}),
          }}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.permissions] ?? '',
      description: (
        <>
          Add user to an existing group or create a new one. Using groups is a best-practice way to
          manage user&apos;s permissions by job functions.{' '}
          <Link external href={GROUPS_DOCUMENTATION_URL} variant="primary" fontSize="inherit">
            Learn more
          </Link>
        </>
      ),
      content: (
        <PermissionsStep
          values={values}
          boundaryError={
            showsErrors(STEP_INDEX.permissions) ? validateBoundaryChoice(values) : undefined
          }
          copyError={
            showsErrors(STEP_INDEX.permissions) ? validatePermissionsStep(values) : undefined
          }
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.review] ?? '',
      description:
        'Review your choices. After you create the user, you can view and download the autogenerated password, if enabled.',
      content: (
        <ReviewStep
          values={values}
          tagKeyErrors={
            showsErrors(STEP_INDEX.review) ? toKeyErrors(validateIamTags(values.tags)) : {}
          }
          onChange={change}
        />
      ),
    },
  ];

  return (
    <Wizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={I18N_STRINGS}
      submitButtonText="Create user"
      isLoadingNextStep={createUser.isPending}
      onNavigate={({ detail }) => navigateTo(detail)}
      onCancel={() => navigate(iamPaths.users)}
      onSubmit={submit}
    />
  );
}
