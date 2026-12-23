import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { SECONDS_PER_UNIT } from '../../../utils/duration';
import { FormModal } from '../components/FormModal';
import { useSubnets } from '../shared/network-queries';
import { parseWholeNumber, WHOLE_NUMBER_ERROR } from './asg-forms';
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
import { SecondsInput } from './TargetTrackingFields';
import { useGroupChange } from './use-group-change';

const MIN_LIFETIME_DAYS = 1;
const MAX_LIFETIME_DAYS = 365;

interface GroupModalProps {
  group: AutoScalingGroupSummary;
  onDismiss: () => void;
}

function useSaveSettings({ group, onDismiss }: GroupModalProps) {
  return useGroupChange({
    change: (input: GroupSettingsInput) => autoScalingGroupsApi.updateSettings(group.name, input),
    success: `Successfully updated Auto Scaling group ${group.name}.`,
    failure: `Failed to update Auto Scaling group ${group.name}`,
    onDone: onDismiss,
  });
}

/** The VPC of the group's subnets: the group itself does not name it. */
function useGroupVpcId(group: AutoScalingGroupSummary): string | null {
  const subnets = useSubnets();
  return subnets.data?.find((subnet) => group.subnetIds.includes(subnet.subnetId))?.vpcId ?? null;
}

export function EditLaunchTemplateModal({ group, onDismiss }: GroupModalProps) {
  const { save, isSaving } = useSaveSettings({ group, onDismiss });
  const [launchTemplateId, setLaunchTemplateId] = useState(
    group.launchTemplate?.launchTemplateId ?? null,
  );
  const [version, setVersion] = useState(group.launchTemplate?.version ?? DEFAULT_VERSION);
  const [isSubmitted, setIsSubmitted] = useState(false);

  function submit(): void {
    setIsSubmitted(true);
    if (launchTemplateId) save({ launchTemplate: { launchTemplateId, version } });
  }

  return (
    <FormModal
      header="Edit launch template"
      size="large"
      saveLabel="Update"
      saving={isSaving}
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
  const { save, isSaving } = useSaveSettings({ group, onDismiss });
  const vpcId = useGroupVpcId(group);
  const [subnetIds, setSubnetIds] = useState(group.subnetIds);
  const error =
    subnetIds.length === 0 ? 'Choose at least one Availability Zone and subnet.' : undefined;

  return (
    <FormModal
      header="Edit network"
      saveLabel="Update"
      saving={isSaving}
      onSave={() => {
        if (!error) save({ subnetIds });
      }}
      onDismiss={onDismiss}
    >
      <SubnetZonesField
        vpcId={vpcId}
        subnetIds={subnetIds}
        errorText={error}
        onChange={setSubnetIds}
      />
    </FormModal>
  );
}

export function EditLoadBalancingModal({ group, onDismiss }: GroupModalProps) {
  const { save, isSaving } = useSaveSettings({ group, onDismiss });
  const vpcId = useGroupVpcId(group);
  const [targetGroupArns, setTargetGroupArns] = useState(group.targetGroupArns);

  return (
    <FormModal
      header="Edit load balancing"
      saveLabel="Update"
      saving={isSaving}
      onSave={() => save({ targetGroupArns })}
      onDismiss={onDismiss}
    >
      <TargetGroupsField
        vpcId={vpcId}
        targetGroupArns={targetGroupArns}
        onChange={setTargetGroupArns}
      />
    </FormModal>
  );
}

export function EditHealthChecksModal({ group, onDismiss }: GroupModalProps) {
  const { save, isSaving } = useSaveSettings({ group, onDismiss });
  const [elbHealthCheck, setElbHealthCheck] = useState(group.healthCheckType === 'ELB');
  const [gracePeriod, setGracePeriod] = useState(String(group.healthCheckGracePeriod ?? 0));
  const seconds = parseWholeNumber(gracePeriod);

  return (
    <FormModal
      header="Edit health checks"
      saveLabel="Update"
      saving={isSaving}
      onSave={() => {
        if (seconds === null) return;
        save({ healthCheckType: elbHealthCheck ? 'ELB' : 'EC2', healthCheckGracePeriod: seconds });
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
        : String(Math.round(group.maxInstanceLifetime / SECONDS_PER_UNIT.days)),
    hasDefaultWarmup: group.defaultInstanceWarmup !== null,
    defaultInstanceWarmup: String(group.defaultInstanceWarmup ?? 0),
    capacityRebalance: group.capacityRebalance,
    newInstancesProtectedFromScaleIn: group.newInstancesProtectedFromScaleIn,
    deletionProtection: group.deletionProtection,
  };
}

function validateAdvanced(draft: AdvancedDraft): AdvancedErrors {
  const errors: AdvancedErrors = {};
  if (parseWholeNumber(draft.defaultCooldown) === null) errors.defaultCooldown = WHOLE_NUMBER_ERROR;
  if (draft.terminationPolicies.length === 0) {
    errors.terminationPolicies = 'Choose at least one termination policy.';
  }
  if (draft.maxInstanceLifetime.trim() !== '') {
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

/** Call after validateAdvanced found no errors. */
function toAdvancedInput(draft: AdvancedDraft): GroupSettingsInput {
  const days = parseWholeNumber(draft.maxInstanceLifetime);
  return {
    defaultCooldown: parseWholeNumber(draft.defaultCooldown) ?? 0,
    terminationPolicies: draft.terminationPolicies,
    maxInstanceLifetime: days === null ? null : days * SECONDS_PER_UNIT.days,
    defaultInstanceWarmup: draft.hasDefaultWarmup
      ? parseWholeNumber(draft.defaultInstanceWarmup)
      : null,
    capacityRebalance: draft.capacityRebalance,
    newInstancesProtectedFromScaleIn: draft.newInstancesProtectedFromScaleIn,
    deletionProtection: draft.deletionProtection,
  };
}

/** Also suspends and resumes the scaling processes, as the console's dialog does. */
export function EditAdvancedConfigurationsModal({ group, onDismiss }: GroupModalProps) {
  const [draft, setDraft] = useState(() => toAdvancedDraft(group));
  const { save, isSaving } = useGroupChange({
    change: async (input: AdvancedDraft) => {
      await autoScalingGroupsApi.updateSettings(group.name, toAdvancedInput(input));
      await autoScalingGroupsApi.setSuspendedProcesses(group.name, input.suspendedProcesses);
    },
    success: `Successfully updated Auto Scaling group ${group.name}.`,
    failure: `Failed to update Auto Scaling group ${group.name}`,
    onDone: onDismiss,
  });
  const errors = validateAdvanced(draft);

  function change(changes: Partial<AdvancedDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  return (
    <FormModal
      header="Edit advanced configurations"
      saveLabel="Update"
      saving={isSaving}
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
