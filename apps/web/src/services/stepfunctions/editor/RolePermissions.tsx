import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { stepFunctionsApi } from '../stepfunctions-api';
import type { RolePermission, RoleUsage } from '../stepfunctions-types';
import { useSettledValue } from './use-definition-check';

const TITLE = 'Role permissions';

function Lines({ texts }: { texts: readonly string[] }) {
  return (
    <>
      {texts.map((text) => (
        <div key={text}>{text}</div>
      ))}
    </>
  );
}

const COLUMNS: TableProps.ColumnDefinition<RolePermission>[] = [
  { id: 'service', header: 'Service', cell: ({ service }) => service, isRowHeader: true },
  { id: 'actions', header: 'Action(s)', cell: ({ actions }) => <Lines texts={actions} /> },
  { id: 'resources', header: 'Resources', cell: ({ resources }) => <Lines texts={resources} /> },
  {
    id: 'status',
    header: 'Status',
    cell: ({ isGenerated }) =>
      isGenerated ? (
        <StatusIndicator type="success">Policies will be generated</StatusIndicator>
      ) : (
        <StatusIndicator type="warning">Add this permission in IAM yourself</StatusIndicator>
      ),
  },
];

/** What the new role will be allowed to do, read from the definition as it is now. */
export function RolePermissions({ usage }: { usage: RoleUsage }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const definition = useSettledValue(usage.definition);
  const body = { ...usage, definition };
  const permissions = useQuery<RolePermission[], ApiError>({
    queryKey: ['stepfunctions', 'role-permissions', body],
    queryFn: () => stepFunctionsApi.previewRolePermissions(body),
    enabled: isExpanded,
    gcTime: 0,
    placeholderData: keepPreviousData,
  });
  return (
    <ExpandableSection
      headerText="Review auto-generated permissions"
      expanded={isExpanded}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      {permissions.error ? (
        <ResourceErrorAlert
          error={permissions.error}
          resourceLabel="permissions"
          onRetry={() => void permissions.refetch()}
        />
      ) : (
        <Table
          items={permissions.data ?? []}
          columnDefinitions={COLUMNS}
          trackBy={({ service, actions }) => `${service} ${actions.join()}`}
          loading={permissions.isPending}
          loadingText="Loading permissions"
          wrapLines
          ariaLabels={{ tableLabel: TITLE }}
          header={<Header variant="h3">{TITLE}</Header>}
          empty={
            <EmptyState
              title="No permissions"
              description="The definition calls no other service."
            />
          }
        />
      )}
    </ExpandableSection>
  );
}
