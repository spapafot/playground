import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { StackDetail, TemplateSummary } from '../cloudformation-types';
import { STACK_OPTIONS_URL } from '../documentation';
import { NOTIFICATIONS_DESCRIPTION, ROLLBACK_DESCRIPTION, TAGS_DESCRIPTION } from './option-texts';
import {
  CapabilitiesSection,
  CreationFields,
  DeploymentSection,
  ExpandableOptions,
  NotificationFields,
  type OptionSectionProps,
  PermissionsSection,
  PolicyFields,
  RollbackFields,
  TagsFields,
} from './OptionSections';
import {
  CreationReview,
  DeploymentReview,
  NotificationReview,
  PermissionsReview,
  PolicyReview,
  RollbackReview,
  TagsReview,
} from './ReviewSections';
import type { StackOptions } from './stack-options';

interface StackOptionsStepProps extends OptionSectionProps {
  summary: TemplateSummary;
  /** Null for a new stack. */
  stack: StackDetail | null;
}

/** "Configure stack options" of a new stack and of an update. */
export function StackOptionsStep({ summary, stack, ...section }: StackOptionsStepProps) {
  const { errors } = section;
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" description={TAGS_DESCRIPTION}>
            Tags - <i>optional</i>
          </Header>
        }
      >
        <TagsFields {...section} />
      </Container>
      <PermissionsSection {...section} stack={stack} />
      <DeploymentSection {...section} stack={stack} />
      <Header
        variant="h2"
        description={
          <>
            You can set additional options for your stack, like notification options and a stack
            policy.{' '}
            <Link href={STACK_OPTIONS_URL} external>
              Learn more
            </Link>
          </>
        }
      >
        Additional settings
      </Header>
      <ExpandableOptions
        title="Stack policy"
        description="Defines the resources that you want to protect from unintentional updates during a stack update."
        hasError={errors.stackPolicy !== undefined}
      >
        <PolicyFields {...section} isExistingStack={stack !== null} />
      </ExpandableOptions>
      <ExpandableOptions
        title="Rollback configuration"
        description={ROLLBACK_DESCRIPTION}
        hasError={Boolean(errors.monitoringTime ?? errors.alarmArns)}
      >
        <RollbackFields {...section} />
      </ExpandableOptions>
      <ExpandableOptions
        title="Notification options"
        description={NOTIFICATIONS_DESCRIPTION}
        hasError={errors.topicArns !== undefined}
      >
        <NotificationFields {...section} />
      </ExpandableOptions>
      {!stack && (
        <ExpandableOptions
          title="Stack creation options"
          description="Specify the timeout and termination protection options for stack creation."
          hasError={errors.timeout !== undefined}
        >
          <CreationFields {...section} />
        </ExpandableOptions>
      )}
      <CapabilitiesSection {...section} summary={summary} />
    </SpaceBetween>
  );
}

interface StackOptionsReviewProps {
  options: StackOptions;
  /** Null for a new stack. */
  stack: StackDetail | null;
  storedPolicy?: string | null;
}

export function StackOptionsReview({
  options,
  stack,
  storedPolicy = null,
}: StackOptionsReviewProps) {
  return (
    <SpaceBetween size="l">
      <TagsReview options={options} />
      <PermissionsReview options={options} stack={stack} />
      <DeploymentReview options={options} />
      <PolicyReview options={options} storedPolicy={storedPolicy} />
      <RollbackReview options={options} stack={stack} />
      <NotificationReview options={options} />
      {!stack && <CreationReview options={options} />}
    </SpaceBetween>
  );
}
