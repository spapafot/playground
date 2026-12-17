import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { RouterLink } from '../../../components/RouterLink';
import { lambdaPaths } from '../lambda-paths';
import type { Architecture } from '../lambda-types';
import { useCapacityProviders } from './capacity-providers-api';

interface CapacityProviderSelectProps {
  value: string;
  /** A function runs only on a capacity provider of its own architecture. */
  architecture: Architecture;
  onChange: (arn: string) => void;
  errorText?: string;
}

/** Picks the capacity provider a new function runs on. */
export function CapacityProviderSelect({
  value,
  architecture,
  onChange,
  errorText,
}: CapacityProviderSelectProps) {
  const providers = useCapacityProviders();
  const options = (providers.data ?? []).map((provider) => {
    const fits = provider.architecture === null || provider.architecture === architecture;
    return {
      value: provider.arn,
      label: provider.name,
      description: [provider.state, provider.architecture].filter(Boolean).join(', '),
      disabled: !fits,
      disabledReason: fits ? undefined : `This function uses ${architecture}.`,
    };
  });
  return (
    <FormField
      label="Capacity provider"
      description="Choose the capacity provider that runs the function."
      errorText={errorText}
      constraintText={
        <RouterLink href={lambdaPaths.createCapacityProvider}>
          Create a capacity provider
        </RouterLink>
      }
    >
      <Select
        selectedOption={options.find((option) => option.value === value) ?? null}
        options={options}
        placeholder="Choose a capacity provider"
        empty="No capacity providers"
        statusType={providers.isPending ? 'loading' : providers.isError ? 'error' : 'finished'}
        loadingText="Loading capacity providers"
        errorText="Capacity providers couldn't be loaded"
        ariaLabel="Capacity provider"
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
