import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo } from 'react';

import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { findRepeatedKey } from '../../../utils/json';
import { type PolicyService, usePolicyActionCatalog } from './policy-actions-api';
import {
  createStatement,
  type EditorStatement,
  readVisualPolicy,
  type VisualPolicy,
  writeVisualPolicy,
} from './policy-visual-model';
import { VisualStatementEditor } from './VisualStatementEditor';

interface VisualPolicyEditorProps {
  document: string;
  /**
   * The statements as they were edited here, or null while they are as in the document. The page
   * holds them: a row that is not complete is not in the document yet.
   */
  draft: VisualPolicy | null;
  /** After Next was refused: each statement says what it still needs on its fields. */
  showStatementErrors?: boolean;
  onChange: (document: string, draft: VisualPolicy) => void;
}

function statementTitle(statement: EditorStatement, index: number, catalog: PolicyService[]) {
  if (statement.kind === 'raw' || !statement.service) return `Statement ${index + 1}`;
  const service = catalog.find((entry) => entry.prefix === statement.service);
  return `${service?.name ?? statement.service} (${statement.effect})`;
}

function VisualPolicyStatements({
  policy,
  catalog,
  showStatementErrors,
  onChange,
}: {
  policy: VisualPolicy;
  catalog: PolicyService[];
  showStatementErrors: boolean;
  onChange: (document: string, draft: VisualPolicy) => void;
}) {
  function update(statements: EditorStatement[]): void {
    const next = { ...policy, statements };
    onChange(writeVisualPolicy(next), next);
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
              showErrors={showStatementErrors}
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
      <Button iconName="add-plus" onClick={() => update([...policy.statements, createStatement()])}>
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
  draft,
  showStatementErrors = false,
  onChange,
}: VisualPolicyEditorProps) {
  const policy = useMemo(() => draft ?? readVisualPolicy(document), [draft, document]);
  const { data: catalog, error, isPending, refetch } = usePolicyActionCatalog();
  const repeatedKey = policy && !draft ? findRepeatedKey(document) : null;
  if (!policy) {
    return (
      <Alert type="warning" header="The visual editor needs a valid policy">
        The JSON is not a valid policy document. Fix it in JSON, then choose Visual again.
      </Alert>
    );
  }
  if (repeatedKey !== null) {
    return (
      <Alert type="info" header="The visual editor does not show this policy">
        The JSON has the key {repeatedKey} twice in the same place, and a change here would keep
        only the last one. Edit the policy in JSON.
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
      policy={policy}
      catalog={catalog}
      showStatementErrors={showStatementErrors}
      onChange={onChange}
    />
  );
}
