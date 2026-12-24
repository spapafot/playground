import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { formatValue, MISSING_VALUE } from '../../ec2-format';
import {
  formatList,
  metricTypeLabel,
  notificationTypesLabel,
  resolveVersion,
  versionLabel,
} from '../asg-format';
import { maintenanceBehaviorLabel, shownPercentages } from '../instance-maintenance';
import {
  useLaunchTemplateOptions,
  useLaunchTemplateVersions,
  useTargetGroupOptions,
} from '../auto-scaling-groups-queries';
import {
  attachedTargetGroupArns,
  STEP_INDEX,
  STEP_TITLES,
  type AsgWizardValues,
} from './asg-wizard-model';

const REVIEW_COLUMNS = 3;

interface ReviewSectionProps {
  stepIndex: number;
  onEdit: (stepIndex: number) => void;
  children: ReactNode;
}

function ReviewSection({ stepIndex, onEdit, children }: ReviewSectionProps) {
  const title = `Step ${stepIndex + 1}: ${STEP_TITLES[stepIndex] ?? ''}`;
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button ariaLabel={`Edit ${title}`} onClick={() => onEdit(stepIndex)}>
              Edit
            </Button>
          }
        >
          {title}
        </Header>
      }
    >
      {children}
    </Container>
  );
}

interface ReviewStepProps {
  values: AsgWizardValues;
  onEdit: (stepIndex: number) => void;
}

/** The last step: what each step chose, with Edit buttons back to it. */
export function ReviewStep({ values, onEdit }: ReviewStepProps) {
  const templates = useLaunchTemplateOptions();
  const versions = useLaunchTemplateVersions(values.launchTemplateId);
  const targetGroups = useTargetGroupOptions();
  const template = templates.data?.find(
    (item) => item.launchTemplateId === values.launchTemplateId,
  );
  const version = resolveVersion(versions.data, values.launchTemplateVersion);
  const targetGroupNames = attachedTargetGroupArns(values).map(
    (arn) =>
      targetGroups.data?.find((targetGroup) => targetGroup.targetGroupArn === arn)
        ?.targetGroupName ?? arn,
  );
  const policy = values.policy;
  const maintenance = shownPercentages(values.maintenance);

  return (
    <SpaceBetween size="l">
      <ReviewSection stepIndex={STEP_INDEX.launchTemplate} onEdit={onEdit}>
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            { label: 'Auto Scaling group name', value: values.name.trim() },
            {
              label: 'Launch template',
              value: formatValue(template?.launchTemplateName ?? values.launchTemplateId),
            },
            { label: 'Version', value: versionLabel(values.launchTemplateVersion) },
            { label: 'AMI ID', value: formatValue(version?.imageId) },
            { label: 'Instance type', value: formatValue(version?.instanceType) },
            { label: 'Key pair name', value: formatValue(version?.keyName) },
          ]}
        />
      </ReviewSection>
      <ReviewSection stepIndex={STEP_INDEX.launchOptions} onEdit={onEdit}>
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            { label: 'VPC', value: formatValue(values.vpcId) },
            { label: 'Availability Zones and subnets', value: formatList(values.subnetIds) },
          ]}
        />
      </ReviewSection>
      <ReviewSection stepIndex={STEP_INDEX.integrations} onEdit={onEdit}>
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            {
              label: 'Load balancing',
              value:
                values.loadBalancing === 'existing'
                  ? 'Attach to an existing load balancer'
                  : 'No load balancer',
            },
            { label: 'Load balancer target groups', value: formatList(targetGroupNames) },
            {
              label: 'Health check type',
              value: values.elbHealthCheck ? 'EC2, ELB' : 'EC2',
            },
            {
              label: 'Health check grace period',
              value: `${values.healthCheckGracePeriod.trim()} seconds`,
            },
          ]}
        />
      </ReviewSection>
      <ReviewSection stepIndex={STEP_INDEX.groupSize} onEdit={onEdit}>
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            { label: 'Desired capacity', value: values.desiredCapacity.trim() },
            { label: 'Min desired capacity', value: values.minSize.trim() },
            { label: 'Max desired capacity', value: values.maxSize.trim() },
            {
              label: 'Automatic scaling',
              value:
                values.scaling === 'target-tracking'
                  ? 'Target tracking scaling policy'
                  : 'No scaling policies',
            },
            ...(values.scaling === 'target-tracking'
              ? [
                  { label: 'Scaling policy name', value: policy.policyName.trim() },
                  { label: 'Metric type', value: metricTypeLabel(policy.metricType) },
                  { label: 'Target value', value: policy.targetValue.trim() },
                  { label: 'Instance warmup', value: `${policy.instanceWarmup.trim()} seconds` },
                  { label: 'Scale in', value: policy.disableScaleIn ? 'Disabled' : 'Enabled' },
                ]
              : []),
            {
              label: 'Instance maintenance policy',
              value: maintenanceBehaviorLabel(values.maintenance.behavior),
            },
            ...(values.maintenance.behavior === 'none'
              ? []
              : [
                  {
                    label: 'Minimum healthy percentage',
                    value: `${maintenance.minHealthy.trim()}%`,
                  },
                  {
                    label: 'Maximum healthy percentage',
                    value: `${maintenance.maxHealthy.trim()}%`,
                  },
                ]),
          ]}
        />
      </ReviewSection>
      <ReviewSection stepIndex={STEP_INDEX.notifications} onEdit={onEdit}>
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={
            values.notifications.length === 0
              ? [{ label: 'Notifications', value: MISSING_VALUE }]
              : values.notifications.map((notification) => ({
                  label: notification.topicArn?.split(':').at(-1) ?? MISSING_VALUE,
                  value: notificationTypesLabel(notification.types),
                }))
          }
        />
      </ReviewSection>
      <ReviewSection stepIndex={STEP_INDEX.tags} onEdit={onEdit}>
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={
            values.tags.length === 0
              ? [{ label: 'Tags', value: MISSING_VALUE }]
              : values.tags.map((tag) => ({
                  label: tag.key.trim(),
                  value: `${tag.value || MISSING_VALUE}${tag.propagateAtLaunch ? ' (tag new instances)' : ''}`,
                }))
          }
        />
      </ReviewSection>
    </SpaceBetween>
  );
}
