import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EMPTY_VALUE } from '../../../../../config';
import type { LimitedCheck } from '../../safeguards-types';
import { MAX_TOPICS, type DeniedTopicRow, type GuardrailFormValues } from '../guardrail-form';
import { LimitNote } from '../LimitNote';
import { DeniedTopicModal } from './DeniedTopicModal';
import { TierField } from './TierField';

const columns = (
  limitedChecks: readonly LimitedCheck[],
): TableProps.ColumnDefinition<DeniedTopicRow>[] => [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name, storedName }) => (
      <>
        {name}
        <LimitNote limitedChecks={limitedChecks} list="deniedTopics" entry={storedName ?? name} />
      </>
    ),
    isRowHeader: true,
  },
  { id: 'definition', header: 'Definition', cell: (topic) => topic.definition },
  {
    id: 'examples',
    header: 'Sample phrases',
    cell: (topic) => (topic.examples.length > 0 ? topic.examples.join(', ') : EMPTY_VALUE),
  },
];

interface DeniedTopicsStepProps {
  values: GuardrailFormValues;
  tierError?: string;
  onChange: (change: Partial<GuardrailFormValues>) => void;
}

type ModalState = { mode: 'add' } | { mode: 'edit'; index: number } | null;

/** Step 3, built without a capture from the CreateGuardrail topic policy. */
export function DeniedTopicsStep({ values, tierError, onChange }: DeniedTopicsStepProps) {
  const { deniedTopics: topics, limitedChecks, tiers } = values;
  const [selected, setSelected] = useState<DeniedTopicRow[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [first] = selected;
  const selectedIndex = first ? topics.indexOf(first) : -1;
  const editing = modal?.mode === 'edit' ? (topics[modal.index] ?? null) : null;
  const otherNames = topics
    .filter((_topic, index) => modal?.mode !== 'edit' || index !== modal.index)
    .map((topic) => topic.name);

  function save(topic: DeniedTopicRow): void {
    if (modal?.mode === 'edit') {
      onChange({
        deniedTopics: topics.map((current, index) => (index === modal.index ? topic : current)),
      });
    } else {
      onChange({ deniedTopics: [...topics, topic] });
    }
    setSelected([]);
    setModal(null);
  }

  function remove(): void {
    onChange({ deniedTopics: topics.filter((topic) => topic !== first) });
    setSelected([]);
  }

  return (
    <SpaceBetween size="l">
      <Table
        items={topics}
        columnDefinitions={columns(limitedChecks)}
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="name"
        wrapLines
        ariaLabels={{
          selectionGroupLabel: 'Denied topic selection',
          itemSelectionLabel: (_selection, topic) => `Select ${topic.name}`,
          tableLabel: 'Denied topics',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${topics.length})`}
            description="Add up to 30 denied topics to block user inputs or model responses associated with the topic."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!first} onClick={remove}>
                  Delete
                </Button>
                <Button
                  disabled={!first}
                  onClick={() => setModal({ mode: 'edit', index: selectedIndex })}
                >
                  Edit
                </Button>
                <Button
                  disabled={topics.length >= MAX_TOPICS}
                  onClick={() => setModal({ mode: 'add' })}
                >
                  Add denied topic
                </Button>
              </SpaceBetween>
            }
          >
            Denied topics
          </Header>
        }
        empty={
          <Box textAlign="center" color="inherit">
            <b>No denied topics</b>
            <Box variant="p" color="inherit">
              No denied topics added.
            </Box>
          </Box>
        }
      />
      <TierField
        policy="deniedTopics"
        value={tiers.deniedTopics}
        errorText={tierError}
        onChange={(deniedTopics) => onChange({ tiers: { ...tiers, deniedTopics } })}
      />
      {modal && (
        <DeniedTopicModal
          topic={editing}
          tier={tiers.deniedTopics}
          otherNames={otherNames}
          onSave={save}
          onDismiss={() => setModal(null)}
        />
      )}
    </SpaceBetween>
  );
}
