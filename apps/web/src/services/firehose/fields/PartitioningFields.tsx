import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import {
  EMPTY_PARTITION_KEY,
  type S3DestinationErrors,
  type S3DestinationValues,
} from './destination-values';
import { EnabledField } from './EnabledField';
import { addPartitionFolders, type PartitionKey } from './partition-query';

const MAX_PARTITION_KEYS = 50;

interface PartitioningFieldsProps {
  values: S3DestinationValues;
  errors: S3DestinationErrors;
  onChange: (changes: Partial<S3DestinationValues>) => void;
}

function DeaggregationFields({ values, errors, onChange }: PartitioningFieldsProps) {
  const isEnabled = values.deaggregation !== 'none';
  return (
    <SpaceBetween size="m">
      <EnabledField
        label="Multi record deaggregation"
        description="Data deaggregation is the process of parsing through the records in a Firehose stream and separating the records based either on valid JSON or on the specified delimiter. If your data is aggregated, dynamic partitioning can be applied only after data deaggregation is performed. So if you enable dynamic partitioning to your aggregated data, you must enable multi record deaggregation."
        value={isEnabled}
        onChange={(isOn) => onChange({ deaggregation: isOn ? 'JSON' : 'none' })}
      />
      {isEnabled && (
        <FormField label="Multi record deaggregation type" stretch>
          <RadioGroup
            value={values.deaggregation}
            items={[
              { value: 'JSON', label: 'JSON' },
              { value: 'DELIMITED', label: 'Delimited' },
            ]}
            onChange={({ detail }) =>
              onChange({ deaggregation: detail.value === 'JSON' ? 'JSON' : 'DELIMITED' })
            }
          />
        </FormField>
      )}
      {values.deaggregation === 'DELIMITED' && (
        <FormField
          label="Delimiter"
          description="The characters between two records. Enter \n for a new line and \t for a tab."
          errorText={errors.delimiter}
        >
          <Input
            value={values.delimiter}
            placeholder="Enter a delimiter"
            spellcheck={false}
            onChange={({ detail }) => onChange({ delimiter: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function PartitionKeysEditor({ values, errors, onChange }: PartitioningFieldsProps) {
  const { partitionKeys } = values;

  function changeKey(index: number, changes: Partial<PartitionKey>): void {
    onChange({
      partitionKeys: partitionKeys.map((key, keyIndex) =>
        keyIndex === index ? { ...key, ...changes } : key,
      ),
    });
  }

  return (
    <FormField
      label="Dynamic partitioning keys"
      description="Each key gets its value from the record with a JQ expression, for example .team or .date[0:10]."
      stretch
    >
      <SpaceBetween size="s">
        <AttributeEditor
          items={partitionKeys}
          addButtonText="Add dynamic partitioning key"
          removeButtonText="Remove"
          disableAddButton={partitionKeys.length >= MAX_PARTITION_KEYS}
          isItemRemovable={() => partitionKeys.length > 1}
          definition={[
            {
              label: 'Key name',
              control: (key, index) => (
                <Input
                  value={key.name}
                  placeholder="Enter a key name"
                  spellcheck={false}
                  onChange={({ detail }) => changeKey(index, { name: detail.value })}
                />
              ),
              errorText: (_key, index) => errors.partitionKeys?.[index]?.name,
            },
            {
              label: 'JQ expression',
              control: (key, index) => (
                <Input
                  value={key.expression}
                  placeholder="Enter a JQ expression"
                  spellcheck={false}
                  onChange={({ detail }) => changeKey(index, { expression: detail.value })}
                />
              ),
              errorText: (_key, index) => errors.partitionKeys?.[index]?.expression,
            },
          ]}
          onAddButtonClick={() =>
            onChange({ partitionKeys: [...partitionKeys, EMPTY_PARTITION_KEY] })
          }
          onRemoveButtonClick={({ detail }) =>
            onChange({
              partitionKeys: partitionKeys.filter((_key, index) => index !== detail.itemIndex),
            })
          }
        />
        <Button
          formAction="none"
          disabled={!partitionKeys.some(({ name }) => name.trim())}
          onClick={() => onChange({ prefix: addPartitionFolders(values.prefix, partitionKeys) })}
        >
          Apply dynamic partitioning keys
        </Button>
      </SpaceBetween>
    </FormField>
  );
}

export function PartitioningFields({ values, errors, onChange }: PartitioningFieldsProps) {
  const { hasInlineParsing, customQuery } = values;
  return (
    <SpaceBetween size="l">
      <DeaggregationFields values={values} errors={errors} onChange={onChange} />
      <EnabledField
        label="Inline parsing for JSON"
        description="To partition source data with inline parsing, you must specify data record parameters to be used as dynamic partitioning keys."
        value={hasInlineParsing}
        onChange={(isOn) => onChange({ hasInlineParsing: isOn })}
      />
      {hasInlineParsing && customQuery === null && (
        <PartitionKeysEditor values={values} errors={errors} onChange={onChange} />
      )}
      {hasInlineParsing && customQuery !== null && (
        <FormField
          label="JQ query"
          description="The stream has a query that is no plain list of keys, so it is shown as it is."
          errorText={errors.customQuery}
          stretch
        >
          <Textarea
            value={customQuery}
            rows={3}
            spellcheck={false}
            onChange={({ detail }) => onChange({ customQuery: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
