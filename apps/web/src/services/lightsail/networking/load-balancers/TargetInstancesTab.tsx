import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { InstanceSelect } from '../../components/InstanceSelect';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { lightsailPaths } from '../../lightsail-paths';
import { useAttachInstances, useDetachInstance } from '../networking-queries';
import type { LoadBalancerSummary } from '../networking-types';

interface DetachModalProps {
  loadBalancerName: string;
  instanceName: string;
  onDismiss: () => void;
}

function DetachInstanceModal({ loadBalancerName, instanceName, onDismiss }: DetachModalProps) {
  const detach = useDetachInstance();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    detach.mutate(
      { loadBalancerName, instanceName },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Detached ${instanceName} from ${loadBalancerName}.`,
          });
          onDismiss();
        },
        onError: (error) => {
          reportError(error, `Failed to detach ${instanceName}`);
          onDismiss();
        },
      },
    );
  }

  return (
    <Modal
      visible
      header={`Detach ${instanceName}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={detach.isPending} onClick={confirm}>
                Detach
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      The load balancer stops sending traffic to {instanceName}. The instance keeps running.
    </Modal>
  );
}

/**
 * "Target instances" (built without a capture): attach instances and see each target's health.
 * The emulator runs no health checks, so every target stays "Initial".
 */
export function TargetInstancesTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const [instanceName, setInstanceName] = useState<string | null>(null);
  const [detaching, setDetaching] = useState<string | null>(null);
  const attach = useAttachInstances();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const attachedNames = new Set(
    loadBalancer.instanceHealthSummary.map((target) => target.instanceName),
  );

  function attachInstance(): void {
    if (!instanceName) return;
    attach.mutate(
      { loadBalancerName: loadBalancer.name, instanceNames: [instanceName] },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Attached ${instanceName} to ${loadBalancer.name}.` });
          setInstanceName(null);
        },
        onError: (error) => reportError(error, `Failed to attach ${instanceName}`),
      },
    );
  }

  return (
    <SpaceBetween size="l">
      <Table
        items={loadBalancer.instanceHealthSummary}
        trackBy="instanceName"
        variant="container"
        ariaLabels={{ tableLabel: 'Target instances' }}
        header={
          <Header
            variant="h2"
            counter={`(${loadBalancer.instanceHealthSummary.length})`}
            description={`The load balancer sends traffic to these instances on port ${loadBalancer.instancePort ?? EMPTY_VALUE}. The emulator runs no health checks, so new targets stay "Initial".`}
          >
            Target instances
          </Header>
        }
        columnDefinitions={[
          {
            id: 'instance',
            header: 'Instance',
            isRowHeader: true,
            cell: (target) => (
              <RouterLink href={lightsailPaths.instance(target.instanceName)}>
                {target.instanceName}
              </RouterLink>
            ),
          },
          {
            id: 'health',
            header: 'Health',
            cell: (target) => <ResourceStateIndicator state={target.health} />,
          },
          { id: 'reason', header: 'Reason', cell: (target) => target.reason ?? EMPTY_VALUE },
          {
            id: 'actions',
            header: 'Actions',
            cell: (target) => (
              <Button
                variant="inline-link"
                ariaLabel={`Detach ${target.instanceName}`}
                onClick={() => setDetaching(target.instanceName)}
              >
                Detach
              </Button>
            ),
          },
        ]}
        empty={
          <EmptyState
            title="No target instances"
            description="Attach an instance below to start sending it traffic."
          />
        }
      />
      <Box>
        <SpaceBetween direction="horizontal" size="xs" alignItems="end">
          <FormField label="Attach an instance">
            <InstanceSelect
              value={instanceName}
              onChange={setInstanceName}
              filter={(instance) => !attachedNames.has(instance.name)}
              ariaLabel="Instance to attach"
            />
          </FormField>
          <DoubleClickGuard>
            <Button disabled={!instanceName} loading={attach.isPending} onClick={attachInstance}>
              Attach
            </Button>
          </DoubleClickGuard>
        </SpaceBetween>
      </Box>
      {detaching && (
        <DetachInstanceModal
          loadBalancerName={loadBalancer.name}
          instanceName={detaching}
          onDismiss={() => setDetaching(null)}
        />
      )}
    </SpaceBetween>
  );
}
