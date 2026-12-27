import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ec2Paths } from '../ec2-paths';
import { resolveVersion } from './asg-format';
import {
  useAutoScalingGroups,
  useCreateAutoScalingGroup,
  useLaunchTemplateOptions,
  useLaunchTemplateVersions,
} from './auto-scaling-groups-queries';
import {
  createInitialValues,
  isStepValid,
  STEP_INDEX,
  STEP_TITLES,
  templateFromLink,
  toCreateInput,
  validateGroupSizeStep,
  validateIntegrations,
  validateLaunchOptions,
  validateLaunchTemplate,
  validateNotifications,
  validateWizardTags,
  type AsgWizardValues,
} from './wizard/asg-wizard-model';
import { GroupSizeStep } from './wizard/GroupSizeStep';
import { IntegrationsStep } from './wizard/IntegrationsStep';
import { LaunchOptionsStep } from './wizard/LaunchOptionsStep';
import { LaunchTemplateStep } from './wizard/LaunchTemplateStep';
import { NotificationsStep } from './wizard/NotificationsStep';
import { ReviewStep } from './wizard/ReviewStep';
import { TagsStep } from './wizard/TagsStep';

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  skipToButtonLabel: () => 'Skip to review',
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

const NO_TAG_ERRORS = { keys: [], values: [] };

export function CreateAutoScalingGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const groups = useAutoScalingGroups();
  const createGroup = useCreateAutoScalingGroup();
  const templates = useLaunchTemplateOptions();
  const [searchParams] = useSearchParams();
  const [draft, setDraft] = useState<AsgWizardValues>(() => ({
    ...createInitialValues(),
    ...templateFromLink(searchParams),
  }));
  const versions = useLaunchTemplateVersions(draft.launchTemplateId);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.launchTemplate);
  // A step shows its errors once the user has tried to leave it
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());
  const existingNames = (groups.data ?? []).map((group) => group.name);
  // A link can name a template that is gone: the user then chooses one, as without a link
  const isTemplateGone =
    templates.data?.every((item) => item.launchTemplateId !== draft.launchTemplateId) ?? false;
  // The same for its version, which is empty until the user chooses one
  const isVersionGone =
    versions.isSuccess && !resolveVersion(versions.data, draft.launchTemplateVersion);
  const values = {
    ...draft,
    launchTemplateId: isTemplateGone ? null : draft.launchTemplateId,
    launchTemplateVersion: isVersionGone ? '' : draft.launchTemplateVersion,
  };

  function change(changes: Partial<AsgWizardValues>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function findInvalidStep(targetStepIndex: number): number | undefined {
    for (let stepIndex = STEP_INDEX.launchTemplate; stepIndex < targetStepIndex; stepIndex += 1) {
      if (!isStepValid(stepIndex, values, existingNames)) return stepIndex;
    }
    return undefined;
  }

  function goToStep({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex <= activeStepIndex) {
      setActiveStepIndex(requestedStepIndex);
      return;
    }
    const passedSteps = Array.from(
      { length: requestedStepIndex - activeStepIndex },
      (_unused, offset) => activeStepIndex + offset,
    );
    setValidatedSteps((current) => new Set([...current, ...passedSteps]));
    setActiveStepIndex(findInvalidStep(requestedStepIndex) ?? requestedStepIndex);
  }

  function submit(): void {
    const invalidStep = findInvalidStep(STEP_INDEX.review);
    if (invalidStep !== undefined) {
      setValidatedSteps((current) => new Set([...current, invalidStep]));
      setActiveStepIndex(invalidStep);
      return;
    }
    const input = toCreateInput(values);
    createGroup.mutate(input, {
      onSuccess: (group) => {
        notify({
          type: 'success',
          content: `Successfully created Auto Scaling group ${group.name}.`,
        });
        navigate(ec2Paths.autoScalingGroups);
      },
      onError: (error) => reportError(error, `Failed to create Auto Scaling group ${input.name}`),
    });
  }

  const showsErrors = (stepIndex: number) => validatedSteps.has(stepIndex);

  const steps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.launchTemplate],
      info: <InfoLink topic="Choose launch template or configuration" />,
      description:
        'Specify a launch template that contains settings common to all EC2 instances that are launched by this Auto Scaling group. If you currently use launch configurations, you might consider migrating to launch templates.',
      content: (
        <LaunchTemplateStep
          values={values}
          errors={
            showsErrors(STEP_INDEX.launchTemplate)
              ? validateLaunchTemplate(values, existingNames)
              : {}
          }
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.launchOptions],
      info: <InfoLink topic="Choose instance launch options" />,
      description:
        'Choose the VPC network environment that your instances are launched into, and customize the instance types and purchase options.',
      content: (
        <LaunchOptionsStep
          values={values}
          errors={showsErrors(STEP_INDEX.launchOptions) ? validateLaunchOptions(values) : {}}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.integrations],
      info: <InfoLink topic="Integrate with other services" />,
      description:
        'Use a load balancer to distribute network traffic across multiple servers. You can also customize health check replacements.',
      isOptional: true,
      content: (
        <IntegrationsStep
          values={values}
          errors={showsErrors(STEP_INDEX.integrations) ? validateIntegrations(values) : {}}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.groupSize],
      info: <InfoLink topic="Configure group size and scaling" />,
      description:
        "Define your group's desired capacity and scaling limits. You can optionally add automatic scaling to adjust the size of your group.",
      isOptional: true,
      content: (
        <GroupSizeStep
          values={values}
          errors={
            showsErrors(STEP_INDEX.groupSize)
              ? validateGroupSizeStep(values)
              : { size: {}, policy: {}, maintenance: {} }
          }
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.notifications],
      info: <InfoLink topic="Add notifications" />,
      description:
        'Send notifications to SNS topics whenever Amazon EC2 Auto Scaling launches or terminates the EC2 instances in your Auto Scaling group.',
      isOptional: true,
      content: (
        <NotificationsStep
          notifications={values.notifications}
          errors={
            showsErrors(STEP_INDEX.notifications) ? validateNotifications(values.notifications) : []
          }
          onChange={(notifications) => change({ notifications })}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.tags],
      info: <InfoLink topic="Add tags" />,
      description:
        'Add tags to help you search, filter, and track your Auto Scaling group across AWS. You can also choose to automatically add these tags to instances when they are launched.',
      isOptional: true,
      content: (
        <TagsStep
          tags={values.tags}
          errors={showsErrors(STEP_INDEX.tags) ? validateWizardTags(values.tags) : NO_TAG_ERRORS}
          onChange={(tags) => change({ tags })}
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
      allowSkipTo
      i18nStrings={I18N_STRINGS}
      submitButtonText="Create Auto Scaling group"
      isLoadingNextStep={createGroup.isPending}
      onNavigate={({ detail }) => goToStep(detail)}
      onCancel={() => navigate(ec2Paths.autoScalingGroups)}
      onSubmit={submit}
    />
  );
}
