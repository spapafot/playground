import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';

import { MAX_IDENTIFIERS, type ProviderFormErrors } from './identity-provider-form';

interface IdentifiersEditorProps {
  identifiers: string[];
  errors: ProviderFormErrors['identifiers'];
  onChange: (identifiers: string[]) => void;
}

/** IdpIdentifiers: email domains or other names apps use to pick the provider at sign-in. */
export function IdentifiersEditor({ identifiers, errors, onChange }: IdentifiersEditorProps) {
  return (
    <AttributeEditor<string>
      items={identifiers}
      definition={[
        {
          label: 'Identifier',
          control: (identifier, index) => (
            <Input
              value={identifier}
              placeholder="example.com"
              ariaLabel={`Identifier ${index + 1}`}
              invalid={Boolean(errors[index])}
              onChange={({ detail }) =>
                onChange(
                  identifiers.map((current, position) =>
                    position === index ? detail.value : current,
                  ),
                )
              }
            />
          ),
          errorText: (_identifier, index) => errors[index],
        },
      ]}
      addButtonText="Add identifier"
      removeButtonText="Remove"
      disableAddButton={identifiers.length >= MAX_IDENTIFIERS}
      empty="No identifiers"
      onAddButtonClick={() => onChange([...identifiers, ''])}
      onRemoveButtonClick={({ detail }) =>
        onChange(identifiers.filter((_identifier, index) => index !== detail.itemIndex))
      }
    />
  );
}
