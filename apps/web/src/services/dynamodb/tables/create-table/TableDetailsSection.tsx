import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId, type ReactNode } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { KEY_TYPE_LABELS } from '../../dynamodb-format';
import type { KeyType } from '../../dynamodb-types';
import {
  KEY_NAME_CONSTRAINT,
  TABLE_NAME_CONSTRAINT,
  type CreateTableErrors,
  type CreateTableValues,
} from './create-table-model';

import '../tables.css';

const KEY_TYPES: KeyType[] = ['S', 'N', 'B'];
export const KEY_TYPE_OPTIONS: SelectProps.Option[] = KEY_TYPES.map((type) => ({
  value: type,
  label: KEY_TYPE_LABELS[type],
}));
const KEY_FIELD_GRID = [{ colspan: { default: 8, s: 6 } }, { colspan: { default: 4, s: 2 } }];

export interface KeyFieldProps {
  label: ReactNode;
  ariaLabel: string;
  description: string;
  placeholder: string;
  keyName: string;
  keyType: KeyType;
  errorText?: string;
  onChange: (changes: { keyName?: string; keyType?: KeyType }) => void;
}

/** A key name with its type, as Create table and the index forms show it. */
export function KeyField({
  label,
  ariaLabel,
  description,
  placeholder,
  keyName,
  keyType,
  errorText,
  onChange,
}: KeyFieldProps) {
  // A FormField gives its ID and its label to every control in it, so the type refuses both
  const typeControlId = useId();
  return (
    <FormField
      label={label}
      description={description}
      constraintText={KEY_NAME_CONSTRAINT}
      errorText={errorText}
      stretch
    >
      <Grid gridDefinition={KEY_FIELD_GRID}>
        <Input
          value={keyName}
          placeholder={placeholder}
          ariaLabel={`${ariaLabel} name`}
          onChange={({ detail }) => onChange({ keyName: detail.value })}
        />
        <Select
          controlId={typeControlId}
          ariaLabel={`${ariaLabel} type`}
          ariaLabelledby=""
          selectedOption={{ value: keyType, label: KEY_TYPE_LABELS[keyType] }}
          options={KEY_TYPE_OPTIONS}
          onChange={({ detail }) => onChange({ keyType: detail.selectedOption.value as KeyType })}
        />
      </Grid>
    </FormField>
  );
}

interface TableDetailsSectionProps {
  values: CreateTableValues;
  errors: CreateTableErrors;
  onChange: (changes: Partial<CreateTableValues>) => void;
}

export function TableDetailsSection({ values, errors, onChange }: TableDetailsSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Table details" />}
          description="DynamoDB is a schemaless database that requires only a table name and a primary key when you create the table."
        >
          Table details
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Table name"
          description="This is used to identify your table."
          constraintText={TABLE_NAME_CONSTRAINT}
          errorText={errors.name}
          stretch
        >
          <Input
            value={values.name}
            placeholder="Enter name for table"
            ariaRequired
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        <hr className="lc-ddb-divider" />
        <KeyField
          label="Partition key"
          ariaLabel="Partition key"
          description="The partition key is part of the table's primary key. It is a hash value that is used to retrieve items from your table and allocate data across hosts for scalability and availability."
          placeholder="Enter the partition key name"
          keyName={values.partitionKeyName}
          keyType={values.partitionKeyType}
          errorText={errors.partitionKeyName}
          onChange={({ keyName, keyType }) =>
            onChange({
              ...(keyName !== undefined ? { partitionKeyName: keyName } : {}),
              ...(keyType !== undefined ? { partitionKeyType: keyType } : {}),
            })
          }
        />
        <KeyField
          label={
            <>
              Sort key - <i>optional</i>
            </>
          }
          ariaLabel="Sort key"
          description="You can use a sort key as the second part of a table's primary key. The sort key allows you to sort or search among all items sharing the same partition key."
          placeholder="Enter the sort key name"
          keyName={values.sortKeyName}
          keyType={values.sortKeyType}
          errorText={errors.sortKeyName}
          onChange={({ keyName, keyType }) =>
            onChange({
              ...(keyName !== undefined ? { sortKeyName: keyName } : {}),
              ...(keyType !== undefined ? { sortKeyType: keyType } : {}),
            })
          }
        />
      </SpaceBetween>
    </Container>
  );
}
