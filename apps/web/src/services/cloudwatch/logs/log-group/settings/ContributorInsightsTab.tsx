import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../../../components/ResourceTable';
import { useNotifications, useReportError } from '../../../../../shell/notifications';
import { ContributorReportModal } from './ContributorReportModal';
import { CreateRuleModal } from './CreateRuleModal';
import {
  useContributorInsightsRules,
  useDeleteContributorInsightsRule,
  useSetContributorInsightsRuleEnabled,
} from './log-settings-queries';
import type { ContributorInsightsRule } from './log-settings-types';
import { formatRuleFilter } from './rule-form';

type OpenModal = { kind: 'create' } | { kind: 'report' | 'edit' | 'delete'; name: string } | null;

export function ContributorInsightsTab({ logGroupName }: { logGroupName: string }) {
  const query = useContributorInsightsRules(logGroupName);
  const deletion = useDeleteContributorInsightsRule(logGroupName);
  const setEnabled = useSetContributorInsightsRuleEnabled(logGroupName);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // Read from the current list, so a refetch never edits a stale rule
  const editedRule =
    openModal?.kind === 'edit'
      ? query.data?.find((rule) => rule.name === openModal.name)
      : undefined;
  const createButton = (
    <Button onClick={() => setOpenModal({ kind: 'create' })}>Create rule</Button>
  );

  function toggle(rule: ContributorInsightsRule): void {
    const enabled = !rule.enabled;
    setEnabled.mutate(
      { name: rule.name, enabled },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Rule ${rule.name} was ${enabled ? 'enabled' : 'disabled'}.`,
          }),
        onError: (error) => reportError(error, `Failed to update rule ${rule.name}`),
      },
    );
  }

  return (
    <>
      <ResourceTable<ContributorInsightsRule>
        title="Contributor Insights rules"
        variant="container"
        query={query}
        isSelectable
        getKey={(rule) => rule.name}
        getName={(rule) => rule.name}
        getSearchTexts={(rule) => [rule.name, ...rule.keys]}
        emptyTitle="No Contributor Insights rules"
        emptyDescription="Rules find the top contributors of this log group, such as the busiest users."
        emptyAction={createButton}
        columnDefinitions={[
          { id: 'name', header: 'Rule name', cell: (rule) => rule.name, sortingField: 'name' },
          {
            id: 'state',
            header: 'State',
            cell: (rule) => (
              <StatusIndicator type={rule.enabled ? 'success' : 'stopped'}>
                {rule.enabled ? 'Enabled' : 'Disabled'}
              </StatusIndicator>
            ),
          },
          { id: 'keys', header: 'Keys', cell: (rule) => rule.keys.join(', ') },
          {
            id: 'aggregate',
            header: 'Aggregate on',
            cell: (rule) => (rule.aggregateOn === 'Sum' ? `Sum of ${rule.valueField}` : 'Count'),
          },
          {
            id: 'filters',
            header: 'Filters',
            cell: (rule) => rule.filters.map(formatRuleFilter).join('; ') || '-',
          },
          { id: 'format', header: 'Log format', cell: (rule) => rule.logFormat },
        ]}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'report', name: selected.name })}
            >
              View contributors
            </Button>
            <Button
              disabled={!selected}
              loading={setEnabled.isPending}
              onClick={() => selected && toggle(selected)}
            >
              {selected && !selected.enabled ? 'Enable' : 'Disable'}
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'edit', name: selected.name })}
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', name: selected.name })}
            >
              Delete
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {openModal?.kind === 'create' && (
        <CreateRuleModal logGroupName={logGroupName} onDismiss={() => setOpenModal(null)} />
      )}
      {editedRule && (
        <CreateRuleModal
          key={editedRule.name}
          logGroupName={logGroupName}
          rule={editedRule}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'report' && (
        <ContributorReportModal ruleName={openModal.name} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="Contributor Insights rule"
          name={openModal.name}
          deletion={deletion}
          variables={{ name: openModal.name }}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
