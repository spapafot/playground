import AttributeEditor, {
  type AttributeEditorProps,
} from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import {
  addConnection,
  CONDITIONAL,
  connectFrom,
  connectTo,
  type ConnectionEnd,
  type DraftConnection,
  type FlowDraft,
  type FlowIssues,
  namesOfEnd,
  removeConnection,
  updateConnection,
} from './flow-draft';
import { issueText } from './IssueList';
import type { ErrorOf } from './node-fields';
import { INPUT_NODE_TYPE } from './node-types';

const SEPARATOR = '|';
/** The ends hold two names each and need more room than the name of the connection. */
const CONNECTION_GRID: AttributeEditorProps.GridLayout[] = [
  { breakpoint: 'xs', rows: [[3, 4, 4]], removeButton: { width: 'auto' } },
  { rows: [[1], [1], [1]] },
];

function toValue({ node, port }: ConnectionEnd): string {
  return port === undefined ? node : `${node}${SEPARATOR}${port}`;
}

function toConnectionEnd(value: string): ConnectionEnd {
  const [node = '', port] = value.split(SEPARATOR);
  return { node, port };
}

/** The outputs and the conditions of all nodes. */
function sourceOptions({ nodes }: FlowDraft): SelectProps.Option[] {
  return nodes.flatMap((node) => [
    ...(node.outputs ?? []).map((output) => ({
      value: toValue({ node: node.key, port: output.key }),
      label: `${node.name}.${output.name}`,
      description: output.type,
    })),
    ...(node.conditions ?? []).map((condition) => ({
      value: toValue({ node: node.key, port: condition.key }),
      label: `${node.name} / ${condition.name}`,
      description: 'Condition',
    })),
  ]);
}

/** A condition leads to a node; an output goes to an input. */
function targetOptions({ nodes }: FlowDraft, type: string): SelectProps.Option[] {
  if (type === CONDITIONAL) {
    return nodes
      .filter((node) => node.type !== INPUT_NODE_TYPE)
      .map(({ key, name }) => ({ value: toValue({ node: key }), label: name }));
  }
  return nodes.flatMap((node) =>
    (node.inputs ?? []).map((input) => ({
      value: toValue({ node: node.key, port: input.key }),
      label: `${node.name}.${input.name}`,
      description: input.type,
    })),
  );
}

function selectedOption(
  draft: FlowDraft,
  end: ConnectionEnd | null,
  separator: string,
): SelectProps.Option | null {
  if (!end) return null;
  const { node, port } = namesOfEnd(draft, end);
  return { value: toValue(end), label: port === undefined ? node : `${node}${separator}${port}` };
}

interface ConnectionsEditorProps {
  draft: FlowDraft;
  issues: FlowIssues;
  errorOf: ErrorOf;
  onChange: (update: (draft: FlowDraft) => FlowDraft) => void;
}

/** One row per connection. What Bedrock says about a connection stands under its row. */
export function ConnectionsEditor({ draft, issues, errorOf, onChange }: ConnectionsEditorProps) {
  const { connections } = draft;
  const issuesOf = ({ key }: DraftConnection) => issues.byKey.get(key) ?? [];

  function change(connection: DraftConnection): void {
    onChange((current) => updateConnection(current, connection));
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={`(${connections.length})`}
          description="A connection takes an output of a node to an input of another one, or a condition to the node that comes next when it is true."
        >
          Connections
        </Header>
      }
    >
      <AttributeEditor
        items={connections}
        addButtonText="Add connection"
        removeButtonText="Remove"
        removeButtonAriaLabel={({ name }) => `Remove connection ${name}`}
        empty="No connections"
        gridLayout={CONNECTION_GRID}
        definition={[
          {
            label: 'Connection name',
            control: (connection) => (
              <Input
                value={connection.name}
                onChange={({ detail }) => change({ ...connection, name: detail.value })}
              />
            ),
            errorText: (connection) =>
              errorOf(connection.key, 'name') ?? issueText(issuesOf(connection), 'Error'),
            warningText: (connection) => issueText(issuesOf(connection), 'Warning'),
          },
          {
            label: 'From',
            control: (connection) => (
              <Select
                selectedOption={selectedOption(
                  draft,
                  connection.source,
                  connection.type === CONDITIONAL ? ' / ' : '.',
                )}
                options={sourceOptions(draft)}
                placeholder="Choose an output"
                filteringType="auto"
                empty="No outputs"
                onChange={({ detail }) =>
                  change(
                    connectFrom(
                      draft,
                      connection,
                      toConnectionEnd(detail.selectedOption.value ?? ''),
                    ),
                  )
                }
              />
            ),
            errorText: ({ key }) => errorOf(key, 'source'),
          },
          {
            label: 'To',
            control: (connection) => (
              <Select
                selectedOption={selectedOption(draft, connection.target, '.')}
                options={targetOptions(draft, connection.type)}
                placeholder={connection.type === CONDITIONAL ? 'Choose a node' : 'Choose an input'}
                filteringType="auto"
                empty="No inputs"
                onChange={({ detail }) =>
                  change(connectTo(connection, toConnectionEnd(detail.selectedOption.value ?? '')))
                }
              />
            ),
            errorText: ({ key }) => errorOf(key, 'target'),
          },
        ]}
        onAddButtonClick={() => onChange(addConnection)}
        onRemoveButtonClick={({ detail }) => {
          const removed = connections[detail.itemIndex];
          if (removed) onChange((current) => removeConnection(current, removed.key));
        }}
      />
    </Container>
  );
}
