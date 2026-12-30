import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ValueSelect } from '../components/ValueSelect';
import { type StatementDraft } from './statement-draft';
import { FALLBACK_OPTIONS, POSITION_OPTIONS } from './statement-options';

interface AddressHeaderFieldsProps {
  header: string;
  fallback: string;
  error: string | undefined;
  onChange: (changes: { header?: string; fallback?: string }) => void;
}

/** The header that holds the address of the client, and what happens without one. */
export function AddressHeaderFields({
  header,
  fallback,
  error,
  onChange,
}: AddressHeaderFieldsProps) {
  return (
    <SpaceBetween size="m">
      <FormField label="Header field name" errorText={error}>
        <Input value={header} onChange={({ detail }) => onChange({ header: detail.value })} />
      </FormField>
      <ValueSelect
        label="Fallback for missing IP address"
        description="What a request counts as when its header has no valid address."
        value={fallback}
        options={FALLBACK_OPTIONS}
        onChange={(value) => onChange({ fallback: value })}
      />
    </SpaceBetween>
  );
}

interface AddressSourceFieldsProps {
  draft: StatementDraft;
  headerError: string | undefined;
  onChange: (changes: Partial<StatementDraft>) => void;
}

/** Which address of a request a country, IP set or ASN statement looks at. */
export function AddressSourceFields({ draft, headerError, onChange }: AddressSourceFieldsProps) {
  return (
    <SpaceBetween size="m">
      <FormField label="Source IP address for origin">
        <RadioGroup
          value={draft.isAddressInHeader ? 'header' : 'source'}
          items={[
            {
              value: 'source',
              label: 'Source IP address',
              description: 'Origin server IP address (most reliable, direct request source).',
            },
            {
              value: 'header',
              label: 'IP address in header',
              description: 'Header IP address (may be inconsistent or modified).',
            },
          ]}
          onChange={({ detail }) => onChange({ isAddressInHeader: detail.value === 'header' })}
        />
      </FormField>
      {draft.isAddressInHeader && (
        <AddressHeaderFields
          header={draft.addressHeader}
          fallback={draft.addressFallback}
          error={headerError}
          onChange={({ header, fallback }) =>
            onChange({
              ...(header !== undefined && { addressHeader: header }),
              ...(fallback !== undefined && { addressFallback: fallback }),
            })
          }
        />
      )}
      {draft.isAddressInHeader && draft.inspect === 'ip' && (
        <ValueSelect
          label="Position inside header"
          value={draft.addressPosition}
          options={POSITION_OPTIONS}
          onChange={(addressPosition) => onChange({ addressPosition })}
        />
      )}
      {draft.isAddressInHeader && draft.inspect === 'geo' && (
        <Alert type="info">
          The emulator knows no country for an address in a header, so this statement matches
          nothing locally.
        </Alert>
      )}
    </SpaceBetween>
  );
}
