import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useRegistries, useSchema, useSchemas } from '../schema-registry/schemas-queries';
import type { EventPatternDraft, EventPatternErrors, SchemaCondition } from './event-pattern-draft';
import { buildSchemaPattern, schemaProperties } from './schema-pattern';

const EMPTY_PATTERN = '{}';

function nameOption(name: string): SelectProps.Option {
  return { value: name, label: name };
}

interface SchemaPatternFieldsProps {
  draft: EventPatternDraft;
  errors: EventPatternErrors;
  onChange: (changes: Partial<EventPatternDraft>) => void;
  /** Loads the schema, then starts the conditions from it. */
  onSchemaChoose: (registryName: string, schemaName: string) => void;
}

/** Built without a capture. The "Use schema" method: conditions on the properties of a schema. */
export function SchemaPatternFields({
  draft,
  errors,
  onChange,
  onSchemaChoose,
}: SchemaPatternFieldsProps) {
  const registries = useRegistries();
  const schemas = useSchemas(draft.schemaRegistry);
  const schema = useSchema(draft.schemaRegistry, draft.schemaForPattern, undefined);
  const properties = schema.data ? schemaProperties(schema.data) : [];
  const propertyOptions = properties.map(({ path, type }) => ({
    value: path,
    label: path,
    labelTag: type,
  }));
  const schemaOptions = (schemas.data ?? []).map(({ name }) => nameOption(name));

  function changeConditions(schemaConditions: SchemaCondition[]): void {
    onChange({ schemaConditions, eventPattern: buildSchemaPattern(schemaConditions, properties) });
  }

  function updateCondition(index: number, changes: Partial<SchemaCondition>): void {
    changeConditions(
      draft.schemaConditions.map((condition, conditionIndex) =>
        conditionIndex === index ? { ...condition, ...changes } : condition,
      ),
    );
  }

  return (
    <SpaceBetween size="m">
      <FormField label="Schema registry">
        <Select
          selectedOption={draft.schemaRegistry ? nameOption(draft.schemaRegistry) : null}
          options={(registries.data ?? []).map(({ name }) => nameOption(name))}
          statusType={registries.isPending ? 'loading' : 'finished'}
          loadingText="Loading registries"
          placeholder="Choose a registry"
          onChange={({ detail }) =>
            onChange({
              schemaRegistry: detail.selectedOption.value ?? '',
              schemaForPattern: '',
              schemaConditions: [],
              eventPattern: EMPTY_PATTERN,
            })
          }
        />
      </FormField>
      <FormField label="Schema" errorText={errors.schemaForPattern}>
        <Select
          selectedOption={draft.schemaForPattern ? nameOption(draft.schemaForPattern) : null}
          options={schemaOptions}
          filteringType="auto"
          filteringPlaceholder="Find schema"
          virtualScroll
          disabled={!draft.schemaRegistry}
          statusType={schemas.isPending ? 'loading' : 'finished'}
          loadingText="Loading schemas"
          empty="No schemas"
          placeholder="Choose a schema"
          onChange={({ detail }) =>
            onSchemaChoose(draft.schemaRegistry, detail.selectedOption.value ?? '')
          }
        />
      </FormField>
      {draft.schemaForPattern !== '' && (
        <FormField
          label="Properties"
          description="The pattern matches events whose property has the value. Several values of one property are alternatives."
          stretch
        >
          <AttributeEditor
            items={draft.schemaConditions}
            addButtonText="Add property"
            removeButtonText="Remove"
            empty="No properties. The pattern needs at least one."
            onAddButtonClick={() =>
              changeConditions([...draft.schemaConditions, { property: '', value: '' }])
            }
            onRemoveButtonClick={({ detail }) =>
              changeConditions(
                draft.schemaConditions.filter((_condition, index) => index !== detail.itemIndex),
              )
            }
            definition={[
              {
                label: 'Property',
                control: ({ property }, index) => (
                  <Select
                    selectedOption={propertyOptions.find(({ value }) => value === property) ?? null}
                    options={propertyOptions}
                    filteringType="auto"
                    statusType={schema.isPending ? 'loading' : 'finished'}
                    placeholder="Choose a property"
                    ariaLabel={`Property ${index + 1}`}
                    onChange={({ detail }) =>
                      updateCondition(index, { property: detail.selectedOption.value ?? '' })
                    }
                  />
                ),
              },
              {
                label: 'Value',
                control: ({ value }, index) => (
                  <Input
                    value={value}
                    ariaLabel={`Value ${index + 1}`}
                    onChange={({ detail }) => updateCondition(index, { value: detail.value })}
                  />
                ),
              },
            ]}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
