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
import { hasCapacityBlocks } from '../capacity-reservations/capacity-reservation-rules';
import { HOST_TENANCY } from '../dedicated-hosts/dedicated-host-rules';
import { ec2Paths } from '../ec2-paths';
import { BANDWIDTH_OPTIONS } from '../instances/actions/NetworkSettingModals';
import { useInstanceProfiles } from '../instances/instances-queries';
import { usePlacementGroups } from '../placement-groups/placement-groups-queries';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { CapacityReservationFields } from './CapacityReservationFields';
import { CpuOptionsFields } from './CpuOptionsFields';
import { purchasingOptionOf } from './launch-advanced';
import type { Switch } from '../launch-templates/launch-templates-types';
import {
  booleanValue,
  ChoiceField,
  ENABLE_OPTIONS,
  placeholderOf,
  toBoolean,
  type LaunchSectionProps,
} from './launch-fields';
import { PurchasingOptionField } from './PurchasingOptionField';
import { TenancyFields } from './TenancyFields';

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
const ACCESSIBLE_OPTIONS: SelectProps.Option[] = [
  { value: 'enabled', label: 'Enabled' },
  { value: 'disabled', label: 'Disabled' },
];
const METADATA_VERSION_OPTIONS: SelectProps.Option[] = [
  { value: 'optional', label: 'V1 and V2 (token optional)' },
  { value: 'required', label: 'V2 only (token required)' },
];
const SWITCH_OPTIONS: SelectProps.Option[] = [
  { value: 'enabled', label: 'Enable' },
  { value: 'disabled', label: 'Disable' },
];

const HOSTNAME_TYPE_OPTIONS: SelectProps.Option[] = [
  { value: 'ip-name', label: 'IP name' },
  { value: 'resource-name', label: 'Resource name' },
];
const AUTO_RECOVERY_OPTIONS: SelectProps.Option[] = [
  { value: 'default', label: 'Default' },
  { value: 'disabled', label: 'Disabled' },
];
const CREDIT_OPTIONS: SelectProps.Option[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'unlimited', label: 'Unlimited' },
];

interface AdvancedDetailsSectionProps extends LaunchSectionProps {
  /** The chosen type; undefined while none is chosen or the types are loading. */
  instanceType: InstanceTypeSummary | undefined;
  /** The platform of the chosen AMI, such as Linux/UNIX; null while none is chosen. */
  platform: string | null;
  autoScalingGuidance?: boolean;
}

/**
 * The state of a field that needs support from the instance type: without a type every value is
 * possible, because a template can leave the type to the launch.
 */
function supportProps(label: string, isSupported: boolean | undefined) {
  return isSupported === false
    ? {
        disabled: true,
        constraintText: `${label} is not supported with the selected instance type.`,
      }
    : {};
}

/** "Advanced details", collapsed: only the fields the emulator honours. */
export function AdvancedDetailsSection({
  mode,
  draft,
  onChange,
  errors,
  instanceType,
  platform,
  autoScalingGuidance = false,
}: AdvancedDetailsSectionProps) {
  const support = instanceType?.launchSupport;
  const ebsSupport = instanceType?.details.ebsOptimizationSupport;
  const isEbsOptimizedByDefault = ebsSupport === 'default';
  const instanceProfiles = useInstanceProfiles();
  const placementGroups = usePlacementGroups();
  const [files, setFiles] = useState<File[]>([]);
  // "Launch instance(s) onto host" starts with its host in view
  const [isExpanded, setIsExpanded] = useState(draft.tenancy === HOST_TENANCY);
  const hasErrors = Boolean(
    errors.spot ||
    errors.capacityReservation ||
    errors.dedicatedHost ||
    errors.metadataHopLimit ||
    errors.userData,
  );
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
      expanded={isExpanded || hasErrors}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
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
          label="Hostname type"
          controlId="launch-hostname-type"
          value={draft.hostnameType}
          options={HOSTNAME_TYPE_OPTIONS}
          placeholder={mode === 'launch' ? 'Use the setting of the subnet' : undefined}
          onChange={(value) => onChange({ hostnameType: value as typeof draft.hostnameType })}
        />
        <FormField label="DNS Hostname" info={<InfoLink topic="DNS Hostname" />}>
          <Checkbox
            checked={draft.resourceNameDnsARecord}
            onChange={({ detail }) => onChange({ resourceNameDnsARecord: detail.checked })}
          >
            Enable resource-based IPv4 (A record) DNS requests
          </Checkbox>
          <Checkbox
            checked={draft.resourceNameDnsAaaaRecord}
            onChange={({ detail }) => onChange({ resourceNameDnsAaaaRecord: detail.checked })}
          >
            Enable resource-based IPv6 (AAAA record) DNS requests
          </Checkbox>
        </FormField>
        <ChoiceField
          mode={mode}
          label="Instance auto-recovery"
          controlId="launch-auto-recovery"
          value={draft.autoRecovery}
          options={AUTO_RECOVERY_OPTIONS}
          onChange={(value) => onChange({ autoRecovery: value as typeof draft.autoRecovery })}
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
          label="Stop protection"
          controlId="launch-stop-protection"
          value={booleanValue(draft.stopProtection)}
          options={ENABLE_OPTIONS}
          onChange={(value) => onChange({ stopProtection: toBoolean(value) })}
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
          label="Credit specification"
          controlId="launch-credits"
          value={draft.cpuCredits}
          options={CREDIT_OPTIONS}
          constraintText={draft.cpuCredits === 'unlimited' ? 'Additional charges apply' : undefined}
          onChange={(value) => onChange({ cpuCredits: value as typeof draft.cpuCredits })}
          {...supportProps(
            'Credit specification',
            instanceType?.details.burstablePerformanceSupport ?? undefined,
          )}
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
          label="EBS-optimized instance"
          controlId="launch-ebs-optimized"
          value={isEbsOptimizedByDefault ? 'true' : booleanValue(draft.ebsOptimized)}
          options={ENABLE_OPTIONS}
          onChange={(value) => onChange({ ebsOptimized: toBoolean(value) })}
          {...(isEbsOptimizedByDefault
            ? { disabled: true, constraintText: 'The instance type is EBS-optimized by default.' }
            : supportProps(
                'EBS optimization',
                ebsSupport ? ebsSupport !== 'unsupported' : undefined,
              ))}
        />
        <ChoiceField
          mode={mode}
          label="Instance bandwidth configuration"
          controlId="launch-bandwidth"
          value={draft.bandwidthWeighting}
          options={BANDWIDTH_OPTIONS}
          onChange={(value) =>
            onChange({ bandwidthWeighting: value as typeof draft.bandwidthWeighting })
          }
          {...supportProps(
            'Instance bandwidth configuration',
            support && support.bandwidthWeightings.length > 0,
          )}
        />
        <PurchasingOptionField
          mode={mode}
          option={purchasingOptionOf(draft)}
          spot={draft.spot}
          offersCapacityBlocks={hasCapacityBlocks(draft.instanceType ?? '')}
          errors={errors.spot}
          autoScalingGuidance={autoScalingGuidance}
          onOptionChange={onChange}
          onSpotChange={(spot) => onChange({ spot })}
        />
        <CapacityReservationFields
          mode={mode}
          draft={draft}
          errors={errors}
          platform={platform}
          onChange={onChange}
        />
        <TenancyFields mode={mode} draft={draft} errors={errors} onChange={onChange} />
        <ChoiceField
          mode={mode}
          label="Nitro Enclave"
          controlId="launch-nitro-enclave"
          value={booleanValue(draft.nitroEnclave)}
          options={ENABLE_OPTIONS}
          onChange={(value) => onChange({ nitroEnclave: toBoolean(value) })}
          {...supportProps('Nitro Enclave', support?.nitroEnclaves)}
        />
        <CpuOptionsFields
          instanceType={instanceType}
          counts={draft.cpuCounts}
          onChange={(cpuCounts) => onChange({ cpuCounts })}
        />
        <ChoiceField
          mode={mode}
          label="Nested virtualization"
          controlId="launch-nested-virtualization"
          value={draft.nestedVirtualization}
          options={SWITCH_OPTIONS}
          onChange={(value) => onChange({ nestedVirtualization: value as Switch | null })}
          {...supportProps('Nested virtualization', support?.nestedVirtualization)}
        />
        {(draft.amdSevSnp || support?.amdSevSnp) && (
          <ChoiceField
            mode={mode}
            label="AMD SEV-SNP"
            controlId="launch-amd-sev-snp"
            value={draft.amdSevSnp}
            options={SWITCH_OPTIONS}
            onChange={(value) => onChange({ amdSevSnp: value as Switch | null })}
          />
        )}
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
          label="Metadata IPv6 endpoint"
          controlId="launch-metadata-ipv6"
          value={draft.metadataIpv6}
          options={SWITCH_OPTIONS}
          onChange={(value) => onChange({ metadataIpv6: value as Switch | null })}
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
          options={SWITCH_OPTIONS}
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
