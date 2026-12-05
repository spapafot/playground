import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FunctionPageState } from '../components/FunctionPageState';
import { lambdaPaths } from '../lambda-paths';
import { useFunction, useUpdateConfiguration } from '../lambda-queries';
import type { FunctionDetail } from '../lambda-types';

// Lambda's rule: a letter, then letters, digits or underscores, at least two characters
const KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]+$/;
const KEY_ERROR =
  'Environment variable keys must start with a letter, be at least 2 characters long, and contain only letters, numbers and underscores.';

interface VariableRow {
  key: string;
  value: string;
}

export function validateVariableKeys(rows: VariableRow[]): (string | undefined)[] {
  return rows.map((row, index) => {
    if (!KEY_PATTERN.test(row.key)) return KEY_ERROR;
    const isDuplicate = rows.findIndex((other) => other.key === row.key) !== index;
    return isDuplicate ? 'Keys must be unique.' : undefined;
  });
}

function EnvironmentVariablesForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateConfiguration = useUpdateConfiguration(functionName);
  const [rows, setRows] = useState<VariableRow[]>(
    Object.entries(functionDetail.environment).map(([key, value]) => ({ key, value })),
  );
  const [isSubmitted, setIsSubmitted] = useState(false);
  const keyErrors = isSubmitted ? validateVariableKeys(rows) : [];
  const backPath = lambdaPaths.function(functionName, 'configure', 'envVars');

  function updateRow(index: number, change: Partial<VariableRow>): void {
    setRows((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...change } : row)),
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (validateVariableKeys(rows).some((error) => error !== undefined)) return;
    const environment = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    updateConfiguration.mutate(
      { environment },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully updated the function ${functionName}.`,
          });
          navigate(backPath);
        },
        onError: (error) => reportError(error, `Failed to update the function ${functionName}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit environment variables</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updateConfiguration.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              description="You can define environment variables as key-value pairs that are accessible from your function code. These are useful to store configuration settings without the need to change function code."
            >
              Environment variables
            </Header>
          }
        >
          <AttributeEditor
            items={rows}
            addButtonText="Add environment variable"
            removeButtonText="Remove"
            empty="No environment variables associated with this function."
            onAddButtonClick={() => setRows((current) => [...current, { key: '', value: '' }])}
            onRemoveButtonClick={({ detail }) =>
              setRows((current) => current.filter((_row, index) => index !== detail.itemIndex))
            }
            definition={[
              {
                label: 'Key',
                control: (row, index) => (
                  <Input
                    value={row.key}
                    ariaLabel={`Key ${index + 1}`}
                    onChange={({ detail }) => updateRow(index, { key: detail.value })}
                  />
                ),
                errorText: (_row, index) => keyErrors[index],
              },
              {
                label: 'Value',
                control: (row, index) => (
                  <Input
                    value={row.value}
                    ariaLabel={`Value ${index + 1}`}
                    onChange={({ detail }) => updateRow(index, { value: detail.value })}
                  />
                ),
              },
            ]}
          />
        </Container>
      </Form>
    </form>
  );
}

export function EditEnvironmentVariablesPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunction(functionName);
  return (
    <FunctionPageState functionName={functionName} query={query}>
      {(functionDetail) => <EnvironmentVariablesForm functionDetail={functionDetail} />}
    </FunctionPageState>
  );
}
