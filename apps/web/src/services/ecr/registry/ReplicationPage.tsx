import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { useReplication, useSaveReplicationRules, type ReplicationRule } from './registry-queries';
import { formatDestination, MAX_REPLICATION_RULES } from './replication-model';
import { ReplicationRuleModal } from './ReplicationRuleModal';

/** ECR gives rules no name, so a rule is known by its place in the list. */
interface NumberedRule extends ReplicationRule {
  number: number;
}

// The rules are held here, not read from the table: the refreshed one drops a deleted row, and
// can hold another rule under the same number
type OpenModal =
  | { kind: 'rule'; ruleIndex: number | null }
  | { kind: 'delete'; number: number; rules: ReplicationRule[] };

function formatPrefixes({ prefixFilters }: ReplicationRule): string {
  return prefixFilters.length > 0 ? prefixFilters.join(', ') : 'All repositories';
}

/** The registry's replication rules, built without a capture. */
export function ReplicationPage() {
  const replication = useReplication();
  const saveRules = useSaveReplicationRules();
  const [openModal, setOpenModal] = useState<OpenModal | null>(null);
  const closeModal = () => setOpenModal(null);
  const { registryId = '', rules = [] } = replication.data ?? {};
  const canCreate = replication.data !== undefined && rules.length < MAX_REPLICATION_RULES;
  const createButton = (variant: 'normal' | 'primary') => (
    <Button
      variant={variant}
      disabled={!canCreate}
      onClick={() => setOpenModal({ kind: 'rule', ruleIndex: null })}
    >
      Create rule
    </Button>
  );
  const formatDestinations = ({ destinations }: ReplicationRule) =>
    destinations.map((destination) => formatDestination(destination, registryId));

  return (
    <SpaceBetween size="l">
      <Alert type="info">
        Playground shows one Region and one account, so the copies are not visible here. The details
        of an image show where it was replicated to.
      </Alert>
      <ResourceTable<NumberedRule>
        title="Replication rules"
        description="A rule applies to images that are pushed after it was created."
        query={{
          ...replication,
          data: replication.data && rules.map((rule, index) => ({ ...rule, number: index + 1 })),
        }}
        columnDefinitions={[
          {
            id: 'number',
            header: 'Rule',
            cell: ({ number }) => number,
            sortingField: 'number',
            isRowHeader: true,
          },
          {
            id: 'destinations',
            header: 'Destination registries',
            cell: (rule) =>
              formatDestinations(rule).map((destination) => (
                <div key={destination}>{destination}</div>
              )),
          },
          { id: 'filters', header: 'Repository filters', cell: formatPrefixes },
        ]}
        getKey={({ number }) => String(number)}
        getName={({ number }) => `rule ${number}`}
        getSearchTexts={(rule) => [...formatDestinations(rule), formatPrefixes(rule)]}
        emptyTitle="No replication rules"
        emptyDescription="Images stay in this Region of this account."
        emptyAction={createButton('normal')}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() =>
                selected && setOpenModal({ kind: 'rule', ruleIndex: selected.number - 1 })
              }
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() =>
                selected && setOpenModal({ kind: 'delete', number: selected.number, rules })
              }
            >
              Delete
            </Button>
            {createButton('primary')}
          </SpaceBetween>
        )}
      />
      {openModal?.kind === 'rule' && replication.data && (
        <ReplicationRuleModal
          replication={replication.data}
          ruleIndex={openModal.ruleIndex}
          onDismiss={closeModal}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="replication rule"
          name={String(openModal.number)}
          deletion={saveRules}
          variables={{
            rules: openModal.rules.filter((_, index) => index !== openModal.number - 1),
            loaded: openModal.rules,
          }}
          onDismiss={closeModal}
        >
          Images that were already copied stay in the destination.
        </DeleteResourceModal>
      )}
    </SpaceBetween>
  );
}
