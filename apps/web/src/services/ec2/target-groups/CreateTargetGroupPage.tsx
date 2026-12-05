import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tiles from '@cloudscape-design/components/tiles';
import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { VpcSelect } from '../components/VpcSelect';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import { fromTagDrafts } from '../load-balancers/ElbTags';
import { InstanceTable } from '../load-balancers/InstancePicker';
import { validatePort } from '../load-balancers/listener-protocols';
import {
  useInstanceOptions,
  useLoadBalancingMutation,
} from '../load-balancers/load-balancers-queries';
import {
  LoadBalancerTagsSection,
  nameConstraint,
  tagLines,
  validateElbName,
} from '../load-balancers/LoadBalancerFormSections';
import {
  defaultHealthCheck,
  HealthCheckFields,
  toHealthCheckInput,
  validateHealthCheck,
  type HealthCheckDraft,
} from './HealthCheckFields';
import { validateIpAddress } from './TargetGroupModals';
import type { CreateTargetGroupInput, TargetInput, TargetType } from './target-group-types';
import { targetGroupsApi } from './target-groups-api';

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  submitButton: 'Create target group',
  // Renders "Step 2 - recommended" as captured
  optional: 'recommended',
};

const STEP_SETTINGS = 0;
const STEP_TARGETS = 1;
const GENEVE_PORT = '6081';
const DEFAULT_PORT = '80';
const PROTOCOLS = ['HTTP', 'HTTPS', 'TCP', 'TLS', 'UDP', 'TCP_UDP', 'GENEVE'];
const PROTOCOL_VERSIONS = [
  {
    value: 'HTTP1',
    label: 'HTTP1',
    description:
      'Send requests to targets using HTTP/1.1. Supported when the request protocol is HTTP/1.1 or HTTP/2.',
  },
  {
    value: 'HTTP2',
    label: 'HTTP2',
    description:
      'Send requests to targets using HTTP/2. Supported when the request protocol is HTTP/2 or gRPC, but gRPC-specific features are not available.',
  },
  {
    value: 'GRPC',
    label: 'gRPC',
    description:
      'Send requests to targets using gRPC. Supported when the request protocol is gRPC.',
  },
];

const TARGET_TYPES = [
  {
    value: 'instance',
    label: 'Instances',
    text: 'Supports load balancing to instances in a VPC. Integrate with Auto Scaling Groups or ECS services for automatic management.',
    suitableFor: ['ALB', 'NLB', 'GWLB'],
  },
  {
    value: 'ip',
    label: 'IP addresses',
    text: 'Supports load balancing to VPC and on-premises resources. Facilitates routing to IP addresses and network interfaces on the same instance. Supports IPv6 targets.',
    suitableFor: ['ALB', 'NLB', 'GWLB'],
  },
  {
    value: 'lambda',
    label: 'Lambda function',
    text: 'Supports load balancing to a single Lambda function. ALB required as traffic source.',
    suitableFor: ['ALB'],
  },
  {
    value: 'alb',
    label: 'Application Load Balancer',
    text: 'Allows use of static IP addresses and PrivateLink with an Application Load Balancer. NLB required as traffic source.',
    suitableFor: ['NLB'],
  },
];

// The console shows "Suitable for" as colored badges; a Cloudscape badge inside a tile takes the
// tile's secondary text color and becomes unreadable, so it is a plain line here
const TARGET_TYPE_TILES = TARGET_TYPES.map(({ value, label, text, suitableFor }) => ({
  value,
  label,
  description: (
    <SpaceBetween size="xs">
      <span>{text}</span>
      <span>Suitable for: {suitableFor.join(', ')}</span>
    </SpaceBetween>
  ),
}));

interface Settings {
  targetType: TargetType;
  name: string;
  protocol: string;
  port: string;
  ipAddressType: 'ipv4' | 'ipv6';
  vpcId: string | null;
  protocolVersion: string;
  healthCheck: HealthCheckDraft;
  tags: TagDraft[];
}

const INITIAL_SETTINGS: Settings = {
  targetType: 'instance',
  name: '',
  protocol: 'HTTP',
  port: DEFAULT_PORT,
  ipAddressType: 'ipv4',
  vpcId: null,
  protocolVersion: 'HTTP1',
  healthCheck: defaultHealthCheck('HTTP'),
  tags: [],
};

function isHttp(protocol: string): boolean {
  return protocol === 'HTTP' || protocol === 'HTTPS';
}

function protocolsFor(targetType: TargetType): readonly string[] {
  return targetType === 'alb' ? ['TCP'] : PROTOCOLS;
}

function validateSettings(settings: Settings) {
  const isLambda = settings.targetType === 'lambda';
  const healthCheckErrors = isLambda ? {} : validateHealthCheck(settings.healthCheck);
  return {
    name: validateElbName(settings.name, 'target group'),
    port: isLambda ? undefined : validatePort(settings.port),
    vpc: isLambda || settings.vpcId ? undefined : 'Choose a VPC.',
    healthCheck: healthCheckErrors,
    tags: validateTags(settings.tags),
  };
}

function hasSettingsErrors(errors: ReturnType<typeof validateSettings>): boolean {
  return (
    Boolean(errors.name || errors.port || errors.vpc) ||
    Object.keys(errors.healthCheck).length > 0 ||
    errors.tags.some(Boolean)
  );
}

function SettingsStep({
  settings,
  onChange,
  showErrors,
}: {
  settings: Settings;
  onChange: (settings: Settings) => void;
  showErrors: boolean;
}) {
  const errors = validateSettings(settings);
  const update = (changes: Partial<Settings>) => onChange({ ...settings, ...changes });
  const isLambda = settings.targetType === 'lambda';

  function changeProtocol(protocol: string): void {
    update({
      protocol,
      port: protocol === 'GENEVE' ? GENEVE_PORT : settings.port,
      healthCheck: defaultHealthCheck(protocol),
    });
  }

  function changeTargetType(targetType: TargetType): void {
    const protocol = protocolsFor(targetType).includes(settings.protocol)
      ? settings.protocol
      : (protocolsFor(targetType)[0] ?? 'TCP');
    update({ targetType, protocol, healthCheck: defaultHealthCheck(protocol) });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Choose a target type and the load balancer and listener will route traffic to your target. These settings can't be modified after target group creation."
          >
            Settings - <i>immutable</i>
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Target type"
            description="Indicate what resource type you want to target. Only the selected resource type can be registered to this target group."
            stretch
          >
            <Tiles
              ariaLabel="Target type"
              columns={2}
              value={settings.targetType}
              items={TARGET_TYPE_TILES}
              onChange={({ detail }) => changeTargetType(detail.value as TargetType)}
            />
          </FormField>
          <FormField
            label="Target group name"
            controlId="target-group-name"
            description="Name must be unique per Region per AWS account."
            constraintText={nameConstraint(settings.name)}
            errorText={showErrors ? errors.name : undefined}
          >
            <Input
              controlId="target-group-name"
              value={settings.name}
              onChange={({ detail }) => update({ name: detail.value })}
            />
          </FormField>
          {!isLambda && (
            <SpaceBetween direction="horizontal" size="m">
              <FormField
                label="Protocol"
                controlId="target-group-protocol"
                description="Protocol for communication between the load balancer and targets."
              >
                <Select
                  controlId="target-group-protocol"
                  options={protocolsFor(settings.targetType).map((value) => ({
                    value,
                    label: value,
                  }))}
                  selectedOption={{ value: settings.protocol, label: settings.protocol }}
                  onChange={({ detail }) =>
                    changeProtocol(detail.selectedOption.value ?? settings.protocol)
                  }
                />
              </FormField>
              <FormField
                label="Port"
                controlId="target-group-port"
                description="Port number where targets receive traffic. Can be overridden for individual targets during registration."
                constraintText="1-65535"
                errorText={showErrors ? errors.port : undefined}
              >
                <Input
                  controlId="target-group-port"
                  type="number"
                  inputMode="numeric"
                  disabled={settings.protocol === 'GENEVE'}
                  value={settings.port}
                  onChange={({ detail }) => update({ port: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          )}
          {(settings.targetType === 'instance' || settings.targetType === 'ip') && (
            <FormField
              label="IP address type"
              description="Only targets with the indicated IP address type can be registered to this target group."
            >
              <RadioGroup
                ariaLabel="IP address type"
                value={settings.ipAddressType}
                onChange={({ detail }) =>
                  update({ ipAddressType: detail.value as Settings['ipAddressType'] })
                }
                items={[
                  {
                    value: 'ipv4',
                    label: 'IPv4',
                    description:
                      'Each instance has a default network interface (eth0) that is assigned the primary private IPv4 address. The instance’s primary private IPv4 address is the one that will be applied to the target.',
                  },
                  {
                    value: 'ipv6',
                    label: 'IPv6',
                    description:
                      'Each instance you register must have an assigned primary IPv6 address. This is configured on the instance’s default network interface (eth0).',
                  },
                ]}
              />
            </FormField>
          )}
          {!isLambda && (
            <FormField
              label="VPC"
              controlId="target-group-vpc"
              description="Select the VPC with the instances that you want to include in the target group. Only VPCs that support the IP address type selected above are available in this list."
              errorText={showErrors ? errors.vpc : undefined}
            >
              <VpcSelect
                controlId="target-group-vpc"
                selectedVpcId={settings.vpcId}
                selectDefault
                onChange={(vpcId) => update({ vpcId })}
              />
            </FormField>
          )}
          {!isLambda && isHttp(settings.protocol) && (
            <FormField label="Protocol version">
              <RadioGroup
                ariaLabel="Protocol version"
                value={settings.protocolVersion}
                onChange={({ detail }) => update({ protocolVersion: detail.value })}
                items={PROTOCOL_VERSIONS}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      {!isLambda && (
        <Container
          header={
            <Header
              variant="h2"
              description="The associated load balancer periodically sends requests, per the settings below, to the registered targets to test their status."
            >
              Health checks
            </Header>
          }
        >
          <HealthCheckFields
            targetGroupProtocol={settings.protocol}
            value={settings.healthCheck}
            onChange={(healthCheck) => update({ healthCheck })}
            errors={showErrors ? errors.healthCheck : {}}
          />
        </Container>
      )}
      <Container
        header={
          <Header
            variant="h2"
            description="Certain default attributes will be applied to your target group. You can view and edit them after creating the target group."
          >
            Attributes
          </Header>
        }
      />
      <LoadBalancerTagsSection
        title="Tags"
        description="Consider adding tags to your target group. Tags enable you to categorize your AWS resources so you can more easily manage them."
        empty="No tags associated with the resource."
        tags={settings.tags}
        onChange={(tags) => update({ tags })}
        showErrors={showErrors}
      />
    </SpaceBetween>
  );
}

function TargetsStep({
  settings,
  pending,
  onPendingChange,
}: {
  settings: Settings;
  pending: TargetInput[];
  onPendingChange: (targets: TargetInput[]) => void;
}) {
  const instances = useInstanceOptions();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [port, setPort] = useState(settings.port);
  const [ipAddress, setIpAddress] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [selectedPending, setSelectedPending] = useState<TargetInput[]>([]);
  const portError = validatePort(port);
  const available = (instances.data ?? []).filter((instance) => instance.vpcId === settings.vpcId);
  const nameOf = (id: string) =>
    instances.data?.find((instance) => instance.instanceId === id)?.name ?? null;
  const zoneOf = (id: string) =>
    instances.data?.find((instance) => instance.instanceId === id)?.availabilityZone ?? null;

  if (settings.targetType === 'lambda' || settings.targetType === 'alb') {
    return (
      <Container header={<Header variant="h2">Register targets</Header>}>
        <Box>Register targets after the target group is created.</Box>
      </Container>
    );
  }

  function includeAsPending(ids: string[]): void {
    setShowErrors(true);
    if (portError || ids.length === 0) return;
    const added = ids
      .map((id) => ({ id, port: Number(port) }))
      .filter(
        (target) =>
          !pending.some((existing) => existing.id === target.id && existing.port === target.port),
      );
    onPendingChange([...pending, ...added]);
    setSelectedIds([]);
    setIpAddress('');
    setShowErrors(false);
  }

  const ipError = validateIpAddress(ipAddress);
  const portField = (
    <FormField
      label={settings.targetType === 'instance' ? 'Ports for the selected instances' : 'Ports'}
      controlId="pending-targets-port"
      description="Ports for routing traffic to the selected instances."
      constraintText="1-65535"
      errorText={showErrors ? portError : undefined}
    >
      <Input
        controlId="pending-targets-port"
        type="number"
        inputMode="numeric"
        value={port}
        onChange={({ detail }) => setPort(detail.value)}
      />
    </FormField>
  );

  return (
    <SpaceBetween size="l">
      {settings.targetType === 'instance' ? (
        <SpaceBetween size="m">
          <InstanceTable
            instances={available}
            loading={instances.isPending}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            filterable
            header={
              <Header variant="h2" counter={`(${available.length})`}>
                Available instances
              </Header>
            }
            empty={
              <EmptyState
                title="No instances"
                description="There are no running or stopped instances in this VPC."
              />
            }
          />
          <SpaceBetween direction="horizontal" size="m" alignItems="end">
            {portField}
            <Button
              formAction="none"
              disabled={selectedIds.length === 0}
              onClick={() => includeAsPending(selectedIds)}
            >
              Include as pending below
            </Button>
          </SpaceBetween>
        </SpaceBetween>
      ) : (
        <Container header={<Header variant="h2">IP addresses</Header>}>
          <SpaceBetween direction="horizontal" size="m" alignItems="end">
            <FormField
              label="IP address"
              controlId="pending-target-ip"
              errorText={showErrors ? ipError : undefined}
            >
              <Input
                controlId="pending-target-ip"
                placeholder="172.31.0.10"
                value={ipAddress}
                onChange={({ detail }) => setIpAddress(detail.value)}
              />
            </FormField>
            {portField}
            <Button
              formAction="none"
              onClick={() => {
                setShowErrors(true);
                if (!ipError) includeAsPending([ipAddress.trim()]);
              }}
            >
              Include as pending below
            </Button>
          </SpaceBetween>
        </Container>
      )}
      <Table
        items={pending}
        trackBy={(target) => `${target.id}:${target.port ?? ''}`}
        selectionType="multi"
        selectedItems={selectedPending}
        onSelectionChange={({ detail }) => setSelectedPending(detail.selectedItems)}
        ariaLabels={{
          selectionGroupLabel: 'Pending targets selection',
          allItemsSelectionLabel: () => 'Select all pending targets',
          itemSelectionLabel: (_selection, target) => `Select pending ${target.id}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${pending.length})`}
            description="Review targets"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  formAction="none"
                  disabled={selectedPending.length === 0}
                  onClick={() => {
                    onPendingChange(pending.filter((target) => !selectedPending.includes(target)));
                    setSelectedPending([]);
                  }}
                >
                  Remove
                </Button>
                <Button
                  formAction="none"
                  disabled={pending.length === 0}
                  onClick={() => {
                    onPendingChange([]);
                    setSelectedPending([]);
                  }}
                >
                  Remove all pending
                </Button>
              </SpaceBetween>
            }
          >
            Targets
          </Header>
        }
        empty={
          <EmptyState
            title="No pending targets"
            description="Include targets as pending above to register them with the target group."
          />
        }
        columnDefinitions={[
          {
            id: 'id',
            header: settings.targetType === 'instance' ? 'Instance ID' : 'IP address',
            cell: (target) => target.id,
            isRowHeader: true,
          },
          ...(settings.targetType === 'instance'
            ? [
                {
                  id: 'name',
                  header: 'Name',
                  cell: (target: TargetInput) => formatValue(nameOf(target.id)),
                },
                {
                  id: 'zone',
                  header: 'Zone',
                  cell: (target: TargetInput) => formatValue(zoneOf(target.id)),
                },
              ]
            : []),
          { id: 'port', header: 'Port', cell: (target) => formatValue(target.port) },
        ]}
      />
    </SpaceBetween>
  );
}

function ReviewStep({
  settings,
  pending,
  onEdit,
}: {
  settings: Settings;
  pending: readonly TargetInput[];
  onEdit: (stepIndex: number) => void;
}) {
  const isLambda = settings.targetType === 'lambda';
  const healthCheck = toHealthCheckInput(settings.healthCheck);
  const line = (label: string, value: string | number | null | undefined) => (
    <Box key={label}>
      {label}: {formatValue(value)}
    </Box>
  );
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={<Button onClick={() => onEdit(STEP_SETTINGS)}>Edit</Button>}
          >
            Step 1: Create target group
          </Header>
        }
      >
        <ColumnLayout columns={3} variant="text-grid">
          <SpaceBetween size="xxs">
            <Box variant="awsui-key-label">Settings</Box>
            {line(
              'Target type',
              TARGET_TYPES.find((type) => type.value === settings.targetType)?.label,
            )}
            {line('Target group name', settings.name)}
            {!isLambda && line('Protocol : Port', `${settings.protocol}: ${settings.port}`)}
            {!isLambda && line('VPC', settings.vpcId)}
            {!isLambda &&
              isHttp(settings.protocol) &&
              line('Protocol version', settings.protocolVersion)}
          </SpaceBetween>
          {!isLambda && (
            <SpaceBetween size="xxs">
              <Box variant="awsui-key-label">Health checks</Box>
              {line('Protocol', healthCheck.protocol)}
              {healthCheck.path !== undefined && line('Path', healthCheck.path)}
              {line(
                'Port',
                healthCheck.port === 'traffic-port' ? 'Traffic port' : healthCheck.port,
              )}
              {line('Healthy threshold', healthCheck.healthyThreshold)}
              {line('Unhealthy threshold', healthCheck.unhealthyThreshold)}
              {line('Timeout', `${healthCheck.timeout} seconds`)}
              {line('Interval', `${healthCheck.interval} seconds`)}
            </SpaceBetween>
          )}
          <SpaceBetween size="xxs">
            <Box variant="awsui-key-label">Tags</Box>
            {tagLines(settings.tags).map((tag) => (
              <Box key={tag}>{tag}</Box>
            ))}
          </SpaceBetween>
        </ColumnLayout>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            counter={`(${pending.length})`}
            actions={<Button onClick={() => onEdit(STEP_TARGETS)}>Edit</Button>}
          >
            Step 2: Register targets
          </Header>
        }
      >
        {pending.length === 0 ? (
          <Box>No targets are pending.</Box>
        ) : (
          pending.map((target) => (
            <Box key={`${target.id}:${target.port ?? ''}`}>
              {target.id}:{target.port}
            </Box>
          ))
        )}
      </Container>
    </SpaceBetween>
  );
}

export function CreateTargetGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [settings, setSettings] = useState<Settings>(INITIAL_SETTINGS);
  const [pending, setPending] = useState<TargetInput[]>([]);
  const [activeStepIndex, setActiveStepIndex] = useState(STEP_SETTINGS);
  const [showErrors, setShowErrors] = useState(false);
  const create = useLoadBalancingMutation((input: CreateTargetGroupInput) =>
    targetGroupsApi.createTargetGroup(input),
  );

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex > STEP_SETTINGS && hasSettingsErrors(validateSettings(settings))) {
      setShowErrors(true);
      setActiveStepIndex(STEP_SETTINGS);
      return;
    }
    setActiveStepIndex(requestedStepIndex);
  }

  function submit(): void {
    const isLambda = settings.targetType === 'lambda';
    const canRegister = settings.targetType === 'instance' || settings.targetType === 'ip';
    create.mutate(
      {
        name: settings.name,
        targetType: settings.targetType,
        protocol: isLambda ? undefined : settings.protocol,
        port: isLambda ? undefined : Number(settings.port),
        protocolVersion:
          !isLambda && isHttp(settings.protocol) ? settings.protocolVersion : undefined,
        ipAddressType: canRegister ? settings.ipAddressType : undefined,
        vpcId: isLambda ? undefined : (settings.vpcId ?? undefined),
        healthCheck: isLambda ? undefined : toHealthCheckInput(settings.healthCheck),
        tags: fromTagDrafts(settings.tags),
        targets: canRegister ? pending : [],
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully created target group: ${settings.name}`,
          });
          navigate(ec2Paths.targetGroup(settings.name));
        },
        onError: (error) => reportError(error, 'Failed to create target group'),
      },
    );
  }

  return (
    <Wizard
      i18nStrings={I18N_STRINGS}
      activeStepIndex={activeStepIndex}
      isLoadingNextStep={create.isPending}
      onNavigate={({ detail }) => navigateTo(detail)}
      onCancel={() => navigate(ec2Paths.targetGroups)}
      onSubmit={submit}
      steps={[
        {
          title: 'Create target group',
          description:
            'A target group can be made up of one or more targets. Your load balancer routes requests to the targets in a target group and performs health checks on the targets.',
          content: (
            <SettingsStep settings={settings} onChange={setSettings} showErrors={showErrors} />
          ),
        },
        {
          title: 'Register targets',
          isOptional: true,
          content: (
            <TargetsStep settings={settings} pending={pending} onPendingChange={setPending} />
          ),
        },
        {
          title: 'Review and create',
          content: <ReviewStep settings={settings} pending={pending} onEdit={setActiveStepIndex} />,
        },
      ]}
    />
  );
}
