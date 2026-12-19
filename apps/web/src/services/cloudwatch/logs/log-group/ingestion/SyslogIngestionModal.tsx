import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EMPTY_VALUE } from '../../../../../config';
import { useNotifications } from '../../../../../shell/notifications';
import { formatDateTime } from '../../../../../utils/format';
import type { VpcEndpointSummary } from './ingestion-api';
import {
  useChangeSyslogConfiguration,
  useSyslogConfigurations,
  useVpcEndpoints,
} from './ingestion-queries';

interface SyslogIngestionModalProps {
  logGroupName: string;
  onDismiss: () => void;
}

function endpointOption(endpoint: VpcEndpointSummary): SelectProps.Option {
  return {
    value: endpoint.id,
    label: endpoint.name ?? endpoint.id,
    description: `${endpoint.id} - ${endpoint.serviceName}`,
    tags: [endpoint.vpcId, endpoint.state],
  };
}

/**
 * Built without a capture. Syslog reaches a log group through VPC endpoints; the dialog lists
 * the group's endpoints and adds or removes one at a time, as the API does.
 */
export function SyslogIngestionModal({ logGroupName, onDismiss }: SyslogIngestionModalProps) {
  const { notify } = useNotifications();
  const configurations = useSyslogConfigurations(logGroupName);
  const endpoints = useVpcEndpoints();
  const change = useChangeSyslogConfiguration(logGroupName);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [endpointToAdd, setEndpointToAdd] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | undefined>();
  const [removeError, setRemoveError] = useState<string | undefined>();

  const items = configurations.data ?? [];
  const selected = items.find((item) => item.vpcEndpointId === selectedId);
  const endpointsById = new Map((endpoints.data ?? []).map((endpoint) => [endpoint.id, endpoint]));
  const configuredIds = new Set(items.map((item) => item.vpcEndpointId));
  const options = (endpoints.data ?? [])
    .filter((endpoint) => !configuredIds.has(endpoint.id))
    .map(endpointOption);
  const selectedOption = options.find((option) => option.value === endpointToAdd) ?? null;

  function add(): void {
    if (!endpointToAdd) {
      setAddError('Choose a VPC endpoint.');
      return;
    }
    setAddError(undefined);
    change.mutate(
      { vpcEndpointId: endpointToAdd, remove: false },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Syslog ingestion through ${endpointToAdd} was added to ${logGroupName}.`,
          });
          setEndpointToAdd(null);
        },
        onError: (error) => setAddError(error.message),
      },
    );
  }

  function remove(): void {
    if (!selected) return;
    const { vpcEndpointId } = selected;
    setRemoveError(undefined);
    change.mutate(
      { vpcEndpointId, remove: true },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Syslog ingestion through ${vpcEndpointId} was removed from ${logGroupName}.`,
          });
          setSelectedId(null);
        },
        onError: (error) => setRemoveError(error.message),
      },
    );
  }

  return (
    <Modal
      visible
      size="large"
      header="Syslog ingestion"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button onClick={onDismiss}>Close</Button>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box variant="p">
          Syslog messages sent to these VPC endpoints for CloudWatch Logs are stored in this log
          group.
        </Box>
        <Table
          variant="embedded"
          loading={configurations.isPending}
          loadingText="Loading VPC endpoints"
          items={items}
          trackBy="vpcEndpointId"
          selectionType="single"
          selectedItems={selected ? [selected] : []}
          onSelectionChange={({ detail }) =>
            setSelectedId(detail.selectedItems[0]?.vpcEndpointId ?? null)
          }
          ariaLabels={{
            itemSelectionLabel: (_selection, item) => item.vpcEndpointId,
            selectionGroupLabel: 'VPC endpoints',
          }}
          header={
            <Header
              variant="h3"
              counter={`(${items.length})`}
              actions={
                <Button disabled={!selected} loading={change.isPending} onClick={remove}>
                  Remove
                </Button>
              }
            >
              VPC endpoints
            </Header>
          }
          empty={
            <Box textAlign="center" color="inherit">
              <b>No VPC endpoints</b>
              <Box variant="p" color="inherit">
                Syslog ingestion is off for this log group.
              </Box>
            </Box>
          }
          columnDefinitions={[
            {
              id: 'id',
              header: 'VPC endpoint ID',
              cell: (item) => item.vpcEndpointId,
            },
            {
              id: 'name',
              header: 'Name',
              cell: (item) => endpointsById.get(item.vpcEndpointId)?.name ?? EMPTY_VALUE,
            },
            {
              id: 'vpc',
              header: 'VPC',
              cell: (item) => endpointsById.get(item.vpcEndpointId)?.vpcId ?? EMPTY_VALUE,
            },
            {
              id: 'added',
              header: 'Added',
              cell: (item) => (item.createdAt ? formatDateTime(item.createdAt) : EMPTY_VALUE),
            },
          ]}
        />
        {removeError !== undefined && (
          <Box color="text-status-error" variant="p">
            {removeError}
          </Box>
        )}
        <FormField
          label="Add a VPC endpoint"
          description="An interface VPC endpoint for CloudWatch Logs in this Region."
          errorText={addError ?? endpoints.error?.message}
          secondaryControl={
            <Button loading={change.isPending} onClick={add}>
              Add VPC endpoint
            </Button>
          }
        >
          <Select
            selectedOption={selectedOption}
            options={options}
            placeholder="Choose a VPC endpoint"
            statusType={endpoints.isPending ? 'loading' : 'finished'}
            loadingText="Loading VPC endpoints"
            empty="No other VPC endpoints. Create an interface endpoint for CloudWatch Logs in a VPC first."
            filteringType="auto"
            onChange={({ detail }) => setEndpointToAdd(detail.selectedOption.value ?? null)}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
