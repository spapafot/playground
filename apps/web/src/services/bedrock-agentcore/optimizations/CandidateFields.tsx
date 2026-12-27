import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { formatDateTime } from '../../../utils/format';
import { ResourceSelectField } from '../components/ResourceSelectField';
import {
  useConfigurationBundles,
  useConfigurationBundleVersions,
  useTargets,
} from '../tools/tools-queries';
import { isTargetMissing, withCandidateType } from './ab-test-form';
import { CANDIDATE_TYPES, idOfArn } from './optimizations-format';
import type { AbTestCandidate, BundleReference } from './optimizations-types';

type CandidateType = AbTestCandidate['type'];

interface FieldProps<Value> {
  variant: 'Control' | 'Treatment';
  value: Value;
  onChange: (value: Value) => void;
  errorText?: string | null;
}

interface CandidateFieldsProps extends FieldProps<AbTestCandidate> {
  /** Empty until one is chosen. */
  gatewayId: string;
  /** On the edit form. */
  stored?: AbTestCandidate;
}

function TargetField({
  variant,
  gatewayId,
  value,
  onChange,
  errorText,
}: FieldProps<string> & { gatewayId: string }) {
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
      onChange={onChange}
      errorText={errorText}
    />
  );
}

function BundleFields({
  variant,
  value: { bundleArn, versionId },
  onChange,
  errorText,
}: FieldProps<BundleReference>) {
  const versions = useConfigurationBundleVersions(bundleArn ? idOfArn(bundleArn) : '');
  const latestVersionId = versions.data?.[0]?.versionId;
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
        onChange={(arn) => onChange({ bundleArn: arn, versionId: '' })}
        errorText={bundleArn ? undefined : errorText}
      />
      <ResourceSelectField
        label={`${variant} bundle version`}
        resourceLabel="versions"
        placeholder="Choose a version"
        query={versions}
        toOption={(version) => ({
          value: version.versionId,
          label:
            version.versionId === latestVersionId
              ? `${version.versionId} (latest)`
              : version.versionId,
          description: [formatDateTime(version.versionCreatedAt), version.lineage.commitMessage]
            .filter(Boolean)
            .join(' - '),
        })}
        value={versionId}
        disabledReason={bundleArn ? undefined : 'Choose a configuration bundle first.'}
        onChange={(id) => onChange({ bundleArn, versionId: id })}
        errorText={bundleArn ? errorText : undefined}
      />
    </SpaceBetween>
  );
}

/** Built without a capture: what one variant of an A/B test runs. */
export function CandidateFields({
  variant,
  gatewayId,
  value,
  stored,
  onChange,
  errorText,
}: CandidateFieldsProps) {
  // Only for a test that was made with both, as the documentation names one or the other
  const hasBoth = [value.type, stored?.type].includes('TARGET_AND_BUNDLE');
  const types: CandidateType[] = [
    'TARGET',
    'BUNDLE',
    ...(hasBoth ? ['TARGET_AND_BUNDLE' as const] : []),
  ];
  const isTargetError = isTargetMissing(value);
  return (
    <SpaceBetween size="l">
      <Box variant="h3">{variant}</Box>
      <FormField label={`${variant} type`}>
        <RadioGroup
          ariaLabel={`${variant} type`}
          value={value.type}
          onChange={({ detail }) =>
            onChange(withCandidateType(detail.value as CandidateType, stored))
          }
          items={types.map((type) => ({ value: type, label: CANDIDATE_TYPES[type] }))}
        />
      </FormField>
      {value.type !== 'BUNDLE' && (
        <TargetField
          variant={variant}
          gatewayId={gatewayId}
          value={value.targetName}
          onChange={(targetName) => onChange({ ...value, targetName })}
          errorText={isTargetError ? errorText : undefined}
        />
      )}
      {value.type !== 'TARGET' && (
        <BundleFields
          variant={variant}
          value={value}
          onChange={(bundle) => onChange({ ...value, ...bundle })}
          errorText={isTargetError ? undefined : errorText}
        />
      )}
    </SpaceBetween>
  );
}
