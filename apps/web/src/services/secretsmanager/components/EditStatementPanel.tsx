import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { findRepeatedKey } from '../../../utils/json';
import { usePolicyActionCatalog } from '../../iam/policy-visual/policy-actions-api';
import { VisualStatementEditor } from '../../iam/policy-visual/VisualStatementEditor';
import {
  changePrincipals,
  findPrincipalErrors,
  isIncomplete,
  PRINCIPAL_TYPE_OPTIONS,
  type PrincipalDraft,
  type PrincipalType,
  readStatementDraft,
  readStatements,
  SECRETS_MANAGER_PREFIX,
  statementLabel,
  type StatementDraft,
} from '../policy-statement';

const INCOMPLETE_PRINCIPALS_NOTE =
  'The policy keeps its last complete principals until every row here is complete.';
const EMPTY_PRINCIPAL: PrincipalDraft = { type: 'AWS', value: '' };

interface EditStatementPanelProps {
  policyText: string;
  /** The statement of the policy that the panel edits, or null for none yet. */
  selectedIndex: number | null;
  /** What was typed in the form of that statement, or null while it is as in the text. */
  draft: StatementDraft | null;
  /** After a refused save: each field says what it still needs. */
  showErrors: boolean;
  onSelect: (index: number) => void;
  onRemove: (index: number) => void;
  onChange: (draft: StatementDraft, index: number) => void;
}

/** The console's "Edit statement" next to the policy editor: one statement of the text as a form. */
export function EditStatementPanel({
  policyText,
  selectedIndex,
  draft,
  showErrors,
  onSelect,
  onRemove,
  onChange,
}: EditStatementPanelProps) {
  const statements = readStatements(policyText);
  const repeatedKey = statements && findRepeatedKey(policyText);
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
              <Button onClick={() => onRemove(selectedIndex)}>Remove statement</Button>
            )
          }
        >
          Edit statement
        </Header>
      }
    >
      {statements === null ? (
        <Box>The policy is not valid JSON. Correct it in the editor first.</Box>
      ) : repeatedKey !== null ? (
        <Box>
          This policy can be edited in the JSON editor only, because it has the key {repeatedKey}{' '}
          twice in the same place. A change here would keep only the last one.
        </Box>
      ) : (
        <SpaceBetween size="l">
          <FormField
            label="Select a statement"
            description="Select an existing statement in the policy or add a new statement."
            errorText={
              showErrors && draft && isIncomplete(draft)
                ? 'Complete or remove the rows with an error first.'
                : undefined
            }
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
              draft={draft ?? readStatementDraft(statements[selectedIndex])}
              showErrors={showErrors}
              onChange={(changed) => onChange(changed, selectedIndex)}
            />
          )}
        </SpaceBetween>
      )}
    </Container>
  );
}

interface StatementFormProps {
  /** The statement, or why the form cannot show it. */
  draft: StatementDraft | string;
  showErrors: boolean;
  onChange: (draft: StatementDraft) => void;
}

function StatementForm({ draft, showErrors, onChange }: StatementFormProps) {
  const catalog = usePolicyActionCatalog();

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

  return (
    <SpaceBetween size="l">
      <PrincipalsField
        draft={draft}
        showErrors={showErrors}
        onChange={(principals) => onChange(changePrincipals(draft, principals))}
      />
      <VisualStatementEditor
        statement={draft.statement}
        catalog={catalog.data.filter((service) => service.prefix === SECRETS_MANAGER_PREFIX)}
        showErrors={showErrors}
        onChange={(statement) => onChange({ ...draft, statement })}
      />
    </SpaceBetween>
  );
}

interface PrincipalsFieldProps {
  draft: StatementDraft;
  showErrors: boolean;
  onChange: (principals: PrincipalDraft[]) => void;
}

function PrincipalsField({ draft, showErrors, onChange }: PrincipalsFieldProps) {
  const { principals } = draft;
  const errors = findPrincipalErrors(draft);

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
      errorText={showErrors && principals.length === 0 ? 'Add a principal.' : undefined}
    >
      <AttributeEditor
        items={principals}
        addButtonText="Add principal"
        removeButtonText="Remove"
        removeButtonAriaLabel={({ value }) => `Remove principal ${value}`.trim()}
        empty={<Box>No principals.</Box>}
        additionalInfo={errors.some(Boolean) ? INCOMPLETE_PRINCIPALS_NOTE : undefined}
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
            errorText: (_principal, index) => (showErrors ? errors[index] : undefined),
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
