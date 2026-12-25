import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { TagsEditor } from '../../../components/TagsEditor';
import { validateTags } from '../../../utils/tags';
import { getObjectFilterError, type ObjectFilterDraft } from './object-filter';

const SCOPE_FILTER = 'filter';
const SCOPE_ALL = 'all';

interface ObjectFilterFieldsProps {
  /** The field's label, for example "Choose a configuration scope". */
  label: string;
  /** Names a condition that the form can't change. */
  description?: string;
  /** What is limited, for example "configuration" or "rule". */
  itemLabel: string;
  value: ObjectFilterDraft;
  onChange: (value: ObjectFilterDraft) => void;
  showErrors: boolean;
  /** Conditions only this kind of configuration knows, shown below the tags. */
  otherFields?: ReactNode;
  hasOtherCondition?: boolean;
}

/** "Limit the scope ... using one or more filters", with the prefix and the object tags. */
export function ObjectFilterFields({
  label,
  description,
  itemLabel,
  value,
  onChange,
  showErrors,
  otherFields,
  hasOtherCondition = false,
}: ObjectFilterFieldsProps) {
  const tagErrors = validateTags(value.tags);
  // A tag row shows its own error, so the scope doesn't repeat it
  const hasTagErrors = tagErrors.some((error) => error !== null);
  const filterError = hasTagErrors ? null : getObjectFilterError(value, hasOtherCondition);
  const errorText = showErrors ? (filterError ?? undefined) : undefined;
  return (
    <SpaceBetween size="l">
      <FormField label={label} description={description} errorText={errorText}>
        <RadioGroup
          value={value.appliesToAll ? SCOPE_ALL : SCOPE_FILTER}
          ariaLabel={label}
          items={[
            {
              value: SCOPE_FILTER,
              label: `Limit the scope of this ${itemLabel} using one or more filters`,
            },
            { value: SCOPE_ALL, label: `Apply to all objects in the bucket` },
          ]}
          onChange={({ detail }) =>
            onChange({ ...value, appliesToAll: detail.value === SCOPE_ALL })
          }
        />
      </FormField>
      {!value.appliesToAll && (
        <SpaceBetween size="l">
          <FormField
            label="Prefix"
            description={`Add a filter to limit the scope of this ${itemLabel} to a single prefix.`}
            constraintText="Don't include the bucket name in the prefix."
          >
            <Input
              value={value.prefix}
              placeholder="Enter prefix"
              onChange={({ detail }) => onChange({ ...value, prefix: detail.value })}
            />
          </FormField>
          <FormField
            label="Object tags"
            description={
              `You can limit the scope of this ${itemLabel} to the key-value pairs added ` +
              'below.'
            }
            stretch
          >
            <TagsEditor
              tags={value.tags}
              keyErrors={showErrors ? tagErrors : undefined}
              empty="No tags to filter by."
              addButtonText="Add tag"
              additionalInfo={() => ''}
              onChange={(tags) => onChange({ ...value, tags })}
            />
          </FormField>
          {otherFields}
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
