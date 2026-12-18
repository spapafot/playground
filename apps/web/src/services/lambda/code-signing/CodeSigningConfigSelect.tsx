import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { RouterLink } from '../../../components/RouterLink';
import { lambdaPaths } from '../lambda-paths';
import { useCodeSigningConfigs } from './code-signing-api';

interface CodeSigningConfigSelectProps {
  value: string;
  onChange: (arn: string) => void;
  errorText?: string;
}

/** Picks the code signing configuration of a function. */
export function CodeSigningConfigSelect({
  value,
  onChange,
  errorText,
}: CodeSigningConfigSelectProps) {
  const configs = useCodeSigningConfigs();
  const options = (configs.data ?? []).map((config) => ({
    value: config.arn,
    label: config.description ? `${config.id} (${config.description})` : config.id,
    description: `Signature validation policy: ${config.untrustedArtifactPolicy}`,
  }));
  return (
    <FormField
      label="Code signing configuration"
      description="Choose a code signing configuration. It names the signing profiles that you trust."
      errorText={errorText}
      constraintText={
        <RouterLink href={lambdaPaths.createCodeSigningConfig}>
          Create a code signing configuration
        </RouterLink>
      }
    >
      <Select
        selectedOption={options.find((option) => option.value === value) ?? null}
        options={options}
        placeholder="Choose a configuration"
        empty="No code signing configurations"
        statusType={configs.isPending ? 'loading' : configs.isError ? 'error' : 'finished'}
        loadingText="Loading code signing configurations"
        errorText="Code signing configurations couldn't be loaded"
        ariaLabel="Code signing configuration"
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
