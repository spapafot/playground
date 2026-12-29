import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useRef, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { dialogFailure } from '../../../components/dialog-failure';
import { EmptyState } from '../../../components/EmptyState';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatValue, MISSING_VALUE, plural } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  emptyCertificateDraft,
  isCertificateRefused,
  refusedCertificateErrors,
  toCertificateInput,
  validateCertificate,
  withCertificateErrors,
  type CertificateDraft,
  type CertificateErrors,
} from './certificate-draft';
import { CertificateFields } from './CertificateFields';
import {
  ClassicHealthCheckFields,
  DEFAULT_CLASSIC_HEALTH_CHECK,
  toClassicHealthCheckChanges,
  toClassicHealthCheckDraft,
  validateClassicHealthCheck,
} from './ClassicHealthCheckFields';
import { ElbTagsTab } from './ElbTags';
import { InstancePickerModal } from './InstancePicker';
import {
  emptyClassicListener,
  toClassicListenerInput,
  validateClassicListener,
} from './classic-listener-draft';
import { ClassicListenerFields } from './ClassicListenerFields';
import { hasMessages } from './listener-draft';
import { DEFAULT_LISTENER_PORT, isSecureProtocol } from './listener-protocols';
import { formatSwitch } from './load-balancer-format';
import type {
  CertificateInput,
  ClassicListener,
  ClassicListenerInput,
  ClassicLoadBalancerDetail,
} from './load-balancer-types';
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
import { isPortTaken, takenPortError } from './taken-port';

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

/** The port or the certificate: the message goes to that field. */
function isFieldRefused(error: ApiError | null): boolean {
  return isPortTaken(error) || isCertificateRefused(error);
}

function AddClassicListenerModal({
  loadBalancer,
  onDismiss,
}: ClassicTabProps & { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const fields = useRef<HTMLDivElement>(null);
  const usedPorts = new Set(loadBalancer.listeners.map((listener) => listener.port));
  const [draft, setDraft] = useState(() =>
    emptyClassicListener(usedPorts.has(DEFAULT_LISTENER_PORT) ? '' : String(DEFAULT_LISTENER_PORT)),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const add = useLoadBalancingMutation((listener: ClassicListenerInput) =>
    loadBalancersApi.addClassicListener(loadBalancer.name, listener),
  );
  const errors = validateClassicListener(draft, usedPorts);

  function submit(): void {
    setHasSubmitted(true);
    if (hasMessages(errors)) return;
    add.mutate(toClassicListenerInput(draft), {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully added the listener.' });
        onDismiss();
      },
      onError: (error) => {
        if (isFieldRefused(error) && fields.current) focusInvalidField(fields.current);
      },
    });
  }

  return (
    <FormModal
      header="Add listener"
      saveLabel="Add"
      saving={add.isPending}
      fieldsRef={fields}
      error={
        isFieldRefused(add.error)
          ? undefined
          : dialogFailure(add.error, 'Failed to add the listener')
      }
      onSave={submit}
      onDismiss={onDismiss}
    >
      <ClassicListenerFields
        idPrefix="classic-add"
        draft={draft}
        errors={
          hasSubmitted
            ? withCertificateErrors(
                { ...errors, port: takenPortError(add, draft.port) ?? errors.port },
                refusedCertificateErrors(add.error, add.variables, draft.certificate),
              )
            : {}
        }
        onChange={setDraft}
      />
    </FormModal>
  );
}

/** The current certificate is a mistake here, not a change. */
function anotherCertificateErrors(
  draft: CertificateDraft,
  currentArn: string | null,
): CertificateErrors {
  if (draft.source === 'acm' && draft.certificateArn && draft.certificateArn === currentArn) {
    return { certificateArn: 'The listener has this certificate already. Choose another one.' };
  }
  return validateCertificate(draft);
}

function ChangeClassicCertificateModal({
  loadBalancer,
  listener,
  onDismiss,
}: ClassicTabProps & { listener: ClassicListener; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const fields = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(() => emptyCertificateDraft());
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const change = useLoadBalancingMutation((certificate: CertificateInput) =>
    loadBalancersApi.changeClassicCertificate(loadBalancer.name, listener.port, certificate),
  );
  const errors = anotherCertificateErrors(draft, listener.certificateArn);

  function submit(): void {
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    change.mutate(toCertificateInput(draft), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully changed the certificate of listener ${classicListenerLabel(listener)}.`,
        });
        onDismiss();
      },
      onError: (error) => {
        if (isCertificateRefused(error) && fields.current) focusInvalidField(fields.current);
      },
    });
  }

  return (
    <FormModal
      header="Change certificate"
      saving={change.isPending}
      fieldsRef={fields}
      error={
        isCertificateRefused(change.error)
          ? undefined
          : dialogFailure(change.error, 'Failed to change the certificate')
      }
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          items={[
            { label: 'Listener', value: classicListenerLabel(listener) },
            { label: 'Current certificate', value: formatValue(listener.certificateArn) },
          ]}
        />
        <CertificateFields
          idPrefix="classic-certificate"
          description="The certificate that the load balancer shows to clients."
          draft={draft}
          errors={
            hasSubmitted
              ? { ...errors, ...refusedCertificateErrors(change.error, change.variables, draft) }
              : {}
          }
          onChange={setDraft}
        />
      </SpaceBetween>
    </FormModal>
  );
}

function DeleteClassicListenerModal({
  loadBalancer,
  listener,
  onDismiss,
  onDeleted,
}: ClassicTabProps & { listener: ClassicListener; onDismiss: () => void; onDeleted: () => void }) {
  const { notify } = useNotifications();
  const remove = useLoadBalancingMutation(() =>
    loadBalancersApi.deleteClassicListener(loadBalancer.name, listener.port),
  );
  return (
    <FormModal
      header="Delete listener"
      saveLabel="Delete"
      saving={remove.isPending}
      error={dialogFailure(remove.error, 'Failed to delete the listener')}
      onDismiss={onDismiss}
      onSave={() =>
        remove.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully deleted listener ${classicListenerLabel(listener)}.`,
            });
            onDismiss();
            onDeleted();
          },
        })
      }
    >
      Delete the listener {classicListenerLabel(listener)}? You can&apos;t undo this action.
    </FormModal>
  );
}

function ClassicListenersTab({ loadBalancer }: ClassicTabProps) {
  const [selectedPort, setSelectedPort] = useState<number | undefined>();
  const [isAdding, setIsAdding] = useState(false);
  // The dialogs keep their listener: a refreshed list can drop it, or show its new certificate
  const [changingListener, setChangingListener] = useState<ClassicListener | undefined>();
  const [deletingListener, setDeletingListener] = useState<ClassicListener | undefined>();
  const selected = loadBalancer.listeners.find((listener) => listener.port === selectedPort);

  return (
    <>
      <Table
        items={loadBalancer.listeners}
        trackBy="port"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedPort(detail.selectedItems[0]?.port)}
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
                <Button
                  disabled={!selected || !isSecureProtocol(selected.protocol)}
                  disabledReason="Select an HTTPS or SSL listener. The other ones have no certificate."
                  onClick={() => setChangingListener(selected)}
                >
                  Change certificate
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
          {
            id: 'certificate',
            header: 'SSL certificate',
            cell: (listener) =>
              listener.certificateArn ? (
                <CopyableValue label="Certificate ARN" value={listener.certificateArn} />
              ) : (
                'Not applicable'
              ),
          },
        ]}
      />
      {isAdding && (
        <AddClassicListenerModal loadBalancer={loadBalancer} onDismiss={() => setIsAdding(false)} />
      )}
      {changingListener && (
        <ChangeClassicCertificateModal
          loadBalancer={loadBalancer}
          listener={changingListener}
          onDismiss={() => setChangingListener(undefined)}
        />
      )}
      {deletingListener && (
        <DeleteClassicListenerModal
          loadBalancer={loadBalancer}
          listener={deletingListener}
          onDismiss={() => setDeletingListener(undefined)}
          onDeleted={() => setSelectedPort(undefined)}
        />
      )}
    </>
  );
}

function EditHealthCheckModal({
  loadBalancer,
  onDismiss,
}: ClassicTabProps & { onDismiss: () => void }) {
  const { notify } = useNotifications();
  // Kept as loaded: an edit sends only what the user changed since then
  const [loaded] = useState(loadBalancer.healthCheck);
  const [draft, setDraft] = useState(() =>
    loaded ? toClassicHealthCheckDraft(loaded) : DEFAULT_CLASSIC_HEALTH_CHECK,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateClassicHealthCheck(draft);
  const save = useLoadBalancingMutation(() =>
    loadBalancersApi.changeClassicHealthCheck(
      loadBalancer.name,
      toClassicHealthCheckChanges(draft, loaded),
    ),
  );

  return (
    <FormModal
      header="Edit health check settings"
      saving={save.isPending}
      error={dialogFailure(save.error, 'Failed to update the health check settings')}
      onDismiss={onDismiss}
      onSave={() => {
        setHasSubmitted(true);
        if (Object.keys(errors).length > 0) return;
        save.mutate(undefined, {
          onSuccess: () => {
            notify({ type: 'success', content: 'Successfully updated the health check settings.' });
            onDismiss();
          },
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

function RegisterInstancesModal({
  loadBalancer,
  onDismiss,
}: ClassicTabProps & { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const register = useLoadBalancingMutation((ids: string[]) =>
    loadBalancersApi.registerClassicInstances(loadBalancer.name, ids),
  );
  return (
    <InstancePickerModal
      title="Manage instances"
      vpcId={loadBalancer.vpcId}
      excludeIds={loadBalancer.instanceIds}
      confirmLabel="Register"
      loading={register.isPending}
      error={dialogFailure(register.error, 'Failed to register instances')}
      onDismiss={onDismiss}
      onConfirm={(ids) =>
        register.mutate(ids, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully registered ${plural(ids.length, 'instance')}.`,
            });
            onDismiss();
          },
        })
      }
    />
  );
}

function ClassicInstancesTab({ loadBalancer }: ClassicTabProps) {
  const health = useClassicInstanceHealth(loadBalancer.name);
  const instances = useInstanceOptions();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [registering, setRegistering] = useState(false);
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
                          content: `Successfully deregistered ${plural(selectedIds.length, 'instance')}.`,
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
        <RegisterInstancesModal
          loadBalancer={loadBalancer}
          onDismiss={() => setRegistering(false)}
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
