import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { useReportError } from '../../../shell/notifications';
import { EditLifecyclePolicyModal } from './EditLifecyclePolicyModal';
import {
  formatImageStatus,
  formatLifecycleAction,
  formatLifecycleCount,
  hasSeveralTags,
  lifecycleRulesOf,
  toLifecyclePolicyText,
  type LifecycleRule,
} from './lifecycle-model';
import {
  useLifecyclePolicy,
  useSaveLifecyclePolicy,
  useStartLifecyclePreview,
} from './lifecycle-queries';
import { LifecyclePreviewTable } from './LifecyclePreviewTable';
import { LifecycleRuleModal } from './LifecycleRuleModal';

// The rule is held here, not read from the selection: the refreshed table drops a deleted row.
// A delete holds the policy too, so that it is refused when that is no longer the stored one
type OpenModal =
  | { kind: 'rule'; rule: LifecycleRule | null }
  | { kind: 'delete'; rule: LifecycleRule; policy: string | null }
  | { kind: 'json' }
  | null;

const COLUMNS: TableProps.ColumnDefinition<LifecycleRule>[] = [
  {
    id: 'priority',
    header: 'Priority',
    cell: (rule) => rule.rulePriority,
    sortingField: 'rulePriority',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Rule description',
    cell: (rule) => rule.description || EMPTY_VALUE,
  },
  { id: 'tagStatus', header: 'Image status', cell: formatImageStatus },
  { id: 'count', header: 'Match criteria', cell: formatLifecycleCount },
  {
    id: 'action',
    header: 'Rule action',
    cell: (rule) => formatLifecycleAction(rule.action.type),
  },
];

function DeleteLifecycleRuleModal({
  repositoryName,
  policy,
  rule,
  onDismiss,
}: {
  repositoryName: string;
  policy: string | null;
  rule: LifecycleRule;
  onDismiss: () => void;
}) {
  const savePolicy = useSaveLifecyclePolicy(repositoryName);
  const remainingRules = lifecycleRulesOf(policy).filter(
    (other) => other.rulePriority !== rule.rulePriority,
  );
  return (
    <DeleteResourceModal
      resourceType="lifecycle rule"
      name={String(rule.rulePriority)}
      deletion={savePolicy}
      // A policy needs a rule, so the last rule goes with the policy
      variables={{
        policy: remainingRules.length > 0 ? toLifecyclePolicyText(remainingRules) : null,
        loaded: policy,
      }}
      onDismiss={onDismiss}
    />
  );
}

/** The repository's Lifecycle policy tab, built without a capture. */
export function LifecyclePolicyTab({ repositoryName }: { repositoryName: string }) {
  const policyQuery = useLifecyclePolicy(repositoryName);
  const startPreview = useStartLifecyclePreview(repositoryName);
  const reportError = useReportError();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // A preview belongs to the policy it was run with, so it goes away when the policy changes
  const [previewedPolicy, setPreviewedPolicy] = useState<string | null>(null);
  const policy = policyQuery.data ?? null;
  const rules = lifecycleRulesOf(policy);
  const closeModal = () => setOpenModal(null);

  function runPreview(): void {
    startPreview.mutate(undefined, {
      onSuccess: () => setPreviewedPolicy(policy),
      onError: (error) => reportError(error, 'Failed to preview lifecycle policy'),
    });
  }

  return (
    <SpaceBetween size="l">
      <Alert type="info">
        The emulator stores lifecycle policies but does not run them, so no image expires or is
        archived. Use Preview to see which images a policy selects.
      </Alert>
      <ResourceTable<LifecycleRule>
        title="Lifecycle policy rules"
        variant="container"
        query={{ ...policyQuery, data: policyQuery.data === undefined ? undefined : rules }}
        columnDefinitions={COLUMNS}
        getKey={(rule) => String(rule.rulePriority)}
        getName={(rule) => `rule ${rule.rulePriority}`}
        getSearchTexts={(rule) => [
          String(rule.rulePriority),
          rule.description ?? '',
          formatImageStatus(rule),
        ]}
        emptyTitle="No lifecycle policy"
        emptyDescription="This repository has no lifecycle policy."
        emptyAction={
          <Button onClick={() => setOpenModal({ kind: 'rule', rule: null })}>Create rule</Button>
        }
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', rule: selected, policy })}
            >
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'rule', rule: selected })}
            >
              Edit
            </Button>
            <Button
              disabled={policyQuery.data === undefined}
              onClick={() => setOpenModal({ kind: 'json' })}
            >
              Edit JSON
            </Button>
            <Button
              disabled={rules.length === 0}
              loading={startPreview.isPending}
              onClick={runPreview}
            >
              Preview
            </Button>
            <Button
              variant="primary"
              disabled={policyQuery.data === undefined}
              onClick={() => setOpenModal({ kind: 'rule', rule: null })}
            >
              Create rule
            </Button>
          </SpaceBetween>
        )}
      />
      {previewedPolicy !== null && previewedPolicy === policy && (
        <LifecyclePreviewTable
          repositoryName={repositoryName}
          hasRuleWithSeveralTags={rules.some(hasSeveralTags)}
        />
      )}
      {openModal?.kind === 'rule' && (
        <LifecycleRuleModal
          repositoryName={repositoryName}
          policy={policy}
          rule={openModal.rule}
          onDismiss={closeModal}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteLifecycleRuleModal
          repositoryName={repositoryName}
          policy={openModal.policy}
          rule={openModal.rule}
          onDismiss={closeModal}
        />
      )}
      {openModal?.kind === 'json' && (
        <EditLifecyclePolicyModal
          repositoryName={repositoryName}
          policy={policy}
          onDismiss={closeModal}
        />
      )}
    </SpaceBetween>
  );
}
