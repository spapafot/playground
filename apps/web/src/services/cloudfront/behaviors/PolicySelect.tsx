import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { usePolicyOptions } from '../cloudfront-queries';
import type { PolicyOption, PolicyOptions } from '../cloudfront-types';

const NO_POLICY = { value: '', label: 'None' };
const MANAGED_PREFIX = 'Managed-';

interface PolicySelectProps {
  kind: keyof PolicyOptions;
  label: string;
  isOptional?: boolean;
  description: string;
  placeholder: string;
  policyId: string | null;
  error?: string;
  onChange: (policyId: string | null) => void;
}

function toOption({ id, name, description }: PolicyOption) {
  return { value: id, label: policyLabel(name), description: description ?? undefined };
}

/** The console's forms show the managed policies without their prefix, its table with it. */
function policyLabel(name: string): string {
  return name.startsWith(MANAGED_PREFIX) ? name.slice(MANAGED_PREFIX.length) : name;
}

/** The name of a policy, or its ID while the names aren't there. */
export function usePolicyName({ keepsPrefix = false } = {}): (
  kind: keyof PolicyOptions,
  id: string | null,
) => string | null {
  const { data } = usePolicyOptions();
  return (kind, id) => {
    const policy = data?.[kind].find((option) => option.id === id);
    if (!policy) return id;
    return keepsPrefix ? policy.name : policyLabel(policy.name);
  };
}

export function PolicySelect({
  kind,
  label,
  isOptional = false,
  description,
  placeholder,
  policyId,
  error,
  onChange,
}: PolicySelectProps) {
  const query = usePolicyOptions();
  const policies = query.data?.[kind] ?? [];
  const groups = [
    { label: 'Managed', options: policies.filter((policy) => policy.isManaged).map(toOption) },
    { label: 'Custom', options: policies.filter((policy) => !policy.isManaged).map(toOption) },
  ].filter((group) => group.options.length > 0);
  const selected = groups
    .flatMap((group) => group.options)
    .find((option) => option.value === policyId);

  return (
    <FormField
      label={
        isOptional ? (
          <span>
            {label} - <i>optional</i>
          </span>
        ) : (
          label
        )
      }
      description={description}
      errorText={error}
      stretch
    >
      <Select
        // A policy that another client made can be missing while the list loads
        selectedOption={selected ?? (policyId ? { value: policyId } : null)}
        options={isOptional ? [NO_POLICY, ...groups] : groups}
        placeholder={placeholder}
        ariaLabel={label}
        filteringType="auto"
        triggerVariant="option"
        statusType={query.isPending ? 'loading' : query.isError ? 'error' : 'finished'}
        loadingText="Loading policies"
        errorText="The policies could not be loaded."
        recoveryText="Retry"
        onLoadItems={() => query.isError && void query.refetch()}
        empty="No policies"
        onChange={({ detail }) => onChange(detail.selectedOption.value || null)}
      />
    </FormField>
  );
}
