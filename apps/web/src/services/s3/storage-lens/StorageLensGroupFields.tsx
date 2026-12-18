import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { SettingsSectionProps } from './DashboardSettingsFields';
import {
  GROUP_FILTER_LABELS,
  MAX_STORAGE_LENS_GROUPS,
  type GroupFilter,
} from './storage-lens-form';

function replaceAt(names: readonly string[], index: number, name: string): string[] {
  return names.map((item, position) => (position === index ? name : item));
}

/** The groups are typed by name because the emulator can't list Storage Lens groups. */
function GroupNamesEditor({ form, errors, onChange }: SettingsSectionProps) {
  const isInclude = form.groupFilter === 'include';
  return (
    <FormField
      label={isInclude ? 'Storage Lens groups to include' : 'Storage Lens groups to exclude'}
      description="Enter the name of each Storage Lens group of this account."
      errorText={errors.groupNames}
    >
      <AttributeEditor
        items={form.groupNames}
        definition={[
          {
            label: 'Storage Lens group name',
            control: (name, index) => (
              <Input
                ariaLabel={`Storage Lens group name ${index + 1}`}
                value={name}
                onChange={({ detail }) =>
                  onChange({ groupNames: replaceAt(form.groupNames, index, detail.value) })
                }
              />
            ),
          },
        ]}
        onAddButtonClick={() => onChange({ groupNames: [...form.groupNames, ''] })}
        onRemoveButtonClick={({ detail }) =>
          onChange({
            groupNames: form.groupNames.filter((_, position) => position !== detail.itemIndex),
          })
        }
        addButtonText="Add Storage Lens group"
        removeButtonText="Remove"
        empty="No Storage Lens groups"
        disableAddButton={form.groupNames.length >= MAX_STORAGE_LENS_GROUPS}
        additionalInfo={`You can add up to ${MAX_STORAGE_LENS_GROUPS} groups.`}
      />
    </FormField>
  );
}

export function StorageLensGroupFields(props: SettingsSectionProps) {
  const { form, onChange } = props;
  const isInclude = form.groupFilter === 'include';
  return (
    <SpaceBetween size="l">
      <FormField label="Storage Lens groups">
        <RadioGroup
          value={form.groupFilter}
          items={Object.entries(GROUP_FILTER_LABELS).map(([value, label]) => ({ value, label }))}
          onChange={({ detail }) => onChange({ groupFilter: detail.value as GroupFilter })}
        />
      </FormField>
      {isInclude && (
        <Checkbox
          checked={form.includesAllGroups}
          onChange={({ detail }) => onChange({ includesAllGroups: detail.checked })}
        >
          Include all Storage Lens groups in home Region in this account
        </Checkbox>
      )}
      {!(isInclude && form.includesAllGroups) && <GroupNamesEditor {...props} />}
    </SpaceBetween>
  );
}
