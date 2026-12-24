import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { ServiceIcon } from '../../../components/ServiceIcon';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';
import { DeleteTriggersModal } from './DeleteTriggersModal';
import { describeTrigger, isRemovable, type TriggerDescription } from './describe-trigger';
import type { Trigger } from './trigger-types';
import { useTriggers } from './triggers-api';
import { matchCountText } from '../../../utils/match-count';
import './triggers.css';

const PAGE_SIZE = 10;
const TRIGGER_ICON_SIZE = 16;

interface TriggerRow {
  trigger: Trigger;
  description: TriggerDescription;
}

function TriggerCell({ description }: { description: TriggerDescription }) {
  const { serviceName, icon, name, href, arn, state, endpoint, details } = description;
  return (
    <div className="lambda-trigger-cell">
      <span className="lambda-trigger-source">
        {icon && <ServiceIcon icon={icon} size={TRIGGER_ICON_SIZE} />}
        <span>
          <b>{serviceName}: </b>
          {href ? <RouterLink href={href}>{name}</RouterLink> : name}
        </span>
      </span>
      <Box variant="small" color="text-body-secondary">
        {arn}
      </Box>
      {endpoint && (
        <span>
          API endpoint:{' '}
          {endpoint.startsWith('http') ? (
            <Link external href={endpoint}>
              {endpoint}
            </Link>
          ) : (
            endpoint
          )}
        </span>
      )}
      {state && (
        <span>
          state: <b>{state}</b>
        </span>
      )}
      <ExpandableSection headerText="Details" headerAriaLabel={`Details for ${name}.`}>
        <ul className="lambda-trigger-details">
          {details.map(({ label, value }) => (
            <li key={label}>
              {label}: {value === 'None' ? <i>None</i> : <b>{value}</b>}
            </li>
          ))}
        </ul>
      </ExpandableSection>
    </div>
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TriggerRow>[] = [
  {
    id: 'trigger',
    header: 'Trigger',
    cell: ({ description }) => <TriggerCell description={description} />,
  },
];

/** Configuration > Triggers, of the function or of one published version. */
export function TriggersSection({
  functionDetail,
  version,
}: {
  functionDetail: FunctionDetail;
  version?: string;
}) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { triggers, error, isPending, isFetching, refetch } = useTriggers(functionName, version);
  const [deleting, setDeleting] = useState<Trigger[] | null>(null);
  const rows = triggers.map((trigger) => ({ trigger, description: describeTrigger(trigger) }));
  const goToAddTrigger = () => navigate(lambdaPaths.addTrigger(functionName, version));

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        filteringFunction: ({ description }, text) =>
          `${description.serviceName} ${description.name} ${description.arn}`
            .toLowerCase()
            .includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No triggers"
            description="No triggers are configured."
            action={<Button onClick={goToAddTrigger}>Add trigger</Button>}
          />
        ),
        noMatch: <EmptyState title="No matches" description="No triggers match the search." />,
      },
      pagination: { pageSize: PAGE_SIZE },
      selection: { trackBy: ({ description }) => description.id },
    });
  const selected = (collectionProps.selectedItems ?? []).map(({ trigger }) => trigger);
  const [onlySelected] = selected;
  const editable =
    selected.length === 1 && onlySelected?.kind === 'mapping' ? onlySelected.mapping : null;
  const hasFixedTrigger = selected.some((trigger) => !isRemovable(trigger));

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="triggers" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="multi"
        trackBy={({ description }) => description.id}
        loading={isPending}
        loadingText="Loading triggers"
        wrapLines
        ariaLabels={{
          tableLabel: 'Triggers',
          selectionGroupLabel: 'Trigger selection',
          allItemsSelectionLabel: () => 'Select all items',
          itemSelectionLabel: (_selection, { description }) => `Select ${description.name}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${triggers.length})`}
            info={<InfoLink topic="Triggers" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh triggers"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={editable === null}
                  disabledReason={
                    onlySelected?.kind === 'push'
                      ? 'Change this trigger in the service it belongs to.'
                      : undefined
                  }
                  onClick={() =>
                    editable &&
                    navigate(lambdaPaths.editTrigger(functionName, editable.uuid, version))
                  }
                >
                  Edit
                </Button>
                <Button
                  disabled={selected.length === 0 || hasFixedTrigger}
                  disabledReason={
                    hasFixedTrigger
                      ? 'The triggers of a user pool are set on its page in Cognito.'
                      : undefined
                  }
                  onClick={() => setDeleting(selected)}
                >
                  Delete
                </Button>
                <Button onClick={goToAddTrigger}>Add trigger</Button>
              </SpaceBetween>
            }
          >
            Triggers
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search for triggers"
            filteringAriaLabel="Search for triggers"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
      {deleting && (
        <DeleteTriggersModal
          functionName={functionName}
          qualifier={version}
          triggers={deleting}
          onDismiss={() => setDeleting(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
