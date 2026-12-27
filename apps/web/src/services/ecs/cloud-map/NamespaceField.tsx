import Autosuggest from '@cloudscape-design/components/autosuggest';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId, type ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { useNamespaces } from './cloud-map-queries';

const FIELD_MIN_WIDTH_PX = 420;
const TYPE_LABELS: Readonly<Record<string, string>> = {
  HTTP: 'API calls',
  DNS_PRIVATE: 'API calls and DNS queries in VPCs',
  DNS_PUBLIC: 'API calls and public DNS queries',
};

interface NamespaceFieldProps {
  label: ReactNode;
  ariaLabel: string;
  description: string;
  value: string;
  errorText?: string;
  /** Leaves the namespaces of this type out of the list. */
  excludedType?: string;
  onChange: (namespace: string) => void;
}

/**
 * The console's namespace picker: an existing Cloud Map namespace or a typed name. A name nobody
 * has yet is made on submit, because Playground has no Cloud Map pages to make one on.
 */
export function NamespaceField({
  label,
  ariaLabel,
  description,
  value,
  errorText,
  excludedType,
  onChange,
}: NamespaceFieldProps) {
  const controlId = useId();
  const namespaces = useNamespaces();
  const reference = value.trim();
  const isUnknown =
    reference !== '' &&
    namespaces.data !== undefined &&
    !namespaces.data.some(({ name, arn }) => name === reference || arn === reference);
  // Only a name can be made: an ARN is that of a namespace that was deleted
  const unknownText = reference.startsWith('arn:')
    ? 'This namespace no longer exists. Choose another one.'
    : 'This namespace does not exist yet. It will be created.';

  return (
    <FormField
      label={label}
      description={description}
      info={<InfoLink topic={ariaLabel} />}
      constraintText={isUnknown ? unknownText : undefined}
      errorText={errorText}
      controlId={controlId}
    >
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <div style={{ minWidth: FIELD_MIN_WIDTH_PX }}>
          <Autosuggest
            controlId={controlId}
            value={value}
            options={(namespaces.data ?? [])
              .filter(({ type }) => type !== excludedType)
              .map(({ name, type }) => ({
                value: name,
                description: TYPE_LABELS[type] ?? type,
              }))}
            placeholder="Select a namespace"
            clearAriaLabel="Clear namespace"
            enteredTextLabel={(text) => `Use: "${text}"`}
            empty="No namespaces"
            statusType={namespaces.isPending ? 'loading' : namespaces.error ? 'error' : 'finished'}
            loadingText="Loading namespaces"
            errorText="The namespaces could not be loaded."
            onChange={({ detail }) => onChange(detail.value)}
          />
        </div>
        <Button
          iconName="refresh"
          ariaLabel="Refresh namespaces"
          formAction="none"
          onClick={() => void namespaces.refetch()}
        />
      </SpaceBetween>
    </FormField>
  );
}
