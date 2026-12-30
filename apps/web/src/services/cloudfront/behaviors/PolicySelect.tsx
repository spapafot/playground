import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { cloudFrontPaths } from '../cloudfront-paths';
import { usePolicyOptions } from '../cloudfront-queries';
import type { PolicyKind, PolicyOption, PolicyOptions } from '../cloudfront-types';
import { POLICY_KINDS, policyLabel } from '../policies/policy-kinds';

const NO_POLICY = { value: '', label: 'None' };

interface PolicySelectProps {
  kind: PolicyKind;
  label: string;
  isOptional?: boolean;
  description: string;
  placeholder: string;
  policyId: string | null;
  error?: string;
  onChange: (policyId: string | null) => void;
}

function toOption({ id, name, description, isManaged }: PolicyOption) {
  return { value: id, label: policyLabel(name, isManaged), description: description ?? undefined };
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
    return keepsPrefix ? policy.name : policyLabel(policy.name, policy.isManaged);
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
  const info = POLICY_KINDS[kind];
  const policies = query.data?.[info.many] ?? [];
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
      secondaryControl={
        <Button
          iconName="refresh"
          formAction="none"
          ariaLabel={`Refresh the list for ${info.label}`}
          loading={query.isFetching && !query.isPending}
          onClick={() => void query.refetch()}
        />
      }
    >
      <SpaceBetween size="xxs">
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
        <SpaceBetween direction="horizontal" size="m">
          <Link external href={cloudFrontPaths.createPolicy(kind)}>
            Create {info.label}
          </Link>
          {policyId && (
            <Link
              external
              href={cloudFrontPaths.policy(kind, policyId)}
              ariaLabel={`View ${info.label}`}
            >
              View policy
            </Link>
          )}
        </SpaceBetween>
      </SpaceBetween>
    </FormField>
  );
}
