import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { nodeTypeLabel } from '../flow-format';
import {
  type DraftNode,
  type FlowDraft,
  type FlowIssues,
  removeNode,
  updateNode,
} from './flow-draft';
import { IssueList } from './IssueList';
import type { ErrorOf } from './node-fields';
import { addNode, INPUT_NODE_TYPE, NODE_TYPE_FORMS } from './node-types';
import { NodeFields } from './NodeFields';

interface NodesEditorProps {
  draft: FlowDraft;
  issues: FlowIssues;
  errorOf: ErrorOf;
  openNodes: ReadonlySet<string>;
  onToggleNode: (nodeKey: string, isOpen: boolean) => void;
  onChange: (update: (draft: FlowDraft) => FlowDraft) => void;
}

function updateNodeWith(nodeKey: string, update: (node: DraftNode) => DraftNode) {
  return (draft: FlowDraft): FlowDraft => {
    const node = draft.nodes.find(({ key }) => key === nodeKey);
    return node ? updateNode(draft, update(node)) : draft;
  };
}

/** One section per node, and a menu with the types that can be added. */
export function NodesEditor({
  draft,
  issues,
  errorOf,
  openNodes,
  onToggleNode,
  onChange,
}: NodesEditorProps) {
  const hasInputNode = draft.nodes.some(({ type }) => type === INPUT_NODE_TYPE);

  function add(type: string): void {
    const { draft: extended, nodeKey } = addNode(draft, type);
    onChange(() => extended);
    onToggleNode(nodeKey, true);
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={`(${draft.nodes.length})`}
          actions={
            <ButtonDropdown
              items={Object.entries(NODE_TYPE_FORMS).map(([type, form]) => ({
                id: type,
                text: nodeTypeLabel(type),
                description: form?.description,
                disabled: type === INPUT_NODE_TYPE && hasInputNode,
                disabledReason: 'A flow can have only one flow input node.',
              }))}
              onItemClick={({ detail }) => add(detail.id)}
            >
              Add node
            </ButtonDropdown>
          }
        >
          Nodes
        </Header>
      }
    >
      <SpaceBetween size="s">
        {draft.nodes.map((node) => (
          <ExpandableSection
            key={node.key}
            variant="container"
            headerText={node.name || 'Node without a name'}
            headerDescription={nodeTypeLabel(node.type)}
            headerActions={
              node.type === INPUT_NODE_TYPE ? undefined : (
                <Button
                  formAction="none"
                  ariaLabel={`Remove node ${node.name}`}
                  onClick={() => onChange((current) => removeNode(current, node.key))}
                >
                  Remove
                </Button>
              )
            }
            expanded={openNodes.has(node.key)}
            onChange={({ detail }) => onToggleNode(node.key, detail.expanded)}
          >
            <SpaceBetween size="l">
              {issues.byKey.has(node.key) && (
                <IssueList issues={issues.byKey.get(node.key) ?? []} />
              )}
              <NodeFields
                node={node}
                errorOf={errorOf}
                onChange={(update) => onChange(updateNodeWith(node.key, update))}
              />
            </SpaceBetween>
          </ExpandableSection>
        ))}
      </SpaceBetween>
    </Container>
  );
}
