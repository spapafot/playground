import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { JsonBlock } from '../../../../components/JsonBlock';
import { JsonEditor } from '../../../../components/JsonEditor';
import { useNotifications } from '../../../../shell/notifications';
import { isSameJson } from '../../../../utils/json';
import { StatusCell } from '../../components/StatusCell';
import { flowStatusDisplay } from '../flow-format';
import { flowPaths } from '../flow-paths';
import { flowKeys, useUpdateFlow } from '../flow-queries';
import type { Flow, FlowDefinition } from '../flow-types';
import { ConnectionsEditor } from './ConnectionsEditor';
import {
  assignIssues,
  type DraftNode,
  type FlowDraft,
  type FlowIssues,
  toFlowDefinition,
  toFlowDraft,
} from './flow-draft';
import { parseFlowDefinition } from './flow-json';
import { findFlowProblems, type FlowProblem } from './flow-problems';
import { FlowTestPane } from './FlowTestPane';
import { IssueList } from './IssueList';
import { starterDraft } from './node-types';
import { NodesEditor } from './NodesEditor';
import type { FlowTest } from './use-flow-test';

const PANES_GRID = [{ colspan: { default: 12, m: 8 } }, { colspan: { default: 12, m: 4 } }];
const JSON_EDITOR_HEIGHT_PX = 560;

type EditorState =
  { view: 'form'; draft: FlowDraft; issues: FlowIssues } | { view: 'json'; text: string };

function toText(definition: FlowDefinition): string {
  return JSON.stringify(definition, null, 2);
}

function isSameDefinition(first: FlowDefinition, second: FlowDefinition): boolean {
  return isSameJson(JSON.stringify(first), JSON.stringify(second));
}

/** The node that a problem belongs to, which has to be open to show it. */
function nodeKeyOf({ nodes }: FlowDraft, { key }: FlowProblem): string | undefined {
  return nodes.find(({ key: nodeKey, inputs = [], outputs = [], conditions = [] }) =>
    [nodeKey, ...[...inputs, ...outputs, ...conditions].map((port) => port.key)].includes(key),
  )?.key;
}

/** What of the page stays as it is when the form starts again from a saved flow. */
export interface BuilderLayout {
  view: EditorState['view'];
  openNodeNames: readonly string[];
}

interface FlowBuilderFormProps {
  /** What the form starts from. */
  opened: Flow;
  /** As it is stored now, with its current status. */
  flow: Flow;
  test: FlowTest;
  layout: BuilderLayout | null;
  onSaved: (flow: Flow, layout: BuilderLayout) => void;
}

export function FlowBuilderForm({ opened, flow, test, layout, onSaved }: FlowBuilderFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateFlow = useUpdateFlow(opened.id);
  const loadedFlow = useLoadedState(flowKeys.draft(opened.id), opened);
  const [stored] = useState(() => opened.definition && toFlowDraft(opened.definition));
  const [editor, setEditor] = useState<EditorState>(() => {
    if (layout?.view === 'json' && opened.definition) {
      return { view: 'json', text: toText(opened.definition) };
    }
    const draft = stored ?? starterDraft();
    return { view: 'form', draft, issues: assignIssues(draft, opened.validations) };
  });
  const [openNodes, setOpenNodes] = useState<ReadonlySet<string>>(() => {
    if (editor.view === 'json') return new Set();
    const { draft, issues } = editor;
    const isOpen = ({ key, name, type }: DraftNode) =>
      issues.byKey.has(key) ||
      layout?.openNodeNames.includes(name) ||
      // The prompt of a new flow still needs a model
      (!stored && type === 'Prompt');
    return new Set(draft.nodes.filter(isOpen).map(({ key }) => key));
  });
  // Errors stay hidden until the first save, then follow every edit
  const [isChecked, setIsChecked] = useState(false);

  const edited = useMemo(
    () =>
      editor.view === 'form'
        ? { definition: toFlowDefinition(editor.draft), error: undefined }
        : parseFlowDefinition(editor.text),
    [editor],
  );
  const problems = useMemo(() => {
    if (editor.view === 'form') return findFlowProblems(editor.draft, stored);
    return edited.definition ? findFlowProblems(toFlowDraft(edited.definition), stored) : [];
  }, [editor, edited, stored]);
  const hasChanges =
    !stored ||
    !edited.definition ||
    !isSameDefinition(toFlowDefinition(toFlowDraft(edited.definition)), toFlowDefinition(stored));
  const failure = saveFailure(updateFlow.error, 'Failed to save the flow');

  function errorOf(key: string, field: string): string | undefined {
    if (!isChecked) return undefined;
    return problems.find((problem) => problem.key === key && problem.field === field)?.message;
  }

  function changeDraft(update: (draft: FlowDraft) => FlowDraft): void {
    setEditor((current) =>
      current.view === 'form' ? { ...current, draft: update(current.draft) } : current,
    );
  }

  function toggleNode(nodeKey: string, isOpen: boolean): void {
    setOpenNodes((current) => {
      const next = new Set(current);
      if (isOpen) next.add(nodeKey);
      else next.delete(nodeKey);
      return next;
    });
  }

  function changeView(view: string): void {
    // Text that the form cannot show has to be corrected first; its error stands under the editor
    if (view === editor.view || !edited.definition) return;
    if (view === 'json') {
      setEditor({ view: 'json', text: toText(edited.definition) });
      return;
    }
    const draft = toFlowDraft(edited.definition);
    setEditor({ view: 'form', draft, issues: assignIssues(draft, opened.validations) });
  }

  function openNodesWithProblems(): void {
    if (editor.view !== 'form') return;
    for (const problem of problems) {
      const nodeKey = nodeKeyOf(editor.draft, problem);
      if (nodeKey) toggleNode(nodeKey, true);
    }
  }

  function currentLayout(): BuilderLayout {
    const nodes = editor.view === 'form' ? editor.draft.nodes : [];
    return {
      view: editor.view,
      openNodeNames: nodes.filter(({ key }) => openNodes.has(key)).map(({ name }) => name),
    };
  }

  function save(exits: boolean): void {
    setIsChecked(true);
    openNodesWithProblems();
    if (!edited.definition || problems.length > 0) return;
    if (!hasChanges) {
      if (exits) navigate(flowPaths.flow(opened.id));
      else notify({ type: 'info', content: 'The flow has no changes to save.' });
      return;
    }
    updateFlow.mutate(
      {
        definition: edited.definition,
        loaded: { definition: loadedFlow.state.definition },
      },
      {
        onSuccess: (saved) => {
          notify({ type: 'success', content: `Flow ${saved.name} saved.` });
          if (exits) navigate(flowPaths.flow(opened.id));
          else onSaved(saved, currentLayout());
        },
        onError: (error) => loadedFlow.reloadAfter(error),
      },
    );
  }

  return (
    <Form
      header={
        <Header
          variant="h1"
          description={<StatusCell status={flowStatusDisplay(flow.status)} />}
          actions={
            <SegmentedControl
              selectedId={editor.view}
              label="View"
              options={[
                { id: 'form', text: 'Form', disabled: !edited.definition },
                { id: 'json', text: 'JSON' },
              ]}
              onChange={({ detail }) => changeView(detail.selectedId)}
            />
          }
        >
          {opened.name}
        </Header>
      }
      errorText={failure?.content}
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={() => navigate(flowPaths.flow(opened.id))}>
            Exit
          </Button>
          <DoubleClickGuard>
            <Button loading={updateFlow.isPending} onClick={() => save(false)}>
              Save
            </Button>
          </DoubleClickGuard>
          <DoubleClickGuard>
            <Button variant="primary" disabled={updateFlow.isPending} onClick={() => save(true)}>
              Save and exit
            </Button>
          </DoubleClickGuard>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="l">
        <Grid gridDefinition={PANES_GRID}>
          {editor.view === 'form' ? (
            <SpaceBetween size="l">
              {editor.issues.general.length > 0 && <IssueList issues={editor.issues.general} />}
              <NodesEditor
                draft={editor.draft}
                issues={editor.issues}
                errorOf={errorOf}
                openNodes={openNodes}
                onToggleNode={toggleNode}
                onChange={changeDraft}
              />
              <ConnectionsEditor
                draft={editor.draft}
                issues={editor.issues}
                errorOf={errorOf}
                onChange={changeDraft}
              />
            </SpaceBetween>
          ) : (
            <Container header={<Header variant="h2">Flow definition</Header>}>
              <JsonEditor
                value={editor.text}
                height={JSON_EDITOR_HEIGHT_PX}
                ariaLabel="Flow definition"
                errorText={edited.error}
                onChange={(text) => setEditor({ view: 'json', text })}
              />
            </Container>
          )}
          <FlowTestPane flow={flow} hasChanges={hasChanges} test={test} />
        </Grid>
        {isChecked && problems.length > 0 && (
          <Alert type="error" header="Correct the following before you save">
            <ul>
              {problems.map(({ key, field, place, message }) => (
                <li key={`${key} ${field}`}>{`${place}: ${message}`}</li>
              ))}
            </ul>
          </Alert>
        )}
        {loadedFlow.hasChanged && (
          <ChangedElsewhereAlert setting="The nodes and connections of the flow">
            Saving again replaces all of them with the ones of this page. Stored now:
            <JsonBlock
              text={
                loadedFlow.state.definition ? toText(loadedFlow.state.definition) : 'No nodes yet'
              }
              label="Stored flow definition"
            />
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </Form>
  );
}
