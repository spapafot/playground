import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { VpcLink } from '../../vpc/components/network-links';
import { lambdaPaths } from '../../lambda/lambda-paths';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { ElbTagsTab } from '../load-balancers/ElbTags';
import { formatAttribute } from '../load-balancers/load-balancer-format';
import {
  useInstanceOptions,
  useLoadBalancingMutation,
} from '../load-balancers/load-balancers-queries';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { isSingleTargetType } from './SingleTargetField';
import {
  HEALTH_STATE_ORDER,
  healthStateLabel,
  protocolPort,
  TARGET_TYPE_LABELS,
  targetGroupAttributes,
  TargetHealthIndicator,
} from './target-group-format';
import type { RegisteredTarget, TargetGroupSummary } from './target-group-types';
import { targetGroupsApi } from './target-groups-api';
import { useTargetGroupAttributes, useTargetGroupTags, useTargets } from './target-groups-queries';
import {
  EditHealthCheckModal,
  EditTargetGroupAttributesModal,
  RegisterTargetsModal,
} from './TargetGroupModals';

const DETAIL_COLUMNS = 4;
const COUNT_COLUMNS = 4;
const FUNCTION_NAME_SEGMENT = 6;

interface TargetGroupTabProps {
  targetGroup: TargetGroupSummary;
}

export function TargetGroupDetails({ targetGroup }: TargetGroupTabProps) {
  const targets = useTargets(targetGroup.name);
  const countOf = (state: string) =>
    targets.data ? targets.data.filter((target) => target.state === state).length : MISSING_VALUE;
  return (
    <SpaceBetween size="l">
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          {
            label: 'Target type',
            value:
              TARGET_TYPE_LABELS[targetGroup.targetType ?? ''] ??
              formatValue(targetGroup.targetType),
          },
          { label: 'Protocol : Port', value: protocolPort(targetGroup) },
          { label: 'Protocol version', value: formatValue(targetGroup.protocolVersion) },
          { label: 'VPC', value: <VpcLink vpcId={targetGroup.vpcId} /> },
          { label: 'IP address type', value: formatValue(targetGroup.ipAddressType) },
          ...(targetGroup.targetControlPort === null
            ? []
            : [{ label: 'Target control port', value: targetGroup.targetControlPort }]),
          {
            label: 'Load balancer',
            value:
              targetGroup.loadBalancers.length === 0
                ? 'None associated'
                : targetGroup.loadBalancers.map((loadBalancer) => (
                    <Box key={loadBalancer.arn}>
                      <RouterLink href={ec2Paths.loadBalancer(loadBalancer.name)}>
                        {loadBalancer.name}
                      </RouterLink>
                    </Box>
                  )),
          },
          {
            label: 'ARN',
            value: <CopyableValue label="Target group ARN" value={targetGroup.arn} />,
          },
        ]}
      />
      <KeyValuePairs
        columns={COUNT_COLUMNS}
        items={[
          { label: 'Total targets', value: targets.data ? targets.data.length : MISSING_VALUE },
          ...HEALTH_STATE_ORDER.map((state) => ({
            label: healthStateLabel(state),
            value: countOf(state),
          })),
        ]}
      />
    </SpaceBetween>
  );
}

const TARGET_COLUMN_HEADERS: Readonly<Record<string, string>> = {
  instance: 'Instance ID',
  ip: 'IP address',
  lambda: 'Lambda function',
  alb: 'Application Load Balancer',
};

/** The page of a target in Playground; an IP address has none. */
function TargetLink({ targetType, id }: { targetType: string | null; id: string }) {
  if (targetType === 'instance') return <RouterLink href={ec2Paths.instance(id)}>{id}</RouterLink>;
  if (targetType === 'alb') {
    // loadbalancer/app/<name>/<id>
    const name = id.split('/').at(-2) ?? id;
    return <RouterLink href={ec2Paths.loadBalancer(name)}>{name}</RouterLink>;
  }
  if (targetType === 'lambda') {
    // arn:aws:lambda:<region>:<account>:function:<name>[:<version or alias>]
    const [name = id, qualifier] = id.split(':').slice(FUNCTION_NAME_SEGMENT);
    const label = qualifier ? `${name}:${qualifier}` : name;
    return <RouterLink href={lambdaPaths.function(name)}>{label}</RouterLink>;
  }
  return <>{id}</>;
}

function TargetsTab({ targetGroup }: TargetGroupTabProps) {
  const targets = useTargets(targetGroup.name);
  const instances = useInstanceOptions();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selected, setSelected] = useState<RegisteredTarget[]>([]);
  const [registering, setRegistering] = useState(false);
  const deregister = useLoadBalancingMutation((chosen: RegisteredTarget[]) =>
    targetGroupsApi.deregisterTargets(
      targetGroup.name,
      chosen.map((target) => ({ id: target.id, port: target.port ?? undefined })),
    ),
  );
  const isInstanceGroup = targetGroup.targetType === 'instance';
  // A Lambda or load balancer group holds one target
  const isFull = isSingleTargetType(targetGroup.targetType) && (targets.data?.length ?? 0) > 0;
  const nameOf = (id: string) =>
    instances.data?.find((instance) => instance.instanceId === id)?.name ?? null;
  const zoneOf = (target: RegisteredTarget) =>
    target.availabilityZone ??
    instances.data?.find((instance) => instance.instanceId === target.id)?.availabilityZone ??
    null;

  return (
    <>
      <Table
        items={targets.data ?? []}
        trackBy={(target) => `${target.id}:${target.port ?? ''}`}
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        loading={targets.isPending}
        loadingText="Loading targets"
        ariaLabels={{
          selectionGroupLabel: 'Targets selection',
          allItemsSelectionLabel: () => 'Select all targets',
          itemSelectionLabel: (_selection, target) => `Select ${target.id}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${targets.data?.length ?? 0})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh targets"
                  onClick={() => void targets.refetch()}
                />
                <Button
                  disabled={selected.length === 0}
                  loading={deregister.isPending}
                  onClick={() =>
                    deregister.mutate(selected, {
                      onSuccess: () => {
                        notify({
                          type: 'success',
                          content: `Successfully deregistered ${selected.length} targets.`,
                        });
                        setSelected([]);
                      },
                      onError: (error) => reportError(error, 'Failed to deregister targets'),
                    })
                  }
                >
                  Deregister
                </Button>
                <Button
                  disabled={isFull}
                  disabledReason={
                    isFull
                      ? 'A target group of this type has one target. Deregister it first.'
                      : undefined
                  }
                  onClick={() => setRegistering(true)}
                >
                  Register targets
                </Button>
              </SpaceBetween>
            }
          >
            Registered targets
          </Header>
        }
        empty={
          <EmptyState
            title="No registered targets"
            description={
              targets.error ? targets.error.message : 'This target group has no registered targets.'
            }
          />
        }
        columnDefinitions={[
          {
            id: 'id',
            header: TARGET_COLUMN_HEADERS[targetGroup.targetType ?? ''] ?? 'Target',
            cell: (target) => <TargetLink targetType={targetGroup.targetType} id={target.id} />,
            isRowHeader: true,
          },
          ...(isInstanceGroup
            ? [
                {
                  id: 'name',
                  header: 'Name',
                  cell: (target: RegisteredTarget) => formatValue(nameOf(target.id)),
                },
              ]
            : []),
          { id: 'port', header: 'Port', cell: (target) => formatValue(target.port) },
          { id: 'zone', header: 'Zone', cell: (target) => formatValue(zoneOf(target)) },
          {
            id: 'state',
            header: 'Health status',
            cell: (target) => <TargetHealthIndicator state={target.state} />,
          },
          {
            id: 'details',
            header: 'Health status details',
            cell: (target) => formatValue(target.description ?? target.reason),
          },
        ]}
      />
      {registering && (
        <RegisterTargetsModal
          targetGroup={targetGroup}
          registeredIds={(targets.data ?? []).map((target) => target.id)}
          onDismiss={() => setRegistering(false)}
        />
      )}
    </>
  );
}

function HealthChecksTab({ targetGroup }: TargetGroupTabProps) {
  const [editing, setEditing] = useState(false);
  const healthCheck = targetGroup.healthCheck;
  const isLambda = targetGroup.targetType === 'lambda';
  const seconds = (value: number | null) => (value === null ? MISSING_VALUE : `${value} seconds`);
  return (
    <Container
      header={
        <Header variant="h2" actions={<Button onClick={() => setEditing(true)}>Edit</Button>}>
          Health check settings
        </Header>
      }
    >
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          { label: 'Health checks', value: healthCheck.enabled ? 'Enabled' : 'Disabled' },
          ...(isLambda
            ? []
            : [
                { label: 'Protocol', value: formatValue(healthCheck.protocol) },
                {
                  label: 'Port',
                  value:
                    healthCheck.port === 'traffic-port'
                      ? 'Traffic port'
                      : formatValue(healthCheck.port),
                },
              ]),
          { label: 'Path', value: formatValue(healthCheck.path) },
          { label: 'Healthy threshold', value: formatValue(healthCheck.healthyThreshold) },
          { label: 'Unhealthy threshold', value: formatValue(healthCheck.unhealthyThreshold) },
          { label: 'Timeout', value: seconds(healthCheck.timeout) },
          { label: 'Interval', value: seconds(healthCheck.interval) },
          ...(healthCheck.successCodes !== null
            ? [{ label: 'Success codes', value: formatValue(healthCheck.successCodes) }]
            : []),
        ]}
      />
      {editing && (
        <EditHealthCheckModal targetGroup={targetGroup} onDismiss={() => setEditing(false)} />
      )}
    </Container>
  );
}

function AttributesTab({ targetGroup }: TargetGroupTabProps) {
  const attributes = useTargetGroupAttributes(targetGroup.name);
  const [editing, setEditing] = useState(false);
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button disabled={!attributes.data} onClick={() => setEditing(true)}>
              Edit
            </Button>
          }
        >
          Attributes
        </Header>
      }
    >
      {attributes.isPending && <LoadingState text="Loading attributes" />}
      {attributes.error && (
        <Alert type="error" header="Failed to load the attributes">
          {attributes.error.message}
        </Alert>
      )}
      {attributes.data && (
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={targetGroupAttributes(targetGroup).map((definition) => ({
            label: definition.label,
            value: formatAttribute(definition, attributes.data),
          }))}
        />
      )}
      {editing && (
        <EditTargetGroupAttributesModal
          targetGroup={targetGroup}
          onDismiss={() => setEditing(false)}
        />
      )}
    </Container>
  );
}

function TagsTab({ targetGroup }: TargetGroupTabProps) {
  const tags = useTargetGroupTags(targetGroup.name);
  const save = useLoadBalancingMutation((next: Ec2Tag[]) =>
    targetGroupsApi.setTags(targetGroup.name, next),
  );
  return <ElbTagsTab tags={tags} onSave={save.mutateAsync} />;
}

/** Targets, Health checks, Attributes and Tags; the split panel adds Details first. */
export function TargetGroupTabs({
  targetGroup,
  inSplitPanel = false,
}: TargetGroupTabProps & { inSplitPanel?: boolean }) {
  const tabs: TabsProps.Tab[] = [
    ...(inSplitPanel
      ? [
          {
            id: 'details',
            label: 'Details',
            content: <TargetGroupDetails targetGroup={targetGroup} />,
          },
        ]
      : []),
    { id: 'targets', label: 'Targets', content: <TargetsTab targetGroup={targetGroup} /> },
    {
      id: 'health-checks',
      label: 'Health checks',
      content: <HealthChecksTab targetGroup={targetGroup} />,
    },
    { id: 'attributes', label: 'Attributes', content: <AttributesTab targetGroup={targetGroup} /> },
    { id: 'tags', label: 'Tags', content: <TagsTab targetGroup={targetGroup} /> },
  ];
  return <Tabs tabs={tabs} ariaLabel="Target group details" />;
}
