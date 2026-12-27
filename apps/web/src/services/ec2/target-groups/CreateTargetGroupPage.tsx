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
import Tiles from '@cloudscape-design/components/tiles';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { VpcSelect } from '../components/VpcSelect';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { ElbNameField, isNameTaken, takenNameError } from '../load-balancers/ElbNameField';
import { fromTagDrafts } from '../load-balancers/ElbTags';
import { validatePort } from '../load-balancers/listener-protocols';
import { useLoadBalancingMutation } from '../load-balancers/load-balancers-queries';
import {
  LoadBalancerTagsSection,
  nameConstraint,
  tagLines,
  validateElbName,
} from '../load-balancers/LoadBalancerFormSections';
import { validatePlainTags } from '../shared/plain-tags';
import {
  defaultHealthCheck,
  HealthCheckFields,
  isGrpc,
  toHealthCheckInput,
  validateHealthCheck,
  type HealthCheckDraft,
} from './HealthCheckFields';
import {
  NO_TARGETS,
  RegisterTargetsStep,
  type TargetsDraft,
  validateTargets,
} from './RegisterTargetsStep';
import { isSingleTargetType, toSingleTarget } from './SingleTargetField';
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
  hasTargetOptimizer: boolean;
  targetControlPort: string;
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
  hasTargetOptimizer: false,
  targetControlPort: '',
  healthCheck: defaultHealthCheck({ targetType: 'instance', protocol: 'HTTP' }),
  tags: [],
};

function isHttp(protocol: string): boolean {
  return protocol === 'HTTP' || protocol === 'HTTPS';
}

function protocolsFor(targetType: TargetType): readonly string[] {
  return targetType === 'alb' ? ['TCP'] : PROTOCOLS;
}

/** Only Application Load Balancers limit the requests of instances and IP addresses. */
function offersTargetOptimizer(settings: Settings): boolean {
  return !isSingleTargetType(settings.targetType) && isHttp(settings.protocol);
}

function usesTargetOptimizer(settings: Settings): boolean {
  return offersTargetOptimizer(settings) && settings.hasTargetOptimizer;
}

function validateSettings(settings: Settings) {
  const isLambda = settings.targetType === 'lambda';
  return {
    name: validateElbName(settings.name, 'target group'),
    port: isLambda ? undefined : validatePort(settings.port),
    vpc: isLambda || settings.vpcId ? undefined : 'Choose a VPC.',
    targetControlPort: usesTargetOptimizer(settings)
      ? validatePort(settings.targetControlPort)
      : undefined,
    healthCheck: validateHealthCheck(settings.healthCheck, settings),
    tags: validatePlainTags(settings.tags),
  };
}

function hasSettingsErrors(errors: ReturnType<typeof validateSettings>): boolean {
  return (
    Boolean(errors.name || errors.port || errors.vpc || errors.targetControlPort) ||
    Object.keys(errors.healthCheck).length > 0 ||
    errors.tags.some(Boolean)
  );
}

function TargetOptimizerSection({
  settings,
  onChange,
  errorText,
}: {
  settings: Settings;
  onChange: (changes: Partial<Settings>) => void;
  errorText?: string;
}) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Limits how many requests each target handles at a time. It needs the target optimizer agent on every target."
        >
          Target optimizer - <i>optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        <RadioGroup
          ariaLabel="Target optimizer"
          value={settings.hasTargetOptimizer ? 'on' : 'off'}
          onChange={({ detail }) => onChange({ hasTargetOptimizer: detail.value === 'on' })}
          items={[
            { value: 'off', label: 'Off' },
            { value: 'on', label: 'On' },
          ]}
        />
        {settings.hasTargetOptimizer && (
          <FormField
            label="Target control port"
            controlId="target-control-port"
            description="The port on which the agent and the load balancer exchange management traffic. It can't be changed later."
            constraintText="1-65535"
            errorText={errorText}
          >
            <Input
              controlId="target-control-port"
              type="number"
              inputMode="numeric"
              value={settings.targetControlPort}
              onChange={({ detail }) => onChange({ targetControlPort: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

function SettingsStep({
  settings,
  onChange,
  showErrors,
  takenError,
}: {
  settings: Settings;
  onChange: (settings: Settings) => void;
  showErrors: boolean;
  takenError?: string;
}) {
  const errors = validateSettings(settings);
  const update = (changes: Partial<Settings>) => onChange({ ...settings, ...changes });
  const isLambda = settings.targetType === 'lambda';

  function changeProtocol(protocol: string): void {
    update({
      protocol,
      port: protocol === 'GENEVE' ? GENEVE_PORT : settings.port,
      healthCheck: defaultHealthCheck({ ...settings, protocol }),
    });
  }

  function changeTargetType(targetType: TargetType): void {
    const protocol = protocolsFor(targetType).includes(settings.protocol)
      ? settings.protocol
      : (protocolsFor(targetType)[0] ?? 'TCP');
    update({
      targetType,
      protocol,
      healthCheck: defaultHealthCheck({ ...settings, targetType, protocol }),
    });
  }

  function changeProtocolVersion(protocolVersion: string): void {
    const target = { ...settings, protocolVersion };
    const { path, successCodes } = defaultHealthCheck(target);
    update({
      protocolVersion,
      healthCheck:
        isGrpc(target) === isGrpc(settings)
          ? settings.healthCheck
          : { ...settings.healthCheck, path, successCodes },
    });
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
          <ElbNameField
            label="Target group name"
            controlId="target-group-name"
            description="Name must be unique per Region per AWS account."
            constraintText={nameConstraint(settings.name)}
            value={settings.name}
            onChange={(name) => update({ name })}
            errorText={showErrors ? errors.name : undefined}
            takenError={takenError}
          />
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
                onChange={({ detail }) => changeProtocolVersion(detail.value)}
                items={PROTOCOL_VERSIONS}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      {offersTargetOptimizer(settings) && (
        <TargetOptimizerSection
          settings={settings}
          onChange={update}
          errorText={showErrors ? errors.targetControlPort : undefined}
        />
      )}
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
          target={settings}
          value={settings.healthCheck}
          onChange={(healthCheck) => update({ healthCheck })}
          errors={showErrors ? errors.healthCheck : {}}
        />
      </Container>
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
            {offersTargetOptimizer(settings) &&
              line(
                'Target optimizer',
                settings.hasTargetOptimizer
                  ? `On, target control port ${settings.targetControlPort}`
                  : 'Off',
              )}
          </SpaceBetween>
          <SpaceBetween size="xxs">
            <Box variant="awsui-key-label">Health checks</Box>
            {isLambda && line('Health checks', healthCheck.enabled ? 'Enabled' : 'Disabled')}
            {healthCheck.enabled !== false && (
              <SpaceBetween size="xxs">
                {!isLambda && line('Protocol', healthCheck.protocol)}
                {healthCheck.path !== undefined && line('Path', healthCheck.path)}
                {!isLambda &&
                  line(
                    'Port',
                    healthCheck.port === 'traffic-port' ? 'Traffic port' : healthCheck.port,
                  )}
                {line('Healthy threshold', healthCheck.healthyThreshold)}
                {line('Unhealthy threshold', healthCheck.unhealthyThreshold)}
                {line('Timeout', `${healthCheck.timeout} seconds`)}
                {line('Interval', `${healthCheck.interval} seconds`)}
              </SpaceBetween>
            )}
          </SpaceBetween>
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
              {target.port === undefined ? target.id : `${target.id}:${target.port}`}
            </Box>
          ))
        )}
      </Container>
    </SpaceBetween>
  );
}

function collectTargets(settings: Settings, draft: TargetsDraft): TargetInput[] {
  if (!isSingleTargetType(settings.targetType)) return draft.pending;
  if (!draft.singleTargetId.trim()) return [];
  return [toSingleTarget(settings.targetType, draft.singleTargetId, Number(settings.port))];
}

export function CreateTargetGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [settings, setSettings] = useState<Settings>(INITIAL_SETTINGS);
  const [targetsDraft, setTargetsDraft] = useState<TargetsDraft>(NO_TARGETS);
  const wizard = useRef<HTMLDivElement>(null);
  const [activeStepIndex, setActiveStepIndex] = useState(STEP_SETTINGS);
  const [showErrors, setShowErrors] = useState(false);
  const create = useLoadBalancingMutation((input: CreateTargetGroupInput) =>
    targetGroupsApi.createTargetGroup(input),
  );

  const targets = collectTargets(settings, targetsDraft);

  /** Targets belong to a type and a VPC, so a change of either starts step 2 again. */
  function changeSettings(next: Settings): void {
    if (next.targetType !== settings.targetType || next.vpcId !== settings.vpcId) {
      setTargetsDraft(NO_TARGETS);
    }
    setSettings(next);
  }

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    const firstStepWithErrors = hasSettingsErrors(validateSettings(settings))
      ? STEP_SETTINGS
      : validateTargets(settings.targetType, targetsDraft)
        ? STEP_TARGETS
        : undefined;
    const isBlocked = firstStepWithErrors !== undefined && requestedStepIndex > firstStepWithErrors;
    setShowErrors(isBlocked);
    setActiveStepIndex(isBlocked ? firstStepWithErrors : requestedStepIndex);
  }

  function submit(): void {
    const isLambda = settings.targetType === 'lambda';
    create.mutate(
      {
        name: settings.name,
        targetType: settings.targetType,
        protocol: isLambda ? undefined : settings.protocol,
        port: isLambda ? undefined : Number(settings.port),
        protocolVersion:
          !isLambda && isHttp(settings.protocol) ? settings.protocolVersion : undefined,
        ipAddressType: isSingleTargetType(settings.targetType) ? undefined : settings.ipAddressType,
        vpcId: isLambda ? undefined : (settings.vpcId ?? undefined),
        healthCheck: toHealthCheckInput(settings.healthCheck),
        targetControlPort: usesTargetOptimizer(settings)
          ? Number(settings.targetControlPort)
          : undefined,
        tags: fromTagDrafts(settings.tags),
        targets,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully created target group: ${settings.name}`,
          });
          navigate(ec2Paths.targetGroup(settings.name));
        },
        onError: (error) => {
          if (!isNameTaken(error)) {
            reportError(error, 'Failed to create target group');
            return;
          }
          setActiveStepIndex(STEP_SETTINGS);
          if (wizard.current) focusInvalidField(wizard.current);
        },
      },
    );
  }

  return (
    <div ref={wizard}>
      <FormWizard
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
              <SettingsStep
                settings={settings}
                onChange={changeSettings}
                showErrors={showErrors}
                takenError={takenNameError(create, settings.name)}
              />
            ),
          },
          {
            title: 'Register targets',
            isOptional: true,
            content: (
              <RegisterTargetsStep
                settings={settings}
                draft={targetsDraft}
                onChange={setTargetsDraft}
                showErrors={showErrors}
              />
            ),
          },
          {
            title: 'Review and create',
            content: (
              <ReviewStep settings={settings} pending={targets} onEdit={setActiveStepIndex} />
            ),
          },
        ]}
      />
    </div>
  );
}
