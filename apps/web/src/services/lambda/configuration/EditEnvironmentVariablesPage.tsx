import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { KmsKeyField } from '../../../components/KmsKeyField';
import { changedFields } from '../../../utils/changed-fields';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { FunctionFormPage } from '../components/FunctionFormPage';
import { lambdaPaths } from '../lambda-paths';
import { useUpdateConfiguration } from '../lambda-queries';
import type { FunctionDetail, UpdateConfigurationInput } from '../lambda-types';

// Lambda's rule: a letter, then letters, digits or underscores, at least two characters
const KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]+$/;
const KEY_ERROR =
  'Environment variable keys must start with a letter, be at least 2 characters long, and contain only letters, numbers and underscores.';

const KMS_ARN_PREFIX = 'arn:';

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

function toEnvironmentChanges(
  loaded: Readonly<Record<string, string>>,
  edited: Readonly<Record<string, string>>,
): UpdateConfigurationInput {
  const changed = changedFields(loaded, edited) as Record<string, string>;
  const removedKeys = Object.keys(loaded).filter((key) => !Object.hasOwn(edited, key));
  const isChanged = Object.keys(changed).length > 0 || removedKeys.length > 0;
  return isChanged ? { environmentChanges: { changed, removedKeys } } : {};
}

function EnvironmentVariablesForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const mutation = useUpdateConfiguration(functionName);
  const [rows, setRows] = useState<VariableRow[]>(
    Object.entries(functionDetail.environment).map(([key, value]) => ({ key, value })),
  );
  const [isCustomerKey, setIsCustomerKey] = useState(functionDetail.kmsKeyArn !== null);
  const [kmsKeyArn, setKmsKeyArn] = useState(functionDetail.kmsKeyArn ?? '');
  const [isSubmitted, setIsSubmitted] = useState(false);
  // Lambda takes the key's ARN only, not its ID or alias name
  const isKmsKeyValid = !isCustomerKey || kmsKeyArn.startsWith(KMS_ARN_PREFIX);
  const keyErrors = isSubmitted ? validateVariableKeys(rows) : [];

  function updateRow(index: number, change: Partial<VariableRow>): void {
    setRows((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...change } : row)),
    );
  }

  function getInput(): UpdateConfigurationInput | undefined {
    setIsSubmitted(true);
    if (validateVariableKeys(rows).some((error) => error !== undefined) || !isKmsKeyValid) {
      return undefined;
    }
    const environment = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    return {
      ...toEnvironmentChanges(functionDetail.environment, environment),
      ...changedFields(
        { kmsKeyArn: functionDetail.kmsKeyArn },
        { kmsKeyArn: isCustomerKey ? kmsKeyArn : null },
      ),
    };
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit environment variables"
      backPath={lambdaPaths.function(functionName, 'configure', 'envVars')}
      mutation={mutation}
      getInput={getInput}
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
      <ExpandableSection
        variant="container"
        headerText="Encryption configuration"
        defaultExpanded={isCustomerKey}
      >
        <SpaceBetween size="l">
          <FormField
            label="AWS KMS key to encrypt at rest"
            description="Choose an AWS KMS key to encrypt the environment variables at rest, or simply let Lambda manage the encryption."
          >
            <RadioGroup
              ariaLabel="AWS KMS key to encrypt at rest"
              value={isCustomerKey ? 'customer' : 'default'}
              onChange={({ detail }) => setIsCustomerKey(detail.value === 'customer')}
              items={[
                { value: 'default', label: '(default) aws/lambda' },
                { value: 'customer', label: 'Use a customer managed key' },
              ]}
            />
          </FormField>
          {isCustomerKey && (
            <KmsKeyField
              label="Customer managed key"
              description="Choose a key or enter its ARN. The function stops when the key is disabled."
              value={kmsKeyArn}
              onChange={setKmsKeyArn}
              errorText={isSubmitted && !isKmsKeyValid ? "Enter the key's ARN." : undefined}
            />
          )}
        </SpaceBetween>
      </ExpandableSection>
    </EditFunctionForm>
  );
}

export function EditEnvironmentVariablesPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <EnvironmentVariablesForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}
