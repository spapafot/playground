import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatIamDate } from '../iam-format';
import { iamPaths } from '../iam-paths';
import type { ArchiveRule } from './access-analyzer-api';
import { formatCriterion } from './access-analyzer-format';
import {
  useApplyArchiveRule,
  useArchiveRules,
  useDeleteArchiveRule,
} from './access-analyzer-queries';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ArchiveRule>[] = [
  {
    id: 'ruleName',
    header: 'Rule name',
    cell: (rule) => rule.ruleName,
    sortingField: 'ruleName',
    isRowHeader: true,
  },
  {
    id: 'criteria',
    header: 'Criteria',
    cell: (rule) => (
      <SpaceBetween size="xxs">
        {rule.criteria.map((criterion) => (
          <Box key={`${criterion.key}-${criterion.operator}`}>{formatCriterion(criterion)}</Box>
        ))}
      </SpaceBetween>
    ),
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: (rule) => formatIamDate(rule.updatedAt),
    sortingField: 'updatedAt',
  },
];

/** The Archive rules tab of an analyzer with external access analysis. */
export function ArchiveRulesTable({ analyzerName }: { analyzerName: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const query = useArchiveRules(analyzerName);
  const deletion = useDeleteArchiveRule(analyzerName);
  const application = useApplyArchiveRule(analyzerName);
  // The rule stays in state, so the success message survives the list refresh
  const [deleting, setDeleting] = useState<ArchiveRule | null>(null);
  const openCreate = () => navigate(iamPaths.createArchiveRule(analyzerName));

  function applyRule(rule: ArchiveRule): void {
    application.mutate(rule.ruleName, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `Archive rule ${rule.ruleName} applied. Active findings that match it are archived.`,
        }),
      onError: (error) => reportError(error, 'Failed to apply the archive rule'),
    });
  }

  return (
    <>
      <ResourceTable
        title="Archive rules"
        variant="container"
        description="Archive rules archive the active findings that match their criteria when they are applied."
        info={<InfoLink topic="Archive rules" />}
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ ruleName }) => ruleName}
        getName={({ ruleName }) => ruleName}
        getSearchTexts={(rule) => [rule.ruleName, ...rule.criteria.map(formatCriterion)]}
        emptyTitle="No archive rules"
        emptyDescription="Create a rule to archive the findings you expect, such as access by an account you trust."
        emptyAction={<Button onClick={openCreate}>Create archive rule</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              loading={application.isPending}
              onClick={() => selected && applyRule(selected)}
            >
              Apply rule
            </Button>
            <Button
              disabled={!selected}
              onClick={() =>
                selected && navigate(iamPaths.editArchiveRule(analyzerName, selected.ruleName))
              }
            >
              Edit
            </Button>
            <Button disabled={!selected} onClick={() => selected && setDeleting(selected)}>
              Delete
            </Button>
            <Button onClick={openCreate}>Create archive rule</Button>
          </SpaceBetween>
        )}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="archive rule"
          name={deleting.ruleName}
          deletion={deletion}
          variables={deleting.ruleName}
          onDismiss={() => setDeleting(null)}
        >
          Findings it archived stay archived.
        </DeleteResourceModal>
      )}
    </>
  );
}
