import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormModal } from '../components/FormModal';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  ClassicHealthCheckFields,
  DEFAULT_CLASSIC_HEALTH_CHECK,
  toClassicHealthCheck,
  toClassicHealthCheckDraft,
  validateClassicHealthCheck,
} from './ClassicHealthCheckFields';
import { ElbTagsTab } from './ElbTags';
import { InstancePickerModal } from './InstancePicker';
import { DEFAULT_LISTENER_PORT, validatePort } from './listener-protocols';
import { formatSwitch } from './load-balancer-format';
import type { ClassicListener, ClassicLoadBalancerDetail } from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import {
  useClassicAttributes,
  useClassicInstanceHealth,
  useClassicTags,
  useInstanceOptions,
  useLoadBalancingMutation,
} from './load-balancers-queries';
import { LoadBalancerDetails } from './LoadBalancerDetails';
import { EditClassicAttributesModal } from './LoadBalancerModals';
import { NetworkMappingTab, SecurityTab } from './LoadBalancerTabs';

export const CLASSIC_PROTOCOLS = ['HTTP', 'TCP'];
const DETAIL_COLUMNS = 3;

const HEALTH_STATES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  InService: 'success',
  OutOfService: 'error',
};

interface ClassicTabProps {
  loadBalancer: ClassicLoadBalancerDetail;
}

export function classicListenerLabel(listener: Pick<ClassicListener, 'protocol' | 'port'>) {
  return `${listener.protocol}:${listener.port}`;
}

function AddClassicListenerModal({
  loadBalancer,
  onDismiss,
}: ClassicTabProps & { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const usedPorts = new Set(loadBalancer.listeners.map((listener) => listener.port));
  const [protocol, setProtocol] = useState('HTTP');
  const [port, setPort] = useState(
    usedPorts.has(DEFAULT_LISTENER_PORT) ? '' : String(DEFAULT_LISTENER_PORT),
  );
  const [instanceProtocol, setInstanceProtocol] = useState('HTTP');
  const [instancePort, setInstancePort] = useState(String(DEFAULT_LISTENER_PORT));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const add = useLoadBalancingMutation((listener: ClassicListener) =>
    loadBalancersApi.addClassicListener(loadBalancer.name, listener),
  );
  const portError =
    validatePort(port) ??
    (usedPorts.has(Number(port)) ? 'Each listener needs its own port.' : undefined);
  const instancePortError = validatePort(instancePort);

  function submit(): void {
    setHasSubmitted(true);
    if (portError || instancePortError) return;
    add.mutate(
      { protocol, port: Number(port), instanceProtocol, instancePort: Number(instancePort) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Successfully added the listener.' });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to add the listener'),
      },
    );
  }

  const protocolOptions = CLASSIC_PROTOCOLS.map((value) => ({ value, label: value }));
  return (
    <FormModal
      header="Add listener"
      saveLabel="Add"
      saving={add.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <SpaceBetween direction="horizontal" size="m">
          <FormField label="Listener protocol" controlId="classic-add-protocol">
            <Select
              controlId="classic-add-protocol"
              options={protocolOptions}
              selectedOption={{ value: protocol, label: protocol }}
              onChange={({ detail }) => setProtocol(detail.selectedOption.value ?? protocol)}
            />
          </FormField>
          <FormField
            label="Listener port"
            controlId="classic-add-port"
            constraintText="1-65535"
            errorText={hasSubmitted ? portError : undefined}
          >
            <Input
              controlId="classic-add-port"
              type="number"
              value={port}
              onChange={({ detail }) => setPort(detail.value)}
            />
          </FormField>
        </SpaceBetween>
        <SpaceBetween direction="horizontal" size="m">
          <FormField label="Instance protocol" controlId="classic-add-instance-protocol">
            <Select
              controlId="classic-add-instance-protocol"
              options={protocolOptions}
              selectedOption={{ value: instanceProtocol, label: instanceProtocol }}
              onChange={({ detail }) =>
                setInstanceProtocol(detail.selectedOption.value ?? instanceProtocol)
              }
            />
          </FormField>
          <FormField
            label="Instance port"
            controlId="classic-add-instance-port"
            constraintText="1-65535"
            errorText={hasSubmitted ? instancePortError : undefined}
          >
            <Input
              controlId="classic-add-instance-port"
              type="number"
              value={instancePort}
              onChange={({ detail }) => setInstancePort(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </SpaceBetween>
    </FormModal>
  );
}

function ClassicListenersTab({ loadBalancer }: ClassicTabProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selected, setSelected] = useState<ClassicListener | undefined>();
  const [isAdding, setIsAdding] = useState(false);
  const [deletingListener, setDeletingListener] = useState<ClassicListener | undefined>();
  const remove = useLoadBalancingMutation((port: number) =>
    loadBalancersApi.deleteClassicListener(loadBalancer.name, port),
  );

  return (
    <>
      <Table
        items={loadBalancer.listeners}
        trackBy="port"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems[0])}
        ariaLabels={{
          selectionGroupLabel: 'Listeners selection',
          itemSelectionLabel: (_selection, listener) => `Select ${classicListenerLabel(listener)}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${loadBalancer.listeners.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected || loadBalancer.listeners.length < 2}
                  onClick={() => setDeletingListener(selected)}
                >
                  Delete
                </Button>
                <Button onClick={() => setIsAdding(true)}>Add listener</Button>
              </SpaceBetween>
            }
          >
            Listeners
          </Header>
        }
        empty={
          <EmptyState title="No listeners" description="This load balancer has no listeners." />
        }
        columnDefinitions={[
          {
            id: 'protocol',
            header: 'Load balancer protocol',
            cell: (listener) => listener.protocol,
            isRowHeader: true,
          },
          { id: 'port', header: 'Load balancer port', cell: (listener) => listener.port },
          {
            id: 'instanceProtocol',
            header: 'Instance protocol',
            cell: (listener) => listener.instanceProtocol,
          },
          {
            id: 'instancePort',
            header: 'Instance port',
            cell: (listener) => listener.instancePort,
          },
        ]}
      />
      {isAdding && (
        <AddClassicListenerModal loadBalancer={loadBalancer} onDismiss={() => setIsAdding(false)} />
      )}
      {deletingListener && (
        <FormModal
          header="Delete listener"
          saveLabel="Delete"
          saving={remove.isPending}
          onDismiss={() => setDeletingListener(undefined)}
          onSave={() =>
            remove.mutate(deletingListener.port, {
              onSuccess: () => {
                notify({
                  type: 'success',
                  content: `Successfully deleted listener ${classicListenerLabel(deletingListener)}.`,
                });
                setSelected(undefined);
                setDeletingListener(undefined);
              },
              onError: (error) => reportError(error, 'Failed to delete the listener'),
            })
          }
        >
          Delete the listener {classicListenerLabel(deletingListener)}? You can&apos;t undo this
          action.
        </FormModal>
      )}
    </>
  );
}

function EditHealthCheckModal({
  loadBalancer,
  onDismiss,
}: ClassicTabProps & { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [draft, setDraft] = useState(() =>
    loadBalancer.healthCheck
      ? toClassicHealthCheckDraft(loadBalancer.healthCheck)
      : DEFAULT_CLASSIC_HEALTH_CHECK,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateClassicHealthCheck(draft);
  const save = useLoadBalancingMutation(() =>
    loadBalancersApi.setClassicHealthCheck(loadBalancer.name, toClassicHealthCheck(draft)),
  );

  return (
    <FormModal
      header="Edit health check settings"
      saving={save.isPending}
      onDismiss={onDismiss}
      onSave={() => {
        setHasSubmitted(true);
        if (Object.keys(errors).length > 0) return;
        save.mutate(undefined, {
          onSuccess: () => {
            notify({ type: 'success', content: 'Successfully updated the health check settings.' });
            onDismiss();
          },
          onError: (error) => reportError(error, 'Failed to update the health check settings'),
        });
      }}
    >
      <ClassicHealthCheckFields
        value={draft}
        onChange={setDraft}
        errors={hasSubmitted ? errors : {}}
      />
    </FormModal>
  );
}

function ClassicHealthCheckTab({ loadBalancer }: ClassicTabProps) {
  const [editing, setEditing] = useState(false);
  const healthCheck = loadBalancer.healthCheck;
  return (
    <Container
      header={
        <Header variant="h2" actions={<Button onClick={() => setEditing(true)}>Edit</Button>}>
          Health checks
        </Header>
      }
    >
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          { label: 'Ping target', value: formatValue(healthCheck?.target) },
          {
            label: 'Timeout',
            value: healthCheck ? `${healthCheck.timeout} seconds` : MISSING_VALUE,
          },
          {
            label: 'Interval',
            value: healthCheck ? `${healthCheck.interval} seconds` : MISSING_VALUE,
          },
          { label: 'Unhealthy threshold', value: formatValue(healthCheck?.unhealthyThreshold) },
          { label: 'Healthy threshold', value: formatValue(healthCheck?.healthyThreshold) },
        ]}
      />
      {editing && (
        <EditHealthCheckModal loadBalancer={loadBalancer} onDismiss={() => setEditing(false)} />
      )}
    </Container>
  );
}

function ClassicInstancesTab({ loadBalancer }: ClassicTabProps) {
  const health = useClassicInstanceHealth(loadBalancer.name);
  const instances = useInstanceOptions();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [registering, setRegistering] = useState(false);
  const register = useLoadBalancingMutation((ids: string[]) =>
    loadBalancersApi.registerClassicInstances(loadBalancer.name, ids),
  );
  const deregister = useLoadBalancingMutation((ids: string[]) =>
    loadBalancersApi.deregisterClassicInstances(loadBalancer.name, ids),
  );
  const rows = (health.data ?? []).map((entry) => {
    const instance = instances.data?.find((candidate) => candidate.instanceId === entry.instanceId);
    return { ...entry, name: instance?.name ?? null, zone: instance?.availabilityZone ?? null };
  });

  return (
    <>
      <Table
        items={rows}
        trackBy="instanceId"
        selectionType="multi"
        selectedItems={rows.filter((row) => selectedIds.includes(row.instanceId))}
        onSelectionChange={({ detail }) =>
          setSelectedIds(detail.selectedItems.map((row) => row.instanceId))
        }
        loading={health.isPending}
        loadingText="Loading instances"
        ariaLabels={{
          selectionGroupLabel: 'Instances selection',
          allItemsSelectionLabel: () => 'Select all instances',
          itemSelectionLabel: (_selection, row) => `Select ${row.instanceId}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${rows.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh target instances"
                  onClick={() => void health.refetch()}
                />
                <Button
                  disabled={selectedIds.length === 0}
                  loading={deregister.isPending}
                  onClick={() =>
                    deregister.mutate(selectedIds, {
                      onSuccess: () => {
                        notify({
                          type: 'success',
                          content: `Successfully deregistered ${selectedIds.length} instances.`,
                        });
                        setSelectedIds([]);
                      },
                      onError: (error) => reportError(error, 'Failed to deregister instances'),
                    })
                  }
                >
                  Deregister
                </Button>
                <Button onClick={() => setRegistering(true)}>Manage instances</Button>
              </SpaceBetween>
            }
          >
            Target instances
          </Header>
        }
        empty={
          <EmptyState
            title="No instances"
            description={
              health.error
                ? health.error.message
                : 'No instances are registered with this load balancer.'
            }
          />
        }
        columnDefinitions={[
          {
            id: 'instanceId',
            header: 'Instance ID',
            cell: (row) => (
              <RouterLink href={ec2Paths.instance(row.instanceId)}>{row.instanceId}</RouterLink>
            ),
            isRowHeader: true,
          },
          { id: 'name', header: 'Name', cell: (row) => formatValue(row.name) },
          { id: 'zone', header: 'Zone', cell: (row) => formatValue(row.zone) },
          {
            id: 'state',
            header: 'Health status',
            cell: (row) =>
              row.state ? (
                <StatusIndicator type={HEALTH_STATES[row.state] ?? 'info'}>
                  {row.state}
                </StatusIndicator>
              ) : (
                MISSING_VALUE
              ),
          },
          { id: 'description', header: 'Description', cell: (row) => formatValue(row.description) },
        ]}
      />
      {registering && (
        <InstancePickerModal
          title="Manage instances"
          vpcId={loadBalancer.vpcId}
          excludeIds={loadBalancer.instanceIds}
          confirmLabel="Register"
          loading={register.isPending}
          onDismiss={() => setRegistering(false)}
          onConfirm={(ids) =>
            register.mutate(ids, {
              onSuccess: () => {
                notify({
                  type: 'success',
                  content: `Successfully registered ${ids.length} instances.`,
                });
                setRegistering(false);
              },
              onError: (error) => reportError(error, 'Failed to register instances'),
            })
          }
        />
      )}
    </>
  );
}

function ClassicAttributesTab({ loadBalancer }: ClassicTabProps) {
  const attributes = useClassicAttributes(loadBalancer.name);
  const [editing, setEditing] = useState(false);
  const data = attributes.data;
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button disabled={!data} onClick={() => setEditing(true)}>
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
      {data && (
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={[
            {
              label: 'Cross-zone load balancing',
              value: formatSwitch(data.crossZoneLoadBalancing),
            },
            { label: 'Connection draining', value: formatSwitch(data.connectionDraining.enabled) },
            {
              label: 'Connection draining timeout',
              value: `${data.connectionDraining.timeout} seconds`,
            },
            { label: 'Idle timeout', value: `${data.idleTimeout} seconds` },
          ]}
        />
      )}
      {editing && (
        <EditClassicAttributesModal
          loadBalancer={loadBalancer}
          onDismiss={() => setEditing(false)}
        />
      )}
    </Container>
  );
}

function ClassicTagsTab({ loadBalancer }: ClassicTabProps) {
  const tags = useClassicTags(loadBalancer.name);
  return (
    <ElbTagsTab
      tags={tags}
      readOnlyNote="The emulator can't remove tags from a Classic Load Balancer, so its tags are set when you create it."
    />
  );
}

/** The tabs of a Classic Load Balancer; the split panel adds Details. */
export function ClassicLoadBalancerTabs({
  loadBalancer,
  inSplitPanel = false,
}: ClassicTabProps & { inSplitPanel?: boolean }) {
  const tabs: TabsProps.Tab[] = [
    ...(inSplitPanel
      ? [
          {
            id: 'details',
            label: 'Details',
            content: <LoadBalancerDetails loadBalancer={loadBalancer} />,
          },
        ]
      : []),
    {
      id: 'listeners',
      label: 'Listeners',
      content: <ClassicListenersTab loadBalancer={loadBalancer} />,
    },
    {
      id: 'network-mapping',
      label: 'Network mapping',
      content: <NetworkMappingTab loadBalancer={loadBalancer} />,
    },
    { id: 'security', label: 'Security', content: <SecurityTab loadBalancer={loadBalancer} /> },
    {
      id: 'health-checks',
      label: 'Health checks',
      content: <ClassicHealthCheckTab loadBalancer={loadBalancer} />,
    },
    {
      id: 'instances',
      label: 'Target instances',
      content: <ClassicInstancesTab loadBalancer={loadBalancer} />,
    },
    {
      id: 'attributes',
      label: 'Attributes',
      content: <ClassicAttributesTab loadBalancer={loadBalancer} />,
    },
    { id: 'tags', label: 'Tags', content: <ClassicTagsTab loadBalancer={loadBalancer} /> },
  ];
  return <Tabs tabs={tabs} ariaLabel="Load balancer details" />;
}
