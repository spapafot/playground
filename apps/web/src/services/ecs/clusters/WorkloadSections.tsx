import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useEffect, useId } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { SecurityGroupMultiselect } from '../../ec2/components/SecurityGroupMultiselect';
import { toSubnetOption } from '../../ec2/components/SubnetSelect';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { useSecurityGroupOptions, useSubnets } from '../../ec2/shared/network-queries';
import {
  useClusters,
  useTaskDefinitionFamilies,
  useTaskDefinitionRevisions,
} from './clusters-queries';
import {
  activeRevisions,
  ALWAYS_LATEST,
  PLATFORM_VERSIONS,
  type ComputeMode,
  type ComputeValues,
  type NetworkValues,
  type StrategyErrors,
  type StrategyRowDraft,
  type TaskDefinitionChoice,
} from './workload-form-model';

const DEFAULT_SECURITY_GROUP_NAME = 'default';
const FARGATE_LAUNCH_TYPE = 'FARGATE';

interface ClusterSelectFieldProps {
  value: string;
  onChange: (cluster: string) => void;
}

/** "Existing cluster": the route's cluster by default, any active cluster to choose. */
export function ClusterSelectField({ value, onChange }: ClusterSelectFieldProps) {
  const controlId = useId();
  const clusters = useClusters();
  const options: SelectProps.Option[] = (clusters.data ?? []).map((cluster) => ({
    value: cluster.clusterName,
    label: cluster.clusterName,
  }));
  const selected = options.find((option) => option.value === value) ?? { value, label: value };

  return (
    <FormField label="Existing cluster" controlId={controlId}>
      <Select
        controlId={controlId}
        selectedOption={selected}
        options={options}
        filteringType="auto"
        empty="No clusters"
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        {...lookupStatusProps(clusters, 'Loading clusters')}
      />
    </FormField>
  );
}

interface ComputeConfigurationProps {
  values: ComputeValues;
  errors: StrategyErrors;
  /** The chosen cluster's capacity providers. */
  capacityProviders: readonly string[];
  onChange: (changes: Partial<ComputeValues>) => void;
}

/** "Compute configuration - advanced": a capacity provider strategy or the Fargate launch type. */
export function ComputeConfiguration({
  values,
  errors,
  capacityProviders,
  onChange,
}: ComputeConfigurationProps) {
  const providerOptions = capacityProviders.map((name) => ({ value: name, label: name }));

  function updateRow(index: number, changes: Partial<StrategyRowDraft>): void {
    onChange({
      strategy: values.strategy.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...changes } : row,
      ),
    });
  }

  return (
    <ExpandableSection
      defaultExpanded
      headerText={
        <>
          Compute configuration - <i>advanced</i>
        </>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Compute options" info={<InfoLink topic="Compute options" />}>
          <RadioGroup
            ariaLabel="Compute options"
            value={values.mode}
            onChange={({ detail }) => onChange({ mode: detail.value as ComputeMode })}
            items={[
              {
                value: 'strategy',
                label: 'Capacity provider strategy',
                description:
                  'Specify a launch strategy to distribute your tasks across one or more capacity providers.',
              },
              {
                value: 'launchType',
                label: 'Launch type',
                description:
                  'Launch tasks directly without the use of a capacity provider strategy.',
              },
            ]}
          />
        </FormField>
        {values.mode === 'strategy' ? (
          <FormField
            label="Capacity provider strategy"
            description="Base is the number of tasks placed on a provider first; the remaining tasks are split by Weight."
            errorText={errors.strategy ?? undefined}
            stretch
          >
            <AttributeEditor
              items={values.strategy}
              addButtonText="Add capacity provider"
              removeButtonText="Remove"
              disableAddButton={values.strategy.length >= capacityProviders.length}
              empty="No capacity providers."
              definition={[
                {
                  label: 'Capacity provider',
                  control: (row, index) => (
                    <Select
                      ariaLabel={`Capacity provider ${index + 1}`}
                      selectedOption={
                        row.capacityProvider
                          ? { value: row.capacityProvider, label: row.capacityProvider }
                          : null
                      }
                      options={providerOptions}
                      placeholder="Choose a capacity provider"
                      onChange={({ detail }) =>
                        updateRow(index, { capacityProvider: detail.selectedOption.value ?? '' })
                      }
                    />
                  ),
                  errorText: (_row, index) => errors.rows[index]?.capacityProvider,
                },
                {
                  label: 'Base',
                  control: (row, index) => (
                    <Input
                      ariaLabel={`Base ${index + 1}`}
                      type="number"
                      inputMode="numeric"
                      value={row.base}
                      onChange={({ detail }) => updateRow(index, { base: detail.value })}
                    />
                  ),
                  errorText: (_row, index) => errors.rows[index]?.base,
                },
                {
                  label: 'Weight',
                  control: (row, index) => (
                    <Input
                      ariaLabel={`Weight ${index + 1}`}
                      type="number"
                      inputMode="numeric"
                      value={row.weight}
                      onChange={({ detail }) => updateRow(index, { weight: detail.value })}
                    />
                  ),
                  errorText: (_row, index) => errors.rows[index]?.weight,
                },
              ]}
              onAddButtonClick={() =>
                onChange({
                  strategy: [...values.strategy, { capacityProvider: '', base: '0', weight: '1' }],
                })
              }
              onRemoveButtonClick={({ detail }) =>
                onChange({
                  strategy: values.strategy.filter((_row, index) => index !== detail.itemIndex),
                })
              }
            />
          </FormField>
        ) : (
          <FormField label="Launch type">
            <Select
              ariaLabel="Launch type"
              selectedOption={{ value: FARGATE_LAUNCH_TYPE, label: FARGATE_LAUNCH_TYPE }}
              options={[{ value: FARGATE_LAUNCH_TYPE, label: FARGATE_LAUNCH_TYPE }]}
              onChange={() => undefined}
            />
          </FormField>
        )}
        <FormField label="Platform version">
          <Select
            ariaLabel="Platform version"
            selectedOption={{ value: values.platformVersion, label: values.platformVersion }}
            options={PLATFORM_VERSIONS.map((version) => ({ value: version, label: version }))}
            onChange={({ detail }) =>
              onChange({ platformVersion: detail.selectedOption.value ?? '' })
            }
          />
        </FormField>
      </SpaceBetween>
    </ExpandableSection>
  );
}

const ALWAYS_LATEST_OPTION: SelectProps.Option = {
  value: ALWAYS_LATEST,
  label: 'Always the latest',
  description: 'Each run uses the newest active revision at that time.',
};

interface TaskDefinitionFieldsProps {
  choice: TaskDefinitionChoice;
  onChange: (choice: TaskDefinitionChoice) => void;
  familyError?: string | null;
  /** Offers "Always the latest": for tasks that start later, as a schedule's do. */
  canFollowLatest?: boolean;
}

/**
 * "Task definition family" and "Task definition revision" (active revisions, newest first). Once
 * the revisions load, a family without a revision, or with one that is not active (a link's
 * ?taskDefinition= can name a deregistered one), gets its newest active revision.
 */
export function TaskDefinitionFields({
  choice,
  onChange,
  familyError,
  canFollowLatest = false,
}: TaskDefinitionFieldsProps) {
  const familyControlId = useId();
  const revisionControlId = useId();
  const families = useTaskDefinitionFamilies();
  const revisions = useTaskDefinitionRevisions(choice.family);
  const revisionNumbers = activeRevisions(revisions.data ?? []);
  const newestRevision = revisionNumbers[0];
  const familyOptions: SelectProps.Option[] = (families.data ?? [])
    .filter((family) => family.status === 'ACTIVE')
    .map((family) => ({ value: family.family, label: family.family }));
  const numberOptions: SelectProps.Option[] = revisionNumbers.map((revision) => ({
    value: String(revision),
    label: revision === newestRevision ? `${revision} (LATEST)` : String(revision),
  }));
  const revisionOptions = canFollowLatest
    ? [ALWAYS_LATEST_OPTION, ...numberOptions]
    : numberOptions;

  const revisionsLoaded = revisions.data !== undefined;
  const isActiveChoice =
    choice.revision === ALWAYS_LATEST ||
    (choice.revision !== null && revisionNumbers.includes(choice.revision));

  useEffect(() => {
    if (!choice.family || !revisionsLoaded || isActiveChoice) return;
    const nextRevision = newestRevision ?? null;
    if (nextRevision !== choice.revision) {
      onChange({ family: choice.family, revision: nextRevision });
    }
  }, [choice.family, choice.revision, revisionsLoaded, isActiveChoice, newestRevision, onChange]);

  return (
    <SpaceBetween size="l">
      <FormField
        label="Task definition family"
        description="Choose an existing task definition. To create a new task definition, go to Task definitions."
        controlId={familyControlId}
        errorText={familyError ?? undefined}
      >
        <Select
          controlId={familyControlId}
          selectedOption={choice.family ? { value: choice.family, label: choice.family } : null}
          options={familyOptions}
          placeholder="Choose a task definition family"
          filteringType="auto"
          empty="No task definitions"
          invalid={Boolean(familyError)}
          onChange={({ detail }) =>
            onChange({ family: detail.selectedOption.value ?? null, revision: null })
          }
          {...lookupStatusProps(families, 'Loading task definitions')}
        />
      </FormField>
      <FormField label="Task definition revision" controlId={revisionControlId}>
        <Select
          controlId={revisionControlId}
          disabled={!choice.family}
          selectedOption={
            revisionOptions.find((option) => option.value === String(choice.revision)) ?? null
          }
          options={revisionOptions}
          placeholder="Choose a revision"
          empty="No active revisions"
          onChange={({ detail }) =>
            onChange({
              family: choice.family,
              revision:
                detail.selectedOption.value === ALWAYS_LATEST
                  ? ALWAYS_LATEST
                  : Number(detail.selectedOption.value),
            })
          }
          {...(choice.family
            ? lookupStatusProps(revisions, 'Loading revisions')
            : { statusType: 'finished' })}
        />
      </FormField>
    </SpaceBetween>
  );
}

interface NetworkingSectionProps {
  values: NetworkValues;
  onChange: (changes: Partial<NetworkValues>) => void;
  subnetError?: string | null;
}

/**
 * "Networking" for awsvpc task definitions: the default VPC with all its subnets and its default
 * security group chosen, and a public IP, as the console starts.
 */
export function NetworkingSection({ values, onChange, subnetError }: NetworkingSectionProps) {
  const vpcControlId = useId();
  const subnetControlId = useId();
  const groupControlId = useId();
  const vpcId = values.vpcId ?? undefined;
  const subnets = useSubnets(vpcId);
  const groups = useSecurityGroupOptions(vpcId);
  const vpcSubnets = vpcId ? (subnets.data ?? []).filter((subnet) => subnet.vpcId === vpcId) : [];
  const subnetOptions = vpcSubnets.map(toSubnetOption);

  useEffect(() => {
    if (vpcId && values.subnetIds === null && subnets.data) {
      onChange({
        subnetIds: subnets.data
          .filter((subnet) => subnet.vpcId === vpcId)
          .map((subnet) => subnet.subnetId),
      });
    }
  }, [vpcId, values.subnetIds, subnets.data, onChange]);

  useEffect(() => {
    if (vpcId && values.securityGroupIds === null && groups.data) {
      onChange({
        securityGroupIds: groups.data
          .filter(
            (group) => group.vpcId === vpcId && group.groupName === DEFAULT_SECURITY_GROUP_NAME,
          )
          .map((group) => group.groupId),
      });
    }
  }, [vpcId, values.securityGroupIds, groups.data, onChange]);

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Networking" />}>
          Networking
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="VPC"
          description="Choose the Virtual Private Cloud (VPC) to use."
          controlId={vpcControlId}
        >
          <VpcSelect
            controlId={vpcControlId}
            selectDefault
            selectedVpcId={values.vpcId}
            onChange={(newVpcId) =>
              onChange({ vpcId: newVpcId, subnetIds: null, securityGroupIds: null })
            }
          />
        </FormField>
        <FormField
          label="Subnets"
          description="Choose the subnets within the VPC that the task scheduler should consider for placement."
          controlId={subnetControlId}
          errorText={subnetError ?? undefined}
        >
          <Multiselect
            controlId={subnetControlId}
            disabled={!vpcId}
            placeholder="Choose subnets"
            filteringType="auto"
            empty="No subnets found"
            invalid={Boolean(subnetError)}
            options={subnetOptions}
            selectedOptions={subnetOptions.filter((option) =>
              (values.subnetIds ?? []).includes(option.value ?? ''),
            )}
            deselectAriaLabel={(option) => `Remove ${option.label ?? option.value ?? ''}`}
            onChange={({ detail }) =>
              onChange({
                subnetIds: detail.selectedOptions.map((option) => option.value ?? ''),
              })
            }
            {...lookupStatusProps(subnets, 'Loading subnets')}
          />
        </FormField>
        <FormField
          label="Security group"
          description="Use an existing security group. A security group is a set of firewall rules that control the traffic for your task."
          controlId={groupControlId}
        >
          <SecurityGroupMultiselect
            controlId={groupControlId}
            vpcId={vpcId}
            disabled={!vpcId}
            selectedGroupIds={values.securityGroupIds ?? []}
            onChange={(groupIds) => onChange({ securityGroupIds: groupIds })}
          />
        </FormField>
        <FormField
          label="Public IP"
          description="Choose whether to auto-assign a public IP to the task's elastic network interface (ENI)."
        >
          <Toggle
            checked={values.assignPublicIp}
            onChange={({ detail }) => onChange({ assignPublicIp: detail.checked })}
          >
            {values.assignPublicIp ? 'Turned on' : 'Turned off'}
          </Toggle>
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
