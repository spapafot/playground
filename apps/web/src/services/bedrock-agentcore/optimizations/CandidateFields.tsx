import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ResourceSelectField } from '../components/ResourceSelectField';
import {
  useConfigurationBundles,
  useConfigurationBundleVersions,
  useTargets,
} from '../tools/tools-queries';
import { emptyCandidate } from './ab-test-form';
import { idOfArn } from './optimizations-format';
import type { AbTestCandidate } from './optimizations-types';

type BundleCandidate = Extract<AbTestCandidate, { type: 'BUNDLE' }>;

interface CandidateFieldsProps<Candidate = AbTestCandidate> {
  variant: 'Control' | 'Treatment';
  /** Empty until one is chosen. */
  gatewayId: string;
  value: Candidate;
  onChange: (candidate: AbTestCandidate) => void;
  errorText?: string | null;
}

function TargetField({
  variant,
  gatewayId,
  value,
  onChange,
  errorText,
}: Omit<CandidateFieldsProps, 'value'> & { value: string }) {
  return (
    <ResourceSelectField
      label={`${variant} target`}
      resourceLabel="targets"
      placeholder="Choose a target"
      query={useTargets(gatewayId, gatewayId !== '')}
      toOption={({ name, description }) => ({
        value: name,
        label: name,
        description: description ?? undefined,
      })}
      value={value}
      disabledReason={gatewayId ? undefined : 'Choose a gateway first.'}
      onChange={(targetName) => onChange({ type: 'TARGET', targetName })}
      errorText={errorText}
    />
  );
}

function BundleFields({
  variant,
  value: { bundleArn, versionId },
  onChange,
  errorText,
}: Omit<CandidateFieldsProps<BundleCandidate>, 'gatewayId'>) {
  const versions = useConfigurationBundleVersions(bundleArn ? idOfArn(bundleArn) : '');
  return (
    <SpaceBetween size="l">
      <ResourceSelectField
        label={`${variant} configuration bundle`}
        resourceLabel="configuration bundles"
        placeholder="Choose a configuration bundle"
        query={useConfigurationBundles()}
        toOption={({ id, arn, name }) => ({ value: arn, label: name, description: id })}
        value={bundleArn}
        storedLabel={idOfArn(bundleArn)}
        onChange={(arn) => onChange({ type: 'BUNDLE', bundleArn: arn, versionId: '' })}
        errorText={bundleArn ? undefined : errorText}
      />
      <ResourceSelectField
        label={`${variant} bundle version`}
        resourceLabel="versions"
        placeholder="Choose a version"
        query={versions}
        toOption={(version) => ({
          value: version.versionId,
          label: version.versionId,
          description: version.lineage.commitMessage ?? undefined,
        })}
        value={versionId}
        disabledReason={bundleArn ? undefined : 'Choose a configuration bundle first.'}
        onChange={(id) => onChange({ type: 'BUNDLE', bundleArn, versionId: id })}
        errorText={bundleArn ? errorText : undefined}
      />
    </SpaceBetween>
  );
}

/** Built without a capture: what one variant of an A/B test runs. */
export function CandidateFields({ value, onChange, ...props }: CandidateFieldsProps) {
  const { variant } = props;
  return (
    <SpaceBetween size="l">
      <Box variant="h3">{variant}</Box>
      <FormField label={`${variant} type`}>
        <RadioGroup
          ariaLabel={`${variant} type`}
          value={value.type}
          onChange={({ detail }) =>
            onChange(emptyCandidate(detail.value as AbTestCandidate['type']))
          }
          items={[
            { value: 'TARGET', label: 'Gateway target' },
            { value: 'BUNDLE', label: 'Configuration bundle' },
          ]}
        />
      </FormField>
      {value.type === 'TARGET' ? (
        <TargetField {...props} value={value.targetName} onChange={onChange} />
      ) : (
        <BundleFields {...props} value={value} onChange={onChange} />
      )}
    </SpaceBetween>
  );
}
