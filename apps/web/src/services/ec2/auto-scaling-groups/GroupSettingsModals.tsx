import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import { InfoLink } from '../../../components/InfoLink';
import { SECONDS_PER_UNIT } from '../../../utils/duration';
import { useSubnets, useVpcs } from '../shared/network-queries';
import { hasErrors, parseWholeNumber, WHOLE_NUMBER_ERROR } from './asg-forms';
import {
  DEFAULT_VERSION,
  DELETION_PROTECTION_OPTIONS,
  SCALING_PROCESS_OPTIONS,
  TERMINATION_POLICY_OPTIONS,
} from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type {
  AutoScalingGroupSummary,
  DeletionProtection,
  GroupSettingsInput,
} from './auto-scaling-groups-types';
import {
  deselectLabel,
  HealthCheckFields,
  LaunchTemplateFields,
  MixedInstancesNote,
  SubnetZonesField,
  TargetGroupsField,
} from './GroupFields';
import {
  isSameMaintenancePolicy,
  toMaintenanceDraft,
  toMaintenancePolicy,
  validateMaintenance,
} from './instance-maintenance';
import { MaintenancePolicyFields } from './MaintenancePolicyFields';
import { SecondsInput } from './TargetTrackingFields';
import { useGroupDialogChange } from './use-group-change';

const MIN_LIFETIME_DAYS = 1;
const MAX_LIFETIME_DAYS = 365;
/** For a lifetime that another tool set to less than a whole day more. */
const LIFETIME_DECIMALS = 2;

interface GroupModalProps {
  group: AutoScalingGroupSummary;
  onDismiss: () => void;
}

function useSaveSettings({ group, onDismiss }: GroupModalProps) {
  return useGroupDialogChange({
    change: (input: GroupSettingsInput) => autoScalingGroupsApi.updateSettings(group.name, input),
    success: `Successfully updated Auto Scaling group ${group.name}.`,
    failure: `Failed to update Auto Scaling group ${group.name}`,
    onDone: onDismiss,
  });
}

/** A group can be created with Availability Zones only. */
function hasOnlyZones(group: AutoScalingGroupSummary): boolean {
  return group.subnetIds.length === 0;
}

/**
 * The VPC of the group's subnets: the group itself does not name it. Without subnets, the
 * instances start in the default VPC.
 */
function useGroupVpcId(group: AutoScalingGroupSummary): string | null {
  const subnets = useSubnets();
  const vpcs = useVpcs();
  if (hasOnlyZones(group)) return vpcs.data?.find((vpc) => vpc.isDefault)?.vpcId ?? null;
  return subnets.data?.find((subnet) => group.subnetIds.includes(subnet.subnetId))?.vpcId ?? null;
}

function OnlyZonesNote({ group }: { group: AutoScalingGroupSummary }) {
  if (!hasOnlyZones(group)) return null;
  return (
    <Alert type="info">
      This group has Availability Zones but no subnets of its own. Its instances start in the
      default subnets of the default VPC.
    </Alert>
  );
}

export function EditLaunchTemplateModal({ group, onDismiss }: GroupModalProps) {
  const { save, isSaving, error: saveError } = useSaveSettings({ group, onDismiss });
  const [loaded] = useState({
    launchTemplateId: group.launchTemplate?.launchTemplateId ?? null,
    version: group.launchTemplate?.version ?? DEFAULT_VERSION,
  });
  const [launchTemplateId, setLaunchTemplateId] = useState(loaded.launchTemplateId);
  const [version, setVersion] = useState(loaded.version);
  const [isSubmitted, setIsSubmitted] = useState(false);

  function submit(): void {
    setIsSubmitted(true);
    if (!launchTemplateId) return;
    // Another template can be in use by now, and an untouched form must not take it away
    if (launchTemplateId === loaded.launchTemplateId && version === loaded.version) onDismiss();
    else save({ launchTemplate: { launchTemplateId, version } });
  }

  return (
    <FormModal
      header="Edit launch template"
      size="large"
      saveLabel="Update"
      saving={isSaving}
      error={saveError}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <MixedInstancesNote group={group} />
        <LaunchTemplateFields
          launchTemplateId={launchTemplateId}
          version={version}
          errorText={isSubmitted && !launchTemplateId ? 'Choose a launch template.' : undefined}
          onChange={(nextId, nextVersion) => {
            setLaunchTemplateId(nextId);
            setVersion(nextVersion);
          }}
        />
      </SpaceBetween>
    </FormModal>
  );
}

export function EditNetworkModal({ group, onDismiss }: GroupModalProps) {
  const { save, isSaving, error: saveError } = useSaveSettings({ group, onDismiss });
  const vpcId = useGroupVpcId(group);
  const vpcSubnets = useSubnets(vpcId ?? undefined);
  const [loadedIds] = useState(group.subnetIds);
  const [changedIds, setChangedIds] = useState<string[] | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  // Subnets replace the zones of a group. Its present ones are chosen, so that none gets lost
  const zoneSubnetIds = (vpcSubnets.data ?? [])
    .filter(
      (subnet) =>
        subnet.vpcId === vpcId &&
        subnet.defaultForAz &&
        group.availabilityZones.includes(subnet.availabilityZone ?? ''),
    )
    .map((subnet) => subnet.subnetId);
  const subnetIds = changedIds ?? (hasOnlyZones(group) ? zoneSubnetIds : loadedIds);
  const error =
    subnetIds.length === 0 ? 'Choose at least one Availability Zone and subnet.' : undefined;

  function submit(): void {
    setIsSubmitted(true);
    if (error) return;
    const added = subnetIds.filter((subnetId) => !loadedIds.includes(subnetId));
    const removed = loadedIds.filter((subnetId) => !subnetIds.includes(subnetId));
    save({
      addedSubnetIds: added.length > 0 ? added : undefined,
      removedSubnetIds: removed.length > 0 ? removed : undefined,
    });
  }

  return (
    <FormModal
      header="Edit network"
      saveLabel="Update"
      saving={isSaving}
      error={saveError}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <OnlyZonesNote group={group} />
        <SubnetZonesField
          vpcId={vpcId}
          subnetIds={subnetIds}
          errorText={isSubmitted ? error : undefined}
          onChange={setChangedIds}
        />
      </SpaceBetween>
    </FormModal>
  );
}

export function EditLoadBalancingModal({ group, onDismiss }: GroupModalProps) {
  const { save, isSaving, error: saveError } = useSaveSettings({ group, onDismiss });
  const vpcId = useGroupVpcId(group);
  const [loadedArns] = useState(group.targetGroupArns);
  const [targetGroupArns, setTargetGroupArns] = useState(loadedArns);

  return (
    <FormModal
      header="Edit load balancing"
      saveLabel="Update"
      saving={isSaving}
      error={saveError}
      onSave={() =>
        save({
          addedTargetGroupArns: targetGroupArns.filter((arn) => !loadedArns.includes(arn)),
          removedTargetGroupArns: loadedArns.filter((arn) => !targetGroupArns.includes(arn)),
        })
      }
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <OnlyZonesNote group={group} />
        <TargetGroupsField
          vpcId={vpcId}
          targetGroupArns={targetGroupArns}
          onChange={setTargetGroupArns}
        />
      </SpaceBetween>
    </FormModal>
  );
}

export function EditHealthChecksModal({ group, onDismiss }: GroupModalProps) {
  const { save, isSaving, error: saveError } = useSaveSettings({ group, onDismiss });
  const [loaded] = useState({
    elbHealthCheck: group.healthCheckType === 'ELB',
    gracePeriod: String(group.healthCheckGracePeriod ?? 0),
  });
  const [elbHealthCheck, setElbHealthCheck] = useState(loaded.elbHealthCheck);
  const [gracePeriod, setGracePeriod] = useState(loaded.gracePeriod);
  const seconds = parseWholeNumber(gracePeriod);

  return (
    <FormModal
      header="Edit health checks"
      saveLabel="Update"
      saving={isSaving}
      error={saveError}
      onSave={() => {
        if (seconds === null) return;
        const healthCheckType = elbHealthCheck ? 'ELB' : 'EC2';
        save({
          healthCheckType: elbHealthCheck === loaded.elbHealthCheck ? undefined : healthCheckType,
          healthCheckGracePeriod: gracePeriod === loaded.gracePeriod ? undefined : seconds,
        });
      }}
      onDismiss={onDismiss}
    >
      <HealthCheckFields
        elbHealthCheck={elbHealthCheck}
        gracePeriod={gracePeriod}
        gracePeriodError={seconds === null ? WHOLE_NUMBER_ERROR : undefined}
        onChange={(changes) => {
          if (changes.elbHealthCheck !== undefined) setElbHealthCheck(changes.elbHealthCheck);
          if (changes.healthCheckGracePeriod !== undefined) {
            setGracePeriod(changes.healthCheckGracePeriod);
          }
        }}
      />
    </FormModal>
  );
}

export function EditMaintenancePolicyModal({ group, onDismiss }: GroupModalProps) {
  const { save, isSaving, error: saveError } = useSaveSettings({ group, onDismiss });
  const [loaded] = useState(group.instanceMaintenancePolicy);
  const [draft, setDraft] = useState(() => toMaintenanceDraft(loaded));
  const errors = validateMaintenance(draft);

  return (
    <FormModal
      header="Edit instance maintenance policy"
      size="large"
      saveLabel="Update"
      saving={isSaving}
      error={saveError}
      onSave={() => {
        if (hasErrors(errors)) return;
        const policy = toMaintenancePolicy(draft);
        if (isSameMaintenancePolicy(policy, loaded)) onDismiss();
        else save({ instanceMaintenancePolicy: { policy, loaded } });
      }}
      onDismiss={onDismiss}
    >
      <MaintenancePolicyFields
        draft={draft}
        errors={errors}
        onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
      />
    </FormModal>
  );
}

interface AdvancedDraft {
  defaultCooldown: string;
  terminationPolicies: string[];
  suspendedProcesses: string[];
  /** Days; empty for no maximum. */
  maxInstanceLifetime: string;
  hasDefaultWarmup: boolean;
  defaultInstanceWarmup: string;
  capacityRebalance: boolean;
  newInstancesProtectedFromScaleIn: boolean;
  deletionProtection: DeletionProtection;
}

type AdvancedErrors = Partial<
  Record<
    'defaultCooldown' | 'terminationPolicies' | 'maxInstanceLifetime' | 'defaultInstanceWarmup',
    string
  >
>;

function toAdvancedDraft(group: AutoScalingGroupSummary): AdvancedDraft {
  return {
    defaultCooldown: String(group.defaultCooldown ?? 0),
    terminationPolicies: group.terminationPolicies,
    suspendedProcesses: group.suspendedProcesses,
    maxInstanceLifetime:
      group.maxInstanceLifetime === null
        ? ''
        : String(
            Number((group.maxInstanceLifetime / SECONDS_PER_UNIT.days).toFixed(LIFETIME_DECIMALS)),
          ),
    hasDefaultWarmup: group.defaultInstanceWarmup !== null,
    defaultInstanceWarmup: String(group.defaultInstanceWarmup ?? 0),
    capacityRebalance: group.capacityRebalance,
    newInstancesProtectedFromScaleIn: group.newInstancesProtectedFromScaleIn,
    deletionProtection: group.deletionProtection,
  };
}

function validateAdvanced(draft: AdvancedDraft, loaded: AdvancedDraft): AdvancedErrors {
  const errors: AdvancedErrors = {};
  if (parseWholeNumber(draft.defaultCooldown) === null) errors.defaultCooldown = WHOLE_NUMBER_ERROR;
  if (draft.terminationPolicies.length === 0) {
    errors.terminationPolicies = 'Choose at least one termination policy.';
  }
  const hasNewLifetime = draft.maxInstanceLifetime !== loaded.maxInstanceLifetime;
  if (hasNewLifetime && draft.maxInstanceLifetime.trim() !== '') {
    const days = parseWholeNumber(draft.maxInstanceLifetime);
    if (days === null || days < MIN_LIFETIME_DAYS || days > MAX_LIFETIME_DAYS) {
      errors.maxInstanceLifetime = `Enter a whole number of days from ${MIN_LIFETIME_DAYS} to ${MAX_LIFETIME_DAYS}, or leave the field empty.`;
    }
  }
  if (draft.hasDefaultWarmup && parseWholeNumber(draft.defaultInstanceWarmup) === null) {
    errors.defaultInstanceWarmup = WHOLE_NUMBER_ERROR;
  }
  return errors;
}

/** Only the settings that differ from the loaded ones. Call after validateAdvanced found no errors. */
function toAdvancedChanges(draft: AdvancedDraft, loaded: AdvancedDraft): GroupSettingsInput {
  const changes: GroupSettingsInput = {};
  if (draft.defaultCooldown !== loaded.defaultCooldown) {
    changes.defaultCooldown = parseWholeNumber(draft.defaultCooldown) ?? 0;
  }
  if (draft.terminationPolicies.join() !== loaded.terminationPolicies.join()) {
    changes.terminationPolicies = draft.terminationPolicies;
  }
  if (draft.maxInstanceLifetime !== loaded.maxInstanceLifetime) {
    const days = parseWholeNumber(draft.maxInstanceLifetime);
    changes.maxInstanceLifetime = days === null ? null : days * SECONDS_PER_UNIT.days;
  }
  if (
    draft.hasDefaultWarmup !== loaded.hasDefaultWarmup ||
    draft.defaultInstanceWarmup !== loaded.defaultInstanceWarmup
  ) {
    changes.defaultInstanceWarmup = draft.hasDefaultWarmup
      ? parseWholeNumber(draft.defaultInstanceWarmup)
      : null;
  }
  if (draft.capacityRebalance !== loaded.capacityRebalance) {
    changes.capacityRebalance = draft.capacityRebalance;
  }
  if (draft.newInstancesProtectedFromScaleIn !== loaded.newInstancesProtectedFromScaleIn) {
    changes.newInstancesProtectedFromScaleIn = draft.newInstancesProtectedFromScaleIn;
  }
  if (draft.deletionProtection !== loaded.deletionProtection) {
    changes.deletionProtection = draft.deletionProtection;
  }
  return changes;
}

/** Also suspends and resumes the scaling processes, as the console's dialog does. */
export function EditAdvancedConfigurationsModal({ group, onDismiss }: GroupModalProps) {
  const [loaded] = useState(() => toAdvancedDraft(group));
  const [draft, setDraft] = useState(loaded);
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: async (next: AdvancedDraft) => {
      await autoScalingGroupsApi.updateSettings(group.name, toAdvancedChanges(next, loaded));
      await autoScalingGroupsApi.changeSuspendedProcesses(group.name, {
        suspended: next.suspendedProcesses.filter(
          (process) => !loaded.suspendedProcesses.includes(process),
        ),
        resumed: loaded.suspendedProcesses.filter(
          (process) => !next.suspendedProcesses.includes(process),
        ),
      });
    },
    success: `Successfully updated Auto Scaling group ${group.name}.`,
    failure: `Failed to update Auto Scaling group ${group.name}`,
    onDone: onDismiss,
  });
  const errors = validateAdvanced(draft, loaded);

  function change(changes: Partial<AdvancedDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  return (
    <FormModal
      header="Edit advanced configurations"
      saveLabel="Update"
      saving={isSaving}
      error={saveError}
      onSave={() => {
        if (Object.keys(errors).length === 0) save(draft);
      }}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Termination policies"
          description="The policies apply in the order in which you choose them."
          errorText={errors.terminationPolicies}
        >
          <Multiselect
            placeholder="Choose termination policies"
            deselectAriaLabel={deselectLabel}
            options={TERMINATION_POLICY_OPTIONS}
            selectedOptions={draft.terminationPolicies.map(
              (policy) =>
                TERMINATION_POLICY_OPTIONS.find((option) => option.value === policy) ?? {
                  value: policy,
                  label: policy,
                },
            )}
            onChange={({ detail }) =>
              change({
                terminationPolicies: detail.selectedOptions.map((option) => option.value ?? ''),
              })
            }
          />
        </FormField>
        <FormField
          label="Suspended processes"
          info={<InfoLink topic="Suspended processes" />}
          description="A suspended process does not run until you remove it here."
        >
          <Multiselect
            placeholder="Choose processes to suspend"
            deselectAriaLabel={deselectLabel}
            options={SCALING_PROCESS_OPTIONS}
            selectedOptions={SCALING_PROCESS_OPTIONS.filter((option) =>
              draft.suspendedProcesses.includes(option.value),
            )}
            onChange={({ detail }) =>
              change({
                suspendedProcesses: detail.selectedOptions.map((option) => option.value ?? ''),
              })
            }
          />
        </FormField>
        <FormField
          label="Maximum instance lifetime - optional"
          description="The group replaces an instance after this many days."
          errorText={errors.maxInstanceLifetime}
        >
          <Input
            type="number"
            inputMode="numeric"
            placeholder="Days"
            value={draft.maxInstanceLifetime}
            onChange={({ detail }) => change({ maxInstanceLifetime: detail.value })}
          />
        </FormField>
        <FormField
          label="Default cooldown"
          description="The time between two simple scaling activities."
          errorText={errors.defaultCooldown}
        >
          <SecondsInput
            value={draft.defaultCooldown}
            invalid={Boolean(errors.defaultCooldown)}
            onChange={(defaultCooldown) => change({ defaultCooldown })}
          />
        </FormField>
        <SpaceBetween size="xs">
          <Checkbox
            checked={draft.hasDefaultWarmup}
            description="The time a new instance needs before its metrics count."
            onChange={({ detail }) => change({ hasDefaultWarmup: detail.checked })}
          >
            Turn on the default instance warmup
          </Checkbox>
          {draft.hasDefaultWarmup && (
            <FormField label="Default instance warmup" errorText={errors.defaultInstanceWarmup}>
              <SecondsInput
                value={draft.defaultInstanceWarmup}
                invalid={Boolean(errors.defaultInstanceWarmup)}
                onChange={(defaultInstanceWarmup) => change({ defaultInstanceWarmup })}
              />
            </FormField>
          )}
        </SpaceBetween>
        <Checkbox
          checked={draft.capacityRebalance}
          description="Launch a replacement when a Spot Instance is at a higher risk of interruption."
          onChange={({ detail }) => change({ capacityRebalance: detail.checked })}
        >
          Turn on Capacity Rebalancing
        </Checkbox>
        <Checkbox
          checked={draft.newInstancesProtectedFromScaleIn}
          description="Newly launched instances are protected from scale in."
          onChange={({ detail }) => change({ newInstancesProtectedFromScaleIn: detail.checked })}
        >
          Enable instance scale-in protection
        </Checkbox>
        <FormField
          label="Deletion protection"
          description="Playground deletes a group together with its instances, so both kinds of protection stop it."
        >
          <Select
            options={DELETION_PROTECTION_OPTIONS}
            selectedOption={
              DELETION_PROTECTION_OPTIONS.find(
                (option) => option.value === draft.deletionProtection,
              ) ?? null
            }
            onChange={({ detail }) =>
              change({ deletionProtection: detail.selectedOption.value as DeletionProtection })
            }
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
