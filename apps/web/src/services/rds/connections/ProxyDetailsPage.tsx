import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { formatPort } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useRdsTags } from '../rds-queries';
import {
  arnResourceName,
  formatClientAuthType,
  formatConstant,
  formatEnabled,
  formatEngineFamily,
  formatIamAuth,
  formatTargetRole,
  formatTargetType,
  formatTimeout,
  targetStateIndicator,
} from './connections-format';
import { useProxy, useTargetGroups, useTargets } from './connections-queries';
import type { Proxy } from './connections-types';
import { DeleteProxyModal } from './proxies/DeleteProxyModal';

function valueOrDash(value: string | null | undefined): string {
  return value || EMPTY_VALUE;
}

function ProxyConfiguration({ proxy }: { proxy: Proxy }) {
  const endpoint = proxy.endpoint
    ? `${proxy.endpoint.address}:${formatPort(proxy.endpoint.port)}`
    : null;
  return (
    <Container header={<Header variant="h2">Proxy configurations</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Proxy identifier', value: proxy.name },
          { label: 'Engine family', value: formatEngineFamily(proxy.engineFamily) },
          { label: 'Status', value: <RdsStatusIndicator status={proxy.status} /> },
          {
            label: 'Proxy endpoint',
            value: endpoint ? (
              <CopyableValue label="Proxy endpoint" value={endpoint} />
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Port', value: formatPort(proxy.endpoint?.port) },
          { label: 'VPC', value: valueOrDash(proxy.vpcId) },
          {
            label: 'Subnets',
            value:
              proxy.subnetIds.length > 0 ? (
                <SpaceBetween size="xxxs">
                  {proxy.subnetIds.map((subnetId) => (
                    <Box key={subnetId}>{subnetId}</Box>
                  ))}
                </SpaceBetween>
              ) : (
                EMPTY_VALUE
              ),
          },
          {
            label: 'VPC security groups',
            value: proxy.securityGroupIds.join(', ') || EMPTY_VALUE,
          },
          {
            label: 'IAM role',
            value: proxy.roleArn ? (
              <CopyableValue label="IAM role" value={proxy.roleArn}>
                {arnResourceName(proxy.roleArn)}
              </CopyableValue>
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Require Transport Layer Security', value: formatEnabled(proxy.requireTls) },
          {
            label: 'Idle client connection timeout',
            value: formatTimeout(proxy.idleClientTimeout),
          },
          { label: 'Enhanced logging', value: formatEnabled(proxy.debugLogging) },
          {
            label: 'Proxy ARN',
            value: <CopyableValue label="Proxy ARN" value={proxy.arn} />,
          },
          { label: 'Created', value: formatDateTime(proxy.createdAt) },
        ]}
      />
    </Container>
  );
}

function TargetGroupsTable({ name }: { name: string }) {
  const groups = useTargetGroups(name);
  return (
    <Table
      variant="container"
      items={groups.data ?? []}
      trackBy="name"
      loading={groups.isPending}
      loadingText="Loading target groups"
      ariaLabels={{ tableLabel: 'Target groups' }}
      header={<Header counter={`(${groups.data?.length ?? 0})`}>Target groups</Header>}
      empty={groups.error ? groups.error.message : 'No target groups'}
      columnDefinitions={[
        { id: 'name', header: 'Target group', cell: (group) => group.name, isRowHeader: true },
        { id: 'status', header: 'Status', cell: (group) => formatConstant(group.status) },
        {
          id: 'maxConnections',
          header: 'Connection pool maximum connections',
          cell: (group) =>
            group.maxConnectionsPercent === null ? EMPTY_VALUE : `${group.maxConnectionsPercent}%`,
        },
        {
          id: 'maxIdle',
          header: 'Maximum idle connections',
          cell: (group) =>
            group.maxIdleConnectionsPercent === null
              ? EMPTY_VALUE
              : `${group.maxIdleConnectionsPercent}%`,
        },
        {
          id: 'borrowTimeout',
          header: 'Connection borrow timeout',
          cell: (group) =>
            group.connectionBorrowTimeout === null
              ? EMPTY_VALUE
              : `${group.connectionBorrowTimeout} seconds`,
        },
        {
          id: 'initQuery',
          header: 'Initialization query',
          cell: (group) => valueOrDash(group.initQuery),
        },
      ]}
    />
  );
}

function TargetsTable({ name }: { name: string }) {
  const targets = useTargets(name);
  return (
    <Table
      variant="container"
      items={targets.data ?? []}
      trackBy={(target) => target.targetArn ?? target.rdsResourceId ?? ''}
      loading={targets.isPending}
      loadingText="Loading targets"
      wrapLines
      ariaLabels={{ tableLabel: 'Targets' }}
      header={
        <Header
          counter={`(${targets.data?.length ?? 0})`}
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh targets"
              loading={targets.isFetching && !targets.isPending}
              onClick={() => void targets.refetch()}
            />
          }
        >
          Targets
        </Header>
      }
      empty={targets.error ? targets.error.message : 'No targets'}
      columnDefinitions={[
        {
          id: 'target',
          header: 'Target',
          cell: (target) => valueOrDash(target.rdsResourceId),
          isRowHeader: true,
        },
        { id: 'type', header: 'Type', cell: (target) => formatTargetType(target.type) },
        { id: 'role', header: 'Role', cell: (target) => formatTargetRole(target.role) },
        {
          id: 'endpoint',
          header: 'Endpoint',
          cell: (target) => valueOrDash(target.endpoint?.address),
        },
        { id: 'port', header: 'Port', cell: (target) => formatPort(target.endpoint?.port) },
        {
          id: 'state',
          header: 'State',
          cell: (target) => (
            <StatusIndicator type={targetStateIndicator(target.state)}>
              {formatConstant(target.state)}
            </StatusIndicator>
          ),
        },
        { id: 'reason', header: 'Reason', cell: (target) => formatConstant(target.reason) },
        {
          id: 'description',
          header: 'Description',
          cell: (target) => valueOrDash(target.description),
        },
      ]}
    />
  );
}

function AuthenticationTable({ proxy }: { proxy: Proxy }) {
  return (
    <Table
      variant="container"
      items={proxy.auth}
      trackBy={(auth) => auth.secretArn ?? ''}
      wrapLines
      ariaLabels={{ tableLabel: 'Authentication' }}
      header={<Header counter={`(${proxy.auth.length})`}>Authentication</Header>}
      empty="No secrets"
      columnDefinitions={[
        {
          id: 'secret',
          header: 'Secrets Manager secret',
          cell: (auth) => valueOrDash(auth.secretArn),
          isRowHeader: true,
        },
        {
          id: 'clientAuth',
          header: 'Client authentication type',
          cell: (auth) => formatClientAuthType(auth.clientPasswordAuthType),
        },
        {
          id: 'iamAuth',
          header: 'IAM authentication',
          cell: (auth) => formatIamAuth(auth.iamAuth),
        },
      ]}
    />
  );
}

function ProxyTags({ arn }: { arn: string }) {
  const tags = useRdsTags(arn);
  if (tags.error) {
    return (
      <ResourceErrorAlert
        error={tags.error}
        resourceLabel="tags"
        onRetry={() => void tags.refetch()}
      />
    );
  }
  if (tags.isPending) return <LoadingState text="Loading tags" />;
  return <TagsTable tags={Object.fromEntries(tags.data.map((tag) => [tag.key, tag.value]))} />;
}

/** Proxy details (built without a capture). */
export function ProxyDetailsPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const proxy = useProxy(name);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  if (proxy.isPending) return <LoadingState text="Loading proxy" />;
  if (isNotFound(proxy.error)) {
    return (
      <NotFoundState
        title="Proxy not found"
        message={`The proxy ${name} doesn't exist or was deleted.`}
        backHref={rdsPaths.proxies}
        backText="Go to proxies"
      />
    );
  }
  if (proxy.error) {
    return (
      <ResourceErrorAlert
        error={proxy.error}
        resourceLabel="proxy"
        onRetry={() => void proxy.refetch()}
      />
    );
  }
  const details = proxy.data;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>
            <Button variant="primary" onClick={() => navigate(rdsPaths.editProxy(details.name))}>
              Modify
            </Button>
          </SpaceBetween>
        }
      >
        {details.name}
      </Header>
      <ProxyConfiguration proxy={details} />
      <TargetGroupsTable name={details.name} />
      <TargetsTable name={details.name} />
      <AuthenticationTable proxy={details} />
      <ProxyTags arn={details.arn} />
      {isDeleteOpen && (
        <DeleteProxyModal
          name={details.name}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(rdsPaths.proxies)}
        />
      )}
    </SpaceBetween>
  );
}
