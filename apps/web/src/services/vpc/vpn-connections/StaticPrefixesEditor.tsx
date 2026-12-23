import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';

import { MAX_STATIC_PREFIXES, validateStaticPrefixes } from './static-prefixes';

interface StaticPrefixesEditorProps {
  prefixes: readonly string[];
  showErrors: boolean;
  onChange: (prefixes: string[]) => void;
}

/** The networks behind the customer gateway, one CIDR block per row. */
export function StaticPrefixesEditor({
  prefixes,
  showErrors,
  onChange,
}: StaticPrefixesEditorProps) {
  const errors = showErrors ? validateStaticPrefixes(prefixes) : [];
  const isFull = prefixes.length >= MAX_STATIC_PREFIXES;
  return (
    <AttributeEditor
      items={prefixes.map((cidr) => ({ cidr }))}
      definition={[
        {
          label: 'Static IP prefixes',
          errorText: (_item, index) => errors[index],
          control: ({ cidr }, index) => (
            <Input
              value={cidr}
              placeholder="192.168.0.0/24"
              ariaLabel={`Static IP prefix ${index + 1}`}
              onChange={({ detail }) =>
                onChange(prefixes.map((prefix, item) => (item === index ? detail.value : prefix)))
              }
            />
          ),
        },
      ]}
      addButtonText="Add static route"
      disableAddButton={isFull}
      additionalInfo={isFull ? 'The connection has its maximum number of routes.' : undefined}
      removeButtonText="Remove"
      removeButtonAriaLabel={({ cidr }) => `Remove static route ${cidr}`}
      empty="No static routes."
      onAddButtonClick={() => onChange([...prefixes, ''])}
      onRemoveButtonClick={({ detail }) =>
        onChange(prefixes.filter((_prefix, index) => index !== detail.itemIndex))
      }
    />
  );
}
