import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { nodeTypeLabel } from './flow-format';
import type { FlowConnection, FlowDefinition, FlowNode } from './flow-types';

function namesOf(ports: readonly { name: string; type: string }[] | undefined): string {
  return (ports ?? []).map(({ name, type }) => `${name} (${type})`).join(', ') || EMPTY_VALUE;
}

/** For example "FlowInput.document" or "Check / default" for a condition. */
function sourceOf({ source, configuration }: FlowConnection): string {
  if (configuration?.data) return `${source}.${configuration.data.sourceOutput}`;
  if (configuration?.conditional) return `${source} / ${configuration.conditional.condition}`;
  return source;
}

function targetOf({ target, configuration }: FlowConnection): string {
  return configuration?.data ? `${target}.${configuration.data.targetInput}` : target;
}

const NODE_COLUMNS: TableProps.ColumnDefinition<FlowNode>[] = [
  { id: 'name', header: 'Name', cell: ({ name }) => name, isRowHeader: true },
  { id: 'type', header: 'Type', cell: ({ type }) => nodeTypeLabel(type) },
  { id: 'inputs', header: 'Inputs', cell: ({ inputs }) => namesOf(inputs) },
  { id: 'outputs', header: 'Outputs', cell: ({ outputs }) => namesOf(outputs) },
];

const CONNECTION_COLUMNS: TableProps.ColumnDefinition<FlowConnection>[] = [
  { id: 'name', header: 'Name', cell: ({ name }) => name, isRowHeader: true },
  { id: 'source', header: 'From', cell: sourceOf },
  { id: 'target', header: 'To', cell: targetOf },
];

/** The nodes and connections of a draft or a version, for reading. */
export function FlowDefinitionContent({ definition }: { definition: FlowDefinition | null }) {
  if (!definition) {
    return <Box color="text-status-inactive">The flow has no nodes yet.</Box>;
  }
  return (
    <SpaceBetween size="l">
      <Table
        variant="embedded"
        header={<Box variant="h3">Nodes</Box>}
        ariaLabels={{ tableLabel: 'Nodes' }}
        columnDefinitions={NODE_COLUMNS}
        items={definition.nodes ?? []}
        empty="No nodes"
      />
      <Table
        variant="embedded"
        header={<Box variant="h3">Connections</Box>}
        ariaLabels={{ tableLabel: 'Connections' }}
        columnDefinitions={CONNECTION_COLUMNS}
        items={definition.connections ?? []}
        empty="No connections"
      />
      <ExpandableSection headerText="Definition (JSON)">
        <JsonBlock
          text={JSON.stringify(definition, null, 2)}
          label="Flow definition"
          showCopyButton
        />
      </ExpandableSection>
    </SpaceBetween>
  );
}
