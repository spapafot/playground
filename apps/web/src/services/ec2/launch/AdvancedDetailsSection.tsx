import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FileInput from '@cloudscape-design/components/file-input';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import type { SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { ec2Paths } from '../ec2-paths';
import { useInstanceProfiles } from '../instances/instances-queries';
import { usePlacementGroups } from '../placement-groups/placement-groups-queries';
import type { Switch } from './launch-draft';
import {
  booleanValue,
  ChoiceField,
  ENABLE_OPTIONS,
  placeholderOf,
  toBoolean,
  type LaunchSectionProps,
} from './launch-fields';

const USER_DATA_ROWS = 6;
const NOT_APPLICABLE_FOR_AUTO_SCALING = 'Not applicable for EC2 Auto Scaling';
const NOT_APPLICABLE_FOR_HIBERNATE = 'Not applicable for Amazon EC2 Auto Scaling.';
const HIBERNATION_ENCRYPTS = 'To enable hibernation, the root volume is encrypted.';
const V2_NOTE =
  'For V2 requests, you must include a session token in all instance metadata requests. Applications or agents that use V1 for instance metadata access will break.';

const SHUTDOWN_OPTIONS: SelectProps.Option[] = [
  { value: 'stop', label: 'Stop' },
  { value: 'terminate', label: 'Terminate' },
];
const TENANCY_OPTIONS: SelectProps.Option[] = [
  { value: 'default', label: 'Shared - Run a shared hardware instance' },
  { value: 'dedicated', label: 'Dedicated - Run a dedicated instance' },
];
const ACCESSIBLE_OPTIONS: SelectProps.Option[] = [
  { value: 'enabled', label: 'Enabled' },
  { value: 'disabled', label: 'Disabled' },
];
const METADATA_VERSION_OPTIONS: SelectProps.Option[] = [
  { value: 'optional', label: 'V1 and V2 (token optional)' },
  { value: 'required', label: 'V2 only (token required)' },
];
const METADATA_TAGS_OPTIONS: SelectProps.Option[] = [
  { value: 'enabled', label: 'Enable' },
  { value: 'disabled', label: 'Disable' },
];

interface AdvancedDetailsSectionProps extends LaunchSectionProps {
  autoScalingGuidance?: boolean;
}

/** "Advanced details", collapsed: only the fields the emulator honours. */
export function AdvancedDetailsSection({
  mode,
  draft,
  onChange,
  errors,
  autoScalingGuidance = false,
}: AdvancedDetailsSectionProps) {
  const instanceProfiles = useInstanceProfiles();
  const placementGroups = usePlacementGroups();
  const [files, setFiles] = useState<File[]>([]);
  const profileOptions = (instanceProfiles.data ?? []).map((profile) => ({
    value: profile.arn,
    label: profile.instanceProfileName,
    description: profile.roleNames.join(', ') || undefined,
  }));
  const placementOptions = (placementGroups.data ?? []).map((group) => ({
    value: group.groupName,
    label: group.groupName,
    tags: group.strategy ? [group.strategy] : undefined,
  }));

  async function chooseFile(chosen: File[]): Promise<void> {
    setFiles(chosen);
    const [file] = chosen;
    if (file) onChange({ userData: await file.text() });
  }

  function setHibernation(value: string | null): void {
    const hibernation = toBoolean(value);
    // Hibernation needs an encrypted root volume; the console turns encryption on itself
    const rootVolume =
      hibernation && draft.rootVolume ? { ...draft.rootVolume, encrypted: true } : draft.rootVolume;
    onChange({ hibernation, rootVolume });
  }

  return (
    <ExpandableSection
      variant="container"
      headerText="Advanced details"
      headerInfo={<InfoLink topic="Advanced details" />}
    >
      <SpaceBetween size="l">
        <ChoiceField
          mode={mode}
          label="IAM instance profile"
          controlId="launch-iam-profile"
          value={draft.iamInstanceProfileArn}
          options={profileOptions}
          onChange={(iamInstanceProfileArn) => onChange({ iamInstanceProfileArn })}
          secondaryControl={
            <Button
              iconName="refresh"
              ariaLabel="Refresh IAM instance profile"
              formAction="none"
              onClick={() => void instanceProfiles.refetch()}
            />
          }
        />
        <ChoiceField
          mode={mode}
          label="Shutdown behavior"
          controlId="launch-shutdown"
          value={draft.shutdownBehavior}
          options={SHUTDOWN_OPTIONS}
          constraintText={autoScalingGuidance ? NOT_APPLICABLE_FOR_AUTO_SCALING : undefined}
          onChange={(value) =>
            onChange({ shutdownBehavior: value as typeof draft.shutdownBehavior })
          }
        />
        <ChoiceField
          mode={mode}
          label="Stop - Hibernate behavior"
          controlId="launch-hibernate"
          value={booleanValue(draft.hibernation)}
          options={ENABLE_OPTIONS}
          constraintText={
            draft.hibernation
              ? HIBERNATION_ENCRYPTS
              : autoScalingGuidance
                ? NOT_APPLICABLE_FOR_HIBERNATE
                : undefined
          }
          onChange={setHibernation}
        />
        <ChoiceField
          mode={mode}
          label="Termination protection"
          controlId="launch-termination-protection"
          value={booleanValue(draft.terminationProtection)}
          options={ENABLE_OPTIONS}
          onChange={(value) => onChange({ terminationProtection: toBoolean(value) })}
        />
        <ChoiceField
          mode={mode}
          label="Detailed CloudWatch monitoring"
          controlId="launch-monitoring"
          value={booleanValue(draft.monitoring)}
          options={ENABLE_OPTIONS}
          onChange={(value) => onChange({ monitoring: toBoolean(value) })}
        />
        <ChoiceField
          mode={mode}
          label="Placement group"
          controlId="launch-placement-group"
          value={draft.placementGroupName}
          options={placementOptions}
          onChange={(placementGroupName) => onChange({ placementGroupName })}
          secondaryControl={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <Button
                iconName="refresh"
                ariaLabel="Refresh Placement group"
                formAction="none"
                onClick={() => void placementGroups.refetch()}
              />
              <Link href={ec2Paths.createPlacementGroup} external>
                Create new placement group
              </Link>
            </SpaceBetween>
          }
        />
        <ChoiceField
          mode={mode}
          label="Tenancy"
          controlId="launch-tenancy"
          value={draft.tenancy}
          options={TENANCY_OPTIONS}
          onChange={(value) => onChange({ tenancy: value as typeof draft.tenancy })}
        />
        <ChoiceField
          mode={mode}
          label="Metadata accessible"
          controlId="launch-metadata-accessible"
          value={draft.metadataAccessible}
          options={ACCESSIBLE_OPTIONS}
          onChange={(value) => onChange({ metadataAccessible: value as Switch | null })}
        />
        <ChoiceField
          mode={mode}
          label="Metadata version"
          controlId="launch-metadata-version"
          value={draft.metadataVersion}
          options={METADATA_VERSION_OPTIONS}
          constraintText={draft.metadataVersion === 'required' ? V2_NOTE : undefined}
          onChange={(value) => onChange({ metadataVersion: value as typeof draft.metadataVersion })}
        />
        <FormField
          label="Metadata response hop limit"
          info={<InfoLink topic="Metadata response hop limit" />}
          controlId="launch-hop-limit"
          errorText={errors.metadataHopLimit}
        >
          <Input
            controlId="launch-hop-limit"
            type="number"
            inputMode="numeric"
            placeholder={placeholderOf(mode)}
            value={draft.metadataHopLimit}
            invalid={Boolean(errors.metadataHopLimit)}
            onChange={({ detail }) => onChange({ metadataHopLimit: detail.value })}
          />
        </FormField>
        <ChoiceField
          mode={mode}
          label="Allow tags in metadata"
          controlId="launch-metadata-tags"
          value={draft.metadataTags}
          options={METADATA_TAGS_OPTIONS}
          onChange={(value) => onChange({ metadataTags: value as Switch | null })}
        />
        <FormField
          label={
            <>
              User data - <i>optional</i>
            </>
          }
          info={<InfoLink topic="User data" />}
          description="Upload a file with your user data or enter it in the field."
          controlId="launch-user-data"
          errorText={errors.userData}
          stretch
        >
          <SpaceBetween size="xs">
            <FileInput
              value={files}
              ariaLabel="User data file upload button"
              onChange={({ detail }) => void chooseFile(detail.value)}
            >
              Choose file
            </FileInput>
            <Textarea
              controlId="launch-user-data"
              value={draft.userData}
              rows={USER_DATA_ROWS}
              spellcheck={false}
              invalid={Boolean(errors.userData)}
              onChange={({ detail }) => onChange({ userData: detail.value })}
            />
            <Checkbox
              checked={draft.userDataEncoded}
              onChange={({ detail }) => onChange({ userDataEncoded: detail.checked })}
            >
              User data has already been base64 encoded
            </Checkbox>
          </SpaceBetween>
        </FormField>
      </SpaceBetween>
    </ExpandableSection>
  );
}
