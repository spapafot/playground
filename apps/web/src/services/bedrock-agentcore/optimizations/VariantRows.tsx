import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import { type ReactNode, useState } from 'react';

import { formatDateTime } from '../../../utils/format';
import { ResourceSelectField } from '../components/ResourceSelectField';
import { toolsPaths } from '../tools/tools-paths';
import {
  useConfigurationBundles,
  useConfigurationBundleVersions,
  useTargets,
} from '../tools/tools-queries';
import type { BundleVersionSummary } from '../tools/tools-types';
import { ViewResourceButton } from './OpenResourceButtons';
import { idOfArn } from './optimizations-format';
import type { BundleReference } from './optimizations-types';

const TARGET_COLUMNS = [
  { colspan: { default: 12, s: 6 } },
  { colspan: { default: 12, s: 6 } },
] as const;
const BUNDLE_COLUMNS = [
  { colspan: { default: 12, s: 4 } },
  { colspan: { default: 6, s: 2 } },
  { colspan: { default: 6, s: 2 } },
  { colspan: { default: 12, s: 4 } },
] as const;
const NO_BRANCH = 'No branch';

export interface TrafficProps {
  traffic: string;
  onTrafficChange: (text: string) => void;
  trafficError?: string;
}

interface VariantRowProps extends TrafficProps {
  /** For example "Control target". It is also a part of the name of each field of the row. */
  label: string;
  description: ReactNode;
  errorText?: string | null;
}

function TrafficField({
  traffic,
  onTrafficChange,
  trafficError,
  viewButton,
}: TrafficProps & { viewButton: ReactNode }) {
  return (
    <FormField label="Traffic weight (%)" errorText={trafficError} secondaryControl={viewButton}>
      <Input
        value={traffic}
        inputMode="numeric"
        onChange={({ detail }) => onTrafficChange(detail.value)}
      />
    </FormField>
  );
}

interface TargetRowProps extends VariantRowProps {
  /** Empty until one is chosen. */
  gatewayId: string;
  targetName: string;
  onChange: (targetName: string) => void;
}

export function TargetRow({
  label,
  description,
  gatewayId,
  targetName,
  onChange,
  errorText,
  ...traffic
}: TargetRowProps) {
  const targets = useTargets(gatewayId, gatewayId !== '');
  const chosen = targets.data?.find(({ name }) => name === targetName);
  return (
    <FormField label={label} description={description} stretch>
      <Grid gridDefinition={[...TARGET_COLUMNS]}>
        <ResourceSelectField
          label="Target"
          resourceLabel="targets"
          placeholder="Choose target"
          query={targets}
          toOption={(target) => ({
            value: target.name,
            label: target.name,
            description: target.description ?? undefined,
          })}
          value={targetName}
          disabledReason={gatewayId ? undefined : 'Choose a gateway first.'}
          onChange={onChange}
          errorText={errorText}
        />
        <TrafficField
          {...traffic}
          viewButton={
            <ViewResourceButton
              resourceLabel={label.toLowerCase()}
              href={chosen ? toolsPaths.target(gatewayId, chosen.id) : null}
            />
          }
        />
      </Grid>
    </FormField>
  );
}

const branchOf = ({ lineage }: BundleVersionSummary) => lineage.branchName ?? NO_BRANCH;

interface BundleRowProps extends VariantRowProps {
  bundle: BundleReference;
  onChange: (bundle: BundleReference) => void;
}

export function BundleRow({
  label,
  description,
  bundle: { bundleArn, versionId },
  onChange,
  errorText,
  ...traffic
}: BundleRowProps) {
  const bundleId = bundleArn ? idOfArn(bundleArn) : '';
  const { data: versions, isPending, error, refetch } = useConfigurationBundleVersions(bundleId);
  const [chosenBranch, setChosenBranch] = useState('');
  const chosenVersion = versions?.find((version) => version.versionId === versionId);
  // The form keeps only the version, which says its branch when the user comes back to the step
  const branch = chosenVersion ? branchOf(chosenVersion) : chosenBranch;
  const branches = versions && [...new Set(versions.map(branchOf))];
  const versionsOfBranch = versions?.filter((version) => branchOf(version) === branch);
  const latestVersionId = versionsOfBranch?.[0]?.versionId;

  function chooseBranch(newBranch: string): void {
    setChosenBranch(newBranch);
    onChange({ bundleArn, versionId: '' });
  }

  return (
    <FormField label={label} description={description} stretch>
      <Grid gridDefinition={[...BUNDLE_COLUMNS]}>
        <ResourceSelectField
          label="Configuration bundle"
          resourceLabel="configuration bundles"
          placeholder="Choose configuration bundle"
          query={useConfigurationBundles()}
          toOption={({ id, arn, name }) => ({ value: arn, label: name, description: id })}
          value={bundleArn}
          storedLabel={bundleId}
          onChange={(arn) => {
            setChosenBranch('');
            onChange({ bundleArn: arn, versionId: '' });
          }}
          errorText={bundleArn ? undefined : errorText}
        />
        <ResourceSelectField
          label="Branch"
          resourceLabel="branches"
          placeholder="Choose branch"
          query={{ data: branches, isPending, error, refetch }}
          toOption={(name) => ({ value: name, label: name })}
          value={branch}
          isDisabled={!bundleArn}
          onChange={chooseBranch}
          errorText={bundleArn && !branch && errorText ? 'Choose a branch.' : undefined}
        />
        <ResourceSelectField
          label="Version"
          resourceLabel="versions"
          placeholder="Choose version"
          query={{ data: versionsOfBranch, isPending, error, refetch }}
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
          isDisabled={!branch}
          onChange={(id) => onChange({ bundleArn, versionId: id })}
          errorText={branch ? errorText : undefined}
        />
        <TrafficField
          {...traffic}
          viewButton={
            <ViewResourceButton
              resourceLabel={label.toLowerCase()}
              href={
                versionId
                  ? toolsPaths.bundleVersion(bundleId, versionId)
                  : bundleId
                    ? toolsPaths.bundle(bundleId)
                    : null
              }
            />
          }
        />
      </Grid>
    </FormField>
  );
}
