import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { resourceTypeLabel, sourceTypesLabel } from './telemetry-labels';
import { telemetryPaths } from './telemetry-paths';
import { useDeleteTelemetryRule, useTelemetryRules } from './telemetry-queries';
import type { TelemetryRuleSummary } from './telemetry-types';

// The dialog keeps the name itself: the refreshed list drops the rule before the delete reports
type OpenModal = { kind: 'delete'; name: string } | null;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TelemetryRuleSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (rule) => rule.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'resourceType',
    header: 'Resource type',
    cell: (rule) => resourceTypeLabel(rule.resourceType),
    sortingComparator: (first, second) =>
      resourceTypeLabel(first.resourceType).localeCompare(resourceTypeLabel(second.resourceType)),
  },
  {
    id: 'telemetryType',
    header: 'Telemetry type',
    cell: (rule) => rule.telemetryType ?? EMPTY_VALUE,
    sortingField: 'telemetryType',
  },
  { id: 'sources', header: 'Log sources', cell: (rule) => sourceTypesLabel(rule.sourceTypes) },
  {
    id: 'created',
    header: 'Created',
    cell: (rule) => formatDateTime(rule.created),
    sortingField: 'created',
  },
  {
    id: 'lastUpdated',
    header: 'Last updated',
    cell: (rule) => formatDateTime(rule.lastUpdated),
    sortingField: 'lastUpdated',
  },
];

/** Enablement rules: telemetry rules that turn telemetry on for every matching resource. */
export function EnablementRulesTab() {
  const navigate = useNavigate();
  const rules = useTelemetryRules();
  const deleteRule = useDeleteTelemetryRule();
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  return (
    <>
      <ResourceTable<TelemetryRuleSummary>
        variant="container"
        title="Enablement rules"
        description="Rules turn on telemetry for every resource of a type, now and when new ones are created."
        query={rules}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={(rule) => rule.name}
        getName={(rule) => rule.name}
        getSearchTexts={(rule) => [
          rule.name,
          resourceTypeLabel(rule.resourceType),
          rule.telemetryType ?? '',
        ]}
        emptyTitle="No enablement rules"
        emptyDescription="Create a rule to turn on telemetry for a type of resource."
        emptyAction={
          <Button onClick={() => navigate(telemetryPaths.createRule)}>Create rule</Button>
        }
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', name: selected.name })}
            >
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(telemetryPaths.editRule(selected.name))}
            >
              Edit
            </Button>
            <Button variant="primary" onClick={() => navigate(telemetryPaths.createRule)}>
              Create rule
            </Button>
          </SpaceBetween>
        )}
      />
      {openModal && (
        <DeleteResourceModal
          resourceType="enablement rule"
          name={openModal.name}
          deletion={deleteRule}
          variables={openModal.name}
          onDismiss={() => setOpenModal(null)}
        >
          Resources keep the telemetry the rule turned on; new resources no longer get it.
        </DeleteResourceModal>
      )}
    </>
  );
}
