import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { resourceHref } from '../../resource-pages';
import { formatMinutes } from '../cloudformation-format';
import type { RollbackConfiguration } from '../cloudformation-types';
import { ListTable } from './ListTable';

const ALARM_ARN = /^arn:[^:]+:cloudwatch:[^:]*:[^:]*:alarm:(.+)$/;
/** A composite alarm has another page in AWS and none in Playground. */
const METRIC_ALARM_TYPE = 'AWS::CloudWatch::Alarm';

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <div>{children}</div>
    </div>
  );
}

/** An ARN as a link to its page in Playground, or as text without one. */
export function ArnLink({ arn }: { arn: string }) {
  const href = resourceHref(arn);
  return href ? <RouterLink href={href}>{arn}</RouterLink> : <>{arn}</>;
}

function AlarmLink({ arn, type }: { arn: string; type: string }) {
  const name = type === METRIC_ALARM_TYPE ? ALARM_ARN.exec(arn)?.[1] : undefined;
  return name ? <RouterLink href={cloudwatchPaths.alarm(name)}>{arn}</RouterLink> : <>{arn}</>;
}

interface TagsSectionProps {
  tags: Readonly<Record<string, string>>;
  description?: string;
}

export function TagsSection({ tags, description }: TagsSectionProps) {
  return (
    <ListTable
      title="Tags"
      label="tags"
      description={description}
      source={{ data: Object.entries(tags).map(([key, value]) => ({ key, value })) }}
      columns={[
        {
          id: 'key',
          header: 'Key',
          cell: ({ key }) => key,
          sortingField: 'key',
          isRowHeader: true,
        },
        { id: 'value', header: 'Value', cell: ({ value }) => value || '-', sortingField: 'value' },
      ]}
      getKey={({ key }) => key}
      getSearchTexts={({ key, value }) => [key, value]}
      searchPlaceholder="Search tags"
      emptyTitle="No tags"
      emptyDescription="There are no tags defined for this stack"
      hidesPreferences
    />
  );
}

interface RollbackSectionProps {
  configuration: RollbackConfiguration;
  description?: string;
}

export function RollbackSection({ configuration, description }: RollbackSectionProps) {
  const { monitoringTimeInMinutes, triggers } = configuration;
  return (
    <Container
      header={
        <Header variant="h2" description={description}>
          Rollback configuration
        </Header>
      }
    >
      <SpaceBetween size="l">
        <KeyValue label="Monitoring time">
          {formatMinutes(monitoringTimeInMinutes || null)}
        </KeyValue>
        <Table
          variant="embedded"
          items={triggers}
          trackBy="arn"
          ariaLabels={{ tableLabel: 'CloudWatch alarms' }}
          wrapLines
          columnDefinitions={[
            {
              id: 'arn',
              header: 'CloudWatch alarm ARN',
              cell: (trigger) => <AlarmLink {...trigger} />,
            },
          ]}
          empty={<Box color="inherit">No rollback triggers</Box>}
        />
      </SpaceBetween>
    </Container>
  );
}

interface NotificationSectionProps {
  topicArns: readonly string[];
  description?: string;
}

export function NotificationSection({ topicArns, description }: NotificationSectionProps) {
  return (
    <Table
      items={topicArns.map((arn) => ({ arn }))}
      trackBy="arn"
      ariaLabels={{ tableLabel: 'Notification options' }}
      wrapLines
      header={
        <Header variant="h2" description={description}>
          Notification options
        </Header>
      }
      columnDefinitions={[
        { id: 'arn', header: 'SNS topic ARN', cell: ({ arn }) => <ArnLink arn={arn} /> },
      ]}
      empty={
        <EmptyState
          title="No notification options"
          description="There are no notification options defined"
        />
      }
    />
  );
}
