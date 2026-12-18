import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { prefixCharactersLeft, type ScopeDraft } from './access-point-scope-form';
import { SCOPE_PERMISSIONS, type ScopePermission } from './access-points-types';

const PERMISSION_OPTIONS = SCOPE_PERMISSIONS.map((permission) => ({
  value: permission,
  label: permission,
}));

interface AccessPointScopeFieldsProps {
  value: ScopeDraft;
  onChange: (value: ScopeDraft) => void;
  /** Shown once the form was submitted. */
  errorText?: string;
}

export function AccessPointScopeFields({
  value,
  onChange,
  errorText,
}: AccessPointScopeFieldsProps) {
  function setPrefix(index: number, prefix: string): void {
    onChange({
      ...value,
      prefixes: value.prefixes.map((old, at) => (at === index ? prefix : old)),
    });
  }

  return (
    <SpaceBetween size="l">
      <RadioGroup
        ariaLabel="Access point scope"
        value={value.isLimited ? 'limited' : 'entire'}
        onChange={({ detail }) => onChange({ ...value, isLimited: detail.value === 'limited' })}
        items={[
          {
            value: 'entire',
            label: 'Apply access to the entire bucket',
            description: 'All prefixes in the directory bucket and all API operations.',
          },
          {
            value: 'limited',
            label: 'Limit the scope of this access point using prefixes or permissions',
          },
        ]}
      />
      {value.isLimited && (
        <SpaceBetween size="l">
          <FormField
            label="Prefixes"
            description="Use * as a wildcard, for example logs/*."
            errorText={errorText}
          >
            <AttributeEditor
              items={value.prefixes}
              addButtonText="Add prefix"
              removeButtonText="Remove"
              empty="No prefixes"
              onAddButtonClick={() => onChange({ ...value, prefixes: [...value.prefixes, ''] })}
              onRemoveButtonClick={({ detail }) =>
                onChange({
                  ...value,
                  prefixes: value.prefixes.filter((_, at) => at !== detail.itemIndex),
                })
              }
              additionalInfo={`${prefixCharactersLeft(value.prefixes)} characters remaining`}
              definition={[
                {
                  label: 'Prefix',
                  control: (prefix, index) => (
                    <Input
                      value={prefix}
                      ariaLabel={`Prefix ${index + 1}`}
                      onChange={({ detail }) => setPrefix(index, detail.value)}
                    />
                  ),
                },
              ]}
            />
          </FormField>
          <FormField
            label="Permissions"
            description="The API operations that the access point allows."
          >
            <Multiselect
              selectedOptions={PERMISSION_OPTIONS.filter((option) =>
                value.permissions.includes(option.value),
              )}
              options={PERMISSION_OPTIONS}
              placeholder="Choose data operations"
              ariaLabel="Permissions"
              onChange={({ detail }) =>
                onChange({
                  ...value,
                  permissions: detail.selectedOptions.map(
                    (option) => option.value as ScopePermission,
                  ),
                })
              }
            />
          </FormField>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
