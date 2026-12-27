import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { usePolicyActionCatalog } from '../../iam/policy-visual/policy-actions-api';
import { VisualStatementEditor } from '../../iam/policy-visual/VisualStatementEditor';
import {
  changeStatement,
  PRINCIPAL_TYPE_OPTIONS,
  type PrincipalDraft,
  type PrincipalType,
  readStatementDraft,
  readStatements,
  removeStatement,
  SECRETS_MANAGER_PREFIX,
  statementLabel,
  type StatementDraft,
} from '../policy-statement';

const EMPTY_PRINCIPAL: PrincipalDraft = { type: 'AWS', value: '' };

interface EditStatementPanelProps {
  policyText: string;
  /** The statement of the policy that the panel edits, or null for none yet. */
  selectedIndex: number | null;
  onSelect: (index: number | null) => void;
  onChange: (policyText: string) => void;
}

/** The console's "Edit statement" next to the policy editor: one statement of the text as a form. */
export function EditStatementPanel({
  policyText,
  selectedIndex,
  onSelect,
  onChange,
}: EditStatementPanelProps) {
  const statements = readStatements(policyText);
  const options = (statements ?? []).map((statement, index) => ({
    value: String(index),
    label: statementLabel(statement, index),
  }));
  const selected = selectedIndex === null ? undefined : options[selectedIndex];

  return (
    <Container
      header={
        <Header
          variant="h3"
          info={<InfoLink topic="Edit statement" />}
          actions={
            selected &&
            selectedIndex !== null && (
              <Button
                onClick={() => {
                  onChange(removeStatement(policyText, selectedIndex));
                  onSelect(null);
                }}
              >
                Remove statement
              </Button>
            )
          }
        >
          Edit statement
        </Header>
      }
    >
      {statements === null ? (
        <Box>The policy is not valid JSON. Correct it in the editor first.</Box>
      ) : (
        <SpaceBetween size="l">
          <FormField
            label="Select a statement"
            description="Select an existing statement in the policy or add a new statement."
          >
            <Select
              selectedOption={selected ?? null}
              options={options}
              placeholder="Choose a statement"
              empty="The policy has no statements"
              onChange={({ detail }) => onSelect(Number(detail.selectedOption.value))}
            />
          </FormField>
          {selected && selectedIndex !== null && (
            <StatementForm
              key={selectedIndex}
              policyText={policyText}
              index={selectedIndex}
              stored={statements[selectedIndex]}
              onChange={onChange}
            />
          )}
        </SpaceBetween>
      )}
    </Container>
  );
}

interface StatementFormProps {
  policyText: string;
  index: number;
  stored: unknown;
  onChange: (policyText: string) => void;
}

function StatementForm({ policyText, index, stored, onChange }: StatementFormProps) {
  const catalog = usePolicyActionCatalog();
  // What was typed, such as a value up to a comma, until somebody edits the text itself
  const [typed, setTyped] = useState<{ draft: StatementDraft; policyText: string } | null>(null);
  const draft = typed?.policyText === policyText ? typed.draft : readStatementDraft(stored);

  if (typeof draft === 'string') {
    return <Box>This statement can be edited in the JSON editor only, because {draft}.</Box>;
  }
  if (catalog.error) {
    return (
      <ResourceErrorAlert
        error={catalog.error}
        resourceLabel="service actions"
        onRetry={() => void catalog.refetch()}
      />
    );
  }
  if (catalog.isPending) return <LoadingState text="Loading actions" />;

  function change(before: StatementDraft, changes: Partial<StatementDraft>): void {
    const after = { ...before, ...changes };
    const newText = changeStatement(policyText, index, before, after);
    setTyped({ draft: after, policyText: newText });
    if (newText !== policyText) onChange(newText);
  }

  return (
    <SpaceBetween size="l">
      <PrincipalsField
        principals={draft.principals}
        onChange={(principals) => change(draft, { principals })}
      />
      <VisualStatementEditor
        statement={draft.statement}
        catalog={catalog.data.filter((service) => service.prefix === SECRETS_MANAGER_PREFIX)}
        onChange={(statement) => change(draft, { statement })}
      />
    </SpaceBetween>
  );
}

interface PrincipalsFieldProps {
  principals: PrincipalDraft[];
  onChange: (principals: PrincipalDraft[]) => void;
}

function PrincipalsField({ principals, onChange }: PrincipalsFieldProps) {
  function changeAt(index: number, changes: Partial<PrincipalDraft>): void {
    onChange(
      principals.map((principal, principalIndex) =>
        principalIndex === index ? { ...principal, ...changes } : principal,
      ),
    );
  }

  return (
    <FormField
      label="Principals"
      description="Who the statement is about. Enter an ARN, an account ID or a service such as lambda.amazonaws.com, or * for everyone."
    >
      <AttributeEditor
        items={principals}
        addButtonText="Add principal"
        removeButtonText="Remove"
        removeButtonAriaLabel={({ value }) => `Remove principal ${value}`.trim()}
        empty={<Box>No principals.</Box>}
        onAddButtonClick={() => onChange([...principals, EMPTY_PRINCIPAL])}
        onRemoveButtonClick={({ detail }) =>
          onChange(principals.filter((_principal, index) => index !== detail.itemIndex))
        }
        definition={[
          {
            label: 'Type',
            control: ({ type }, index) => (
              <Select
                ariaLabel={`Principal type ${index + 1}`}
                selectedOption={PRINCIPAL_TYPE_OPTIONS.find(({ value }) => value === type) ?? null}
                options={PRINCIPAL_TYPE_OPTIONS}
                onChange={({ detail }) =>
                  changeAt(index, { type: detail.selectedOption.value as PrincipalType })
                }
              />
            ),
          },
          {
            label: 'Principal',
            control: ({ value }, index) => (
              <Input
                ariaLabel={`Principal ${index + 1}`}
                value={value}
                placeholder="arn:aws:iam::000000000000:root"
                onChange={({ detail }) => changeAt(index, { value: detail.value })}
              />
            ),
          },
        ]}
      />
    </FormField>
  );
}
