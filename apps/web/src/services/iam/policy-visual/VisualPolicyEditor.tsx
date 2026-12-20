import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { type PolicyService, usePolicyActionCatalog } from './policy-actions-api';
import { STATEMENT_GAP_MESSAGES } from '../policy-form/policy-form-model';
import {
  EMPTY_STATEMENT,
  type EditorStatement,
  findStatementGap,
  readVisualPolicy,
  type VisualPolicy,
  writeVisualPolicy,
} from './policy-visual-model';
import { VisualStatementEditor } from './VisualStatementEditor';

interface VisualPolicyEditorProps {
  /** Read once when the editor opens; every change writes a new document. */
  document: string;
  /** After Next was refused: each statement says what it still needs on its fields. */
  showStatementErrors?: boolean;
  onChange: (document: string) => void;
}

function statementTitle(statement: EditorStatement, index: number, catalog: PolicyService[]) {
  if (statement.kind === 'raw' || !statement.service) return `Statement ${index + 1}`;
  const service = catalog.find((entry) => entry.prefix === statement.service);
  return `${service?.name ?? statement.service} (${statement.effect})`;
}

function statementErrors(statement: EditorStatement) {
  const gap = findStatementGap(statement);
  if (gap === 'service') return { service: STATEMENT_GAP_MESSAGES.service };
  if (gap === 'actions') return { actions: STATEMENT_GAP_MESSAGES.actions };
  return {};
}

function VisualPolicyStatements({
  initialPolicy,
  catalog,
  showStatementErrors,
  onChange,
}: {
  initialPolicy: VisualPolicy;
  catalog: PolicyService[];
  showStatementErrors: boolean;
  onChange: (document: string) => void;
}) {
  // The editor keeps its own drafts, such as a value typed up to a comma, and writes the document
  const [policy, setPolicy] = useState(initialPolicy);

  function update(statements: EditorStatement[]): void {
    const next = { ...policy, statements };
    setPolicy(next);
    onChange(writeVisualPolicy(next));
  }

  return (
    <SpaceBetween size="m">
      {policy.statements.map((statement, index) => (
        <ExpandableSection
          // Statements have no ids; the position is stable while one is edited
          key={index}
          variant="container"
          defaultExpanded
          headerText={statementTitle(statement, index, catalog)}
          headerActions={
            <Button
              onClick={() =>
                update(policy.statements.filter((_item, itemIndex) => itemIndex !== index))
              }
            >
              Remove
            </Button>
          }
        >
          {statement.kind === 'raw' ? (
            <SpaceBetween size="s">
              <Box>
                The visual editor does not show this statement, because {statement.reason}. Edit it
                in JSON.
              </Box>
              <JsonBlock
                text={JSON.stringify(statement.statement, null, 2)}
                label="Statement JSON"
              />
            </SpaceBetween>
          ) : (
            <VisualStatementEditor
              statement={statement}
              catalog={catalog}
              errors={showStatementErrors ? statementErrors(statement) : {}}
              onChange={(changed) =>
                update(
                  policy.statements.map((item, itemIndex) =>
                    itemIndex === index ? changed : item,
                  ),
                )
              }
            />
          )}
        </ExpandableSection>
      ))}
      <Button iconName="add-plus" onClick={() => update([...policy.statements, EMPTY_STATEMENT])}>
        Add more permissions
      </Button>
    </SpaceBetween>
  );
}

/**
 * The console's visual policy editor, built without a capture: one section per statement with
 * its effect, service, actions, resources and conditions.
 */
export function VisualPolicyEditor({
  document,
  showStatementErrors = false,
  onChange,
}: VisualPolicyEditorProps) {
  const [initialPolicy] = useState(() => readVisualPolicy(document));
  const { data: catalog, error, isPending, refetch } = usePolicyActionCatalog();
  if (!initialPolicy) {
    return (
      <Alert type="warning" header="The visual editor needs a valid policy">
        The JSON is not a valid policy document. Fix it in JSON, then choose Visual again.
      </Alert>
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="service actions"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading services and actions" />;
  return (
    <VisualPolicyStatements
      initialPolicy={initialPolicy}
      catalog={catalog}
      showStatementErrors={showStatementErrors}
      onChange={onChange}
    />
  );
}
