import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { SettingsContainer } from '../components/SettingsContainer';
import { lambdaPaths } from '../lambda-paths';
import {
  PROVISIONING_STATUS,
  useConcurrency,
  useDeleteProvisionedConcurrency,
  type FunctionConcurrency,
  type ProvisionedConcurrency,
} from './concurrency-api';

const READY_STATUS = 'READY';
const VERSION_PATTERN = /^\d+$/;

function ProvisionedStatus({ config }: { config: ProvisionedConcurrency }) {
  if (config.status === READY_STATUS) return <StatusIndicator>Ready</StatusIndicator>;
  if (config.status === PROVISIONING_STATUS) {
    return (
      <StatusIndicator type="in-progress">
        {`In progress (${config.allocated}/${config.requested})`}
      </StatusIndicator>
    );
  }
  return <StatusIndicator type="error">{config.statusReason ?? 'Failed'}</StatusIndicator>;
}

function qualifierPath(functionName: string, qualifier: string): string {
  return VERSION_PATTERN.test(qualifier)
    ? lambdaPaths.version(functionName, qualifier)
    : lambdaPaths.alias(functionName, qualifier);
}

function columnsFor(functionName: string): TableProps.ColumnDefinition<ProvisionedConcurrency>[] {
  return [
    {
      id: 'qualifier',
      header: 'Qualifier',
      cell: (item) => (
        <RouterLink href={qualifierPath(functionName, item.qualifier)}>{item.qualifier}</RouterLink>
      ),
      isRowHeader: true,
    },
    {
      id: 'type',
      header: 'Type',
      cell: (item) => (VERSION_PATTERN.test(item.qualifier) ? 'Version' : 'Alias'),
    },
    {
      id: 'requested',
      header: 'Provisioned concurrency',
      cell: (item) => item.requested,
    },
    { id: 'status', header: 'Status', cell: (item) => <ProvisionedStatus config={item} /> },
  ];
}

function ProvisionedConcurrencyTable({
  functionName,
  configs,
}: {
  functionName: string;
  configs: ProvisionedConcurrency[];
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteConfig = useDeleteProvisionedConcurrency(functionName);
  const [removing, setRemoving] = useState<string | null>(null);
  const goToAdd = () => navigate(lambdaPaths.editProvisionedConcurrency(functionName));
  const { items, actions, collectionProps } = useCollection(configs, {
    filtering: {
      empty: (
        <EmptyState
          title="No configurations"
          description="No provisioned concurrency configurations."
          action={<Button onClick={goToAdd}>Add configuration</Button>}
        />
      ),
    },
    selection: { trackBy: 'qualifier' },
  });
  // The collection keeps a selected row as it was, also after another page changed or removed it
  const selected = configs.find(
    ({ qualifier }) => qualifier === collectionProps.selectedItems?.[0]?.qualifier,
  );

  function confirmRemove(qualifier: string): void {
    deleteConfig.mutate(qualifier, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The provisioned concurrency of ${qualifier} was removed.`,
        });
        actions.setSelectedItems([]);
      },
      onError: (error) => reportError(error, 'Failed to remove the provisioned concurrency'),
      onSettled: () => setRemoving(null),
    });
  }

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnsFor(functionName)}
        selectionType="single"
        trackBy="qualifier"
        ariaLabels={{
          tableLabel: 'Provisioned concurrency configurations',
          selectionGroupLabel: 'Configuration selection',
          itemSelectionLabel: (_selection, item) => `Select ${item.qualifier}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${configs.length})`}
            info={<InfoLink topic="Provisioned concurrency configurations" />}
            description="To enable your function to scale without fluctuations in latency, use provisioned concurrency. You can set it on a published version or an alias, not on $LATEST."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  ariaLabel="Edit provisioned concurrency"
                  onClick={() =>
                    selected &&
                    navigate(
                      lambdaPaths.editProvisionedConcurrency(functionName, selected.qualifier),
                    )
                  }
                >
                  Edit
                </Button>
                <Button
                  disabled={!selected}
                  onClick={() => setRemoving(selected?.qualifier ?? null)}
                >
                  Remove
                </Button>
                <Button onClick={goToAdd}>Add configuration</Button>
              </SpaceBetween>
            }
          >
            Provisioned concurrency configurations
          </Header>
        }
      />
      {removing !== null && (
        <ConfirmModal
          title="Remove provisioned concurrency"
          confirmLabel="Remove"
          loading={deleteConfig.isPending}
          onConfirm={() => confirmRemove(removing)}
          onDismiss={() => setRemoving(null)}
        >
          {removing} no longer keeps initialized execution environments ready.
        </ConfirmModal>
      )}
    </>
  );
}

function concurrencyItems(concurrency: FunctionConcurrency) {
  return [
    {
      label: 'Function concurrency',
      value:
        concurrency.reserved === null
          ? 'Use unreserved account concurrency'
          : 'Reserve concurrency',
    },
    {
      label: 'Reserved concurrency',
      value:
        concurrency.reserved === 0 ? (
          <StatusIndicator type="warning">0 (throttled)</StatusIndicator>
        ) : (
          (concurrency.reserved ?? '-')
        ),
    },
    { label: 'Unreserved account concurrency', value: concurrency.unreservedAccount },
  ];
}

/** Configuration > Concurrency and recursion detection. */
export function ConcurrencySection({ functionName }: { functionName: string }) {
  const { data, error, isPending, refetch } = useConcurrency(functionName);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="concurrency settings"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading concurrency settings" />;
  return (
    <SpaceBetween size="l">
      <SettingsContainer
        title="Concurrency"
        items={concurrencyItems(data)}
        editHref={lambdaPaths.editConcurrency(functionName)}
        editAriaLabel="Edit concurrency"
      />
      <ProvisionedConcurrencyTable functionName={functionName} configs={data.provisioned} />
      <SettingsContainer
        title="Recursive loop detection"
        items={[
          {
            label: 'Recursive loops',
            value:
              data.recursiveLoop === 'Allow'
                ? 'Allow recursive loops'
                : 'Terminate recursive loops',
          },
        ]}
        columns={1}
        editHref={lambdaPaths.editRecursiveLoop(functionName)}
        editAriaLabel="Edit recursive loop detection"
      />
    </SpaceBetween>
  );
}
