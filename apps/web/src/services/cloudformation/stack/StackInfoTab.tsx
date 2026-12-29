import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { indentJson } from '../../../utils/json';
import { formatActivated, formatTime } from '../cloudformation-format';
import { cloudformationPaths, nameFromId } from '../cloudformation-paths';
import { useStack, useStackPolicy } from '../cloudformation-queries';
import type { StackDetail } from '../cloudformation-types';
import {
  ArnLink,
  KeyValue,
  NotificationSection,
  RollbackSection,
  TagsSection,
} from '../components/StackSettings';
import { StackStatus } from '../components/StackStatus';
import { isDeleted } from '../stack-status';

function StackLink({ stackId }: { stackId: string | null }) {
  if (!stackId) return EMPTY_VALUE;
  return <RouterLink href={cloudformationPaths.stack(stackId)}>{nameFromId(stackId)}</RouterLink>;
}

function RefreshStackButton({ stack, label }: { stack: StackDetail; label: string }) {
  const { isFetching, refetch } = useStack(stack.id);
  return (
    <Button
      iconName="refresh"
      ariaLabel={`Refresh ${label}`}
      loading={isFetching}
      onClick={() => void refetch()}
    />
  );
}

function Overview({ stack }: { stack: StackDetail }) {
  return (
    <Container
      header={
        <Header variant="h2" actions={<RefreshStackButton stack={stack} label="overview" />}>
          Overview
        </Header>
      }
    >
      <ColumnLayout columns={2} borders="horizontal">
        <KeyValue label="Stack ID">
          <CopyableValue label="Stack ID" value={stack.id} />
        </KeyValue>
        <KeyValue label="Description">{stack.description ?? EMPTY_VALUE}</KeyValue>
        <SpaceBetween size="m">
          <KeyValue label="Status">
            <StackStatus status={stack.status} />
          </KeyValue>
          <KeyValue label="Detailed status">
            <StackStatus status={stack.detailedStatus} />
          </KeyValue>
        </SpaceBetween>
        <KeyValue label="Status reason">{stack.statusReason ?? EMPTY_VALUE}</KeyValue>
        <KeyValue label="Root stack">
          <StackLink stackId={stack.rootId} />
        </KeyValue>
        <KeyValue label="Parent stack">
          <StackLink stackId={stack.parentId} />
        </KeyValue>
        <SpaceBetween size="m">
          <KeyValue label="Created time">{formatTime(stack.createdTime)}</KeyValue>
          <KeyValue label="Updated time">{formatTime(stack.updatedTime)}</KeyValue>
        </SpaceBetween>
        <KeyValue label="Deleted time">{formatTime(stack.deletedTime)}</KeyValue>
        <KeyValue label="Drift status">
          <StackStatus status={stack.driftStatus} />
        </KeyValue>
        <KeyValue label="Last drift check time">{formatTime(stack.lastDriftCheckTime)}</KeyValue>
        <KeyValue label="Termination protection">
          {formatActivated(stack.terminationProtection)}
        </KeyValue>
        <KeyValue label="IAM role">
          {stack.roleArn ? <ArnLink arn={stack.roleArn} /> : EMPTY_VALUE}
        </KeyValue>
      </ColumnLayout>
    </Container>
  );
}

function LatestOperations({ stack }: { stack: StackDetail }) {
  if (stack.latestOperations.length === 0) return null;
  return (
    <Container
      header={
        <Header variant="h2" actions={<RefreshStackButton stack={stack} label="operations" />}>
          Latest operations
        </Header>
      }
    >
      <SpaceBetween size="l">
        {stack.latestOperations.map(({ id, type }, index) => (
          <SpaceBetween key={id} size="s">
            <Box variant="h3">Operation {index + 1}</Box>
            <ColumnLayout columns={2}>
              <KeyValue label="Operation ID">{id}</KeyValue>
              <KeyValue label="Operation type">{type ?? EMPTY_VALUE}</KeyValue>
            </ColumnLayout>
          </SpaceBetween>
        ))}
      </SpaceBetween>
    </Container>
  );
}

function StackPolicy({ stack }: { stack: StackDetail }) {
  const isGone = isDeleted(stack);
  const { data: policy, error, isPending, refetch } = useStackPolicy(stack.id, !isGone);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Defines the resources that you want to protect from unintentional updates during a stack update."
        >
          Stack policy
        </Header>
      }
    >
      {isGone ? (
        <EmptyState title="No stack policy" description="The policy went away with the stack" />
      ) : error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="the stack policy"
          onRetry={() => void refetch()}
        />
      ) : isPending ? (
        <Box color="text-status-inactive">Loading stack policy</Box>
      ) : policy ? (
        <JsonBlock text={indentJson(policy)} label="Stack policy" showCopyButton />
      ) : (
        <EmptyState title="No stack policy" description="There is no stack policy defined" />
      )}
    </Container>
  );
}

export function StackInfoTab({ stack }: { stack: StackDetail }) {
  return (
    <SpaceBetween size="l">
      <Overview stack={stack} />
      <LatestOperations stack={stack} />
      <TagsSection
        tags={stack.tags}
        description="Stack-level tags will apply to all supported resources in your stack. You can add up to 50 unique tags for each stack."
      />
      <StackPolicy stack={stack} />
      <RollbackSection
        configuration={stack.rollbackConfiguration}
        description="Specifies alarms for CloudFormation to monitor when creating and updating the stack. If the operation breaches an alarm threshold, CloudFormation rolls it back."
      />
      <NotificationSection
        topicArns={stack.notificationArns}
        description="Specifies where notifications about stack actions will be sent."
      />
    </SpaceBetween>
  );
}
