import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  FILTER_KIND_LABELS,
  OPERATOR_LABELS,
  toggleKind,
  type FilterKind,
  type GroupFilterFormErrors,
  type GroupFilterFormValues,
  type RowErrors,
} from './group-filter-form';
import type { GroupOperator } from './storage-lens-groups-types';

interface GroupFilterFieldsProps {
  form: GroupFilterFormValues;
  /** Empty until the form was submitted. */
  errors: GroupFilterFormErrors;
  onChange: (update: Partial<GroupFilterFormValues>) => void;
}

function replaceAt<Item>(items: readonly Item[], index: number, item: Item): Item[] {
  return items.map((current, position) => (position === index ? item : current));
}

function removeAt<Item>(items: readonly Item[], index: number): Item[] {
  return items.filter((_, position) => position !== index);
}

function TextListEditor({
  label,
  items,
  errors,
  onChange,
}: {
  label: 'Prefix' | 'Suffix';
  items: string[];
  errors?: RowErrors;
  onChange: (items: string[]) => void;
}) {
  return (
    <FormField label={FILTER_KIND_LABELS[label === 'Prefix' ? 'prefixes' : 'suffixes']}>
      <AttributeEditor
        items={items}
        definition={[
          {
            label,
            errorText: (_, index) => errors?.[index],
            control: (item, index) => (
              <Input
                ariaLabel={`${label} ${index + 1}`}
                value={item}
                onChange={({ detail }) => onChange(replaceAt(items, index, detail.value))}
              />
            ),
          },
        ]}
        onAddButtonClick={() => onChange([...items, ''])}
        onRemoveButtonClick={({ detail }) => onChange(removeAt(items, detail.itemIndex))}
        addButtonText={`Add ${label.toLowerCase()}`}
        removeButtonText="Remove"
        empty={`No ${label.toLowerCase()}es`}
      />
    </FormField>
  );
}

function TagFilterEditor({ form, errors, onChange }: GroupFilterFieldsProps) {
  const { tags } = form;
  return (
    <FormField label="Object tags">
      <AttributeEditor
        items={tags}
        definition={[
          {
            label: 'Key',
            errorText: (_, index) => errors.tags?.[index],
            control: (tag, index) => (
              <Input
                ariaLabel={`Tag key ${index + 1}`}
                value={tag.key}
                onChange={({ detail }) =>
                  onChange({ tags: replaceAt(tags, index, { ...tag, key: detail.value }) })
                }
              />
            ),
          },
          {
            label: 'Value',
            control: (tag, index) => (
              <Input
                ariaLabel={`Tag value ${index + 1}`}
                value={tag.value}
                onChange={({ detail }) =>
                  onChange({ tags: replaceAt(tags, index, { ...tag, value: detail.value }) })
                }
              />
            ),
          },
        ]}
        onAddButtonClick={() => onChange({ tags: [...tags, { key: '', value: '' }] })}
        onRemoveButtonClick={({ detail }) => onChange({ tags: removeAt(tags, detail.itemIndex) })}
        addButtonText="Add tag"
        removeButtonText="Remove"
        empty="No tags"
      />
    </FormField>
  );
}

function RangeFields({
  label,
  unit,
  min,
  max,
  errorText,
  onChange,
}: {
  label: string;
  unit: string;
  min: string;
  max: string;
  errorText?: string;
  onChange: (range: { min: string; max: string }) => void;
}) {
  return (
    <FormField
      label={label}
      description={`In ${unit}. Leave one end empty for an open range.`}
      errorText={errorText}
    >
      <ColumnLayout columns={2}>
        <FormField label={`Minimum ${label.toLowerCase()}`}>
          <Input
            type="number"
            value={min}
            onChange={({ detail }) => onChange({ min: detail.value, max })}
          />
        </FormField>
        <FormField label={`Maximum ${label.toLowerCase()}`}>
          <Input
            type="number"
            value={max}
            onChange={({ detail }) => onChange({ min, max: detail.value })}
          />
        </FormField>
      </ColumnLayout>
    </FormField>
  );
}

/** The console's "Scope" section: the filters of a Storage Lens group. */
export function GroupFilterFields(props: GroupFilterFieldsProps) {
  const { form, errors, onChange } = props;
  const has = (kind: FilterKind) => form.kinds.includes(kind);
  return (
    <Container header={<Header variant="h2">Scope</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Filters"
          description="The objects that the group matches. Choose several to combine them."
          errorText={errors.kinds}
        >
          <SpaceBetween size="xs" direction="horizontal">
            {(Object.keys(FILTER_KIND_LABELS) as FilterKind[]).map((kind) => (
              <Checkbox
                key={kind}
                checked={has(kind)}
                onChange={({ detail }) =>
                  onChange({ kinds: toggleKind(form.kinds, kind, detail.checked) })
                }
              >
                {FILTER_KIND_LABELS[kind]}
              </Checkbox>
            ))}
          </SpaceBetween>
        </FormField>
        {form.kinds.length > 1 && (
          <FormField label="Logical operator">
            <RadioGroup
              value={form.operator}
              items={Object.entries(OPERATOR_LABELS).map(([value, label]) => ({ value, label }))}
              onChange={({ detail }) => onChange({ operator: detail.value as GroupOperator })}
            />
          </FormField>
        )}
        {has('prefixes') && (
          <TextListEditor
            label="Prefix"
            items={form.prefixes}
            errors={errors.prefixes}
            onChange={(prefixes) => onChange({ prefixes })}
          />
        )}
        {has('suffixes') && (
          <TextListEditor
            label="Suffix"
            items={form.suffixes}
            errors={errors.suffixes}
            onChange={(suffixes) => onChange({ suffixes })}
          />
        )}
        {has('tags') && <TagFilterEditor {...props} />}
        {has('age') && (
          <RangeFields
            label="Object age"
            unit="days"
            min={form.minAge}
            max={form.maxAge}
            errorText={errors.age}
            onChange={({ min, max }) => onChange({ minAge: min, maxAge: max })}
          />
        )}
        {has('size') && (
          <RangeFields
            label="Object size"
            unit="bytes"
            min={form.minSize}
            max={form.maxSize}
            errorText={errors.size}
            onChange={({ min, max }) => onChange({ minSize: min, maxSize: max })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
