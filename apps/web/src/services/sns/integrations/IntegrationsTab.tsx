import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { eventbridgePaths } from '../../eventbridge/eventbridge-paths';
import { s3Paths } from '../../s3/s3-paths';
import { useTopicIntegrations } from '../sns-queries';
import type { IntegrationType, TopicIntegration } from '../sns-types';

const TYPE_LABELS: Record<IntegrationType, string> = {
  alarm: 'Amazon CloudWatch alarm',
  bucket: 'Amazon S3 event notification',
  pipe: 'Amazon EventBridge pipe',
  rule: 'Amazon EventBridge rule',
  schedule: 'Amazon EventBridge schedule',
};

function integrationHref({ type, name, parent }: TopicIntegration): string | null {
  switch (type) {
    case 'alarm':
      return cloudwatchPaths.alarm(name);
    case 'bucket':
      return s3Paths.bucket(name);
    case 'rule':
      return eventbridgePaths.rule(parent ?? '', name);
    case 'schedule':
      return eventbridgePaths.schedule(parent ?? '', name);
    case 'pipe':
      return null;
  }
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TopicIntegration>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (integration) => {
      const href = integrationHref(integration);
      return href ? <RouterLink href={href}>{integration.name}</RouterLink> : integration.name;
    },
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => TYPE_LABELS[type],
    sortingField: 'type',
  },
  {
    id: 'parent',
    header: 'Event bus or schedule group',
    cell: ({ parent }) => parent ?? EMPTY_VALUE,
    sortingField: 'parent',
  },
];

/** The resources of other services that send messages to the topic. Built without a capture. */
export function IntegrationsTab({ topicArn }: { topicArn: string }) {
  const query = useTopicIntegrations(topicArn);

  return (
    <ResourceTable
      title="Integrations"
      variant="container"
      description="Resources of other AWS services that send messages to this topic."
      query={query}
      columnDefinitions={COLUMN_DEFINITIONS}
      getKey={({ type, name, parent }) => `${type}/${parent ?? ''}/${name}`}
      getName={({ name }) => name}
      getSearchTexts={({ type, name, parent }) => [name, TYPE_LABELS[type], parent ?? '']}
      emptyTitle="No integrations"
      emptyDescription="No alarm, rule, pipe, schedule or bucket sends messages to this topic."
    />
  );
}
