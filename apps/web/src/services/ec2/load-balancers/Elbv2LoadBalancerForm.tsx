import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import { useSecurityGroupOptions } from '../shared/network-queries';
import { useTargetGroups } from '../target-groups/target-groups-queries';
import { fromTagDrafts } from './ElbTags';
import {
  DEFAULT_LISTENER_PORT,
  LISTENER_PROTOCOLS,
  targetGroupProtocolsFor,
  validatePort,
} from './listener-protocols';
import type {
  CreateLoadBalancerInput,
  Elbv2LoadBalancerType,
  LoadBalancerScheme,
} from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useLoadBalancingMutation } from './load-balancers-queries';
import {
  HowItWorks,
  IpAddressTypeField,
  LoadBalancerNameField,
  LoadBalancerTagsSection,
  NetworkMappingSection,
  SchemeField,
  SecurityGroupsSection,
  SummarySection,
  tagLines,
  useDefaultSecurityGroup,
  validateElbName,
  validateZones,
  zoneLines,
  type ZoneSubnets,
} from './LoadBalancerFormSections';
import { TargetGroupField } from './TargetGroupField';

const MAX_LISTENERS = 50;

interface FormConfig {
  title: string;
  intro: string;
  howItWorks: string;
  steps: readonly string[];
  hasScheme: boolean;
  internalNote?: string;
  ipAddressTypeDescription: string;
  vpcDescription: string;
  zonesDescription: string;
  minZones: number;
  /** null: the form has no Security groups section. */
  securityGroups: { label: ReactNode; description?: string; required: boolean } | null;
}

const SECURITY_GROUPS_DESCRIPTION =
  'A security group is a set of firewall rules that control the traffic to your load balancer. Listed security groups are in the same VPC as you selected above. Selected security groups must include at least 1 inbound rule and 1 outbound rule to allow traffic to your load balancer.';
const VPC_TARGETS_NOTE = 'To confirm the VPC for your targets, view target groups.';

const FORM_CONFIG: Readonly<Record<Elbv2LoadBalancerType, FormConfig>> = {
  application: {
    title: 'Create Application Load Balancer',
    intro:
      'The Application Load Balancer distributes incoming HTTP and HTTPS traffic across multiple targets such as Amazon EC2 instances, microservices, and containers, based on request attributes. When the load balancer receives a connection request, it evaluates the listener rules in priority order to determine which rule to apply, and if applicable, it selects a target from the target group for the rule action.',
    howItWorks: 'How Application Load Balancers work',
    steps: [
      'Clients make requests to your application.',
      'The listeners in your load balancer receive requests matching the protocol and port that you configure.',
      'The receiving listener evaluates the incoming request against the rules you specify, and if applicable, routes the request to the appropriate target group. You can use an HTTPS listener to offload the work of TLS encryption and decryption to your load balancer.',
      'Healthy targets in one or more target groups receive traffic based on the load balancing algorithm, and the routing rules you specify in the listener.',
    ],
    hasScheme: true,
    internalNote: 'Compatible with the IPv4 and Dualstack IP address types.',
    ipAddressTypeDescription:
      'Select the front-end IP address type to assign to the load balancer. The VPC and subnets mapped to this load balancer must include the selected IP address types. Public IPv4 addresses have an additional cost.',
    vpcDescription: `The load balancer will exist and scale within the selected VPC. The selected VPC is also where the load balancer targets must be hosted unless routing to Lambda or on-premises targets, or if using VPC peering. ${VPC_TARGETS_NOTE}`,
    zonesDescription:
      'Select at least two Availability Zones and a subnet for each zone. A load balancer node will be placed in each selected zone and will automatically scale in response to traffic. The load balancer routes traffic to targets in the selected Availability Zones only.',
    minZones: 2,
    securityGroups: { label: 'Security groups', required: true },
  },
  network: {
    title: 'Create Network Load Balancer',
    intro:
      'The Network Load Balancer distributes incoming TCP and UDP traffic across multiple targets such as Amazon EC2 instances, microservices, and containers. When the load balancer receives a connection request, it selects a target based on the protocol and port that are specified in the listener configuration, and the routing rule specified as the default action.',
    howItWorks: 'How Network Load Balancers work',
    steps: [
      'Clients make requests to your application.',
      'The load balancer receives the request either directly or through an endpoint for private connectivity (via AWS PrivateLink).',
      'The listeners in your load balancer receive requests of matching protocol and port, and route these requests based on the default action that you specify. You can use a TLS listener to offload the work of encryption and decryption to your load balancer.',
      'Healthy targets in one or more target groups receive traffic according to the flow hash algorithm.',
    ],
    hasScheme: true,
    ipAddressTypeDescription:
      'Select the front-end IP address type to assign to the load balancer. The VPC and subnets mapped to this load balancer must include the selected IP address types.',
    vpcDescription: `The load balancer will exist and scale within the selected VPC. The selected VPC is also where the load balancer targets must be hosted unless routing to on-premises targets or if using VPC peering. ${VPC_TARGETS_NOTE}`,
    zonesDescription:
      'Select one or more Availability Zones and corresponding subnets. Enabling multiple Availability Zones increases the fault tolerance of your applications. The load balancer routes traffic to targets in the selected Availability Zones only. Availability Zones that are not supported by the load balancer or the VPC are not available for selection.',
    minZones: 1,
    securityGroups: {
      label: (
        <>
          Security groups - <i>recommended</i>
        </>
      ),
      description:
        'Security groups support on Network Load Balancers can only be enabled at creation by including at least one security group. You can change security groups after creation. The security groups for your load balancer must allow it to communicate with registered targets on both the listener port and the health check port.',
      required: false,
    },
  },
  gateway: {
    title: 'Create Gateway Load Balancer',
    intro:
      'When you create a Gateway Load Balancer, you can deploy, scale, and manage third-party virtual appliances that support GENEVE (RFC 8926) such as firewalls and other security systems in the cloud. Gateway Load Balancers use Gateway Load Balancer endpoints to securely exchange traffic across VPC boundaries. Traffic to and from a Gateway Load Balancer endpoint is configured using route tables.',
    howItWorks: 'How Gateway Load Balancers work',
    steps: [
      'Clients make requests to your application.',
      'The load balancer receives the request based on the route table configurations that are set within your VPC, Internet Gateway, or Transit Gateway.',
      'The load balancer routes requests to a target group consisting of a scalable fleet of appliances (for example, firewalls, deep packet inspection systems, URL filtering systems etc.) to process traffic flows.',
      'The virtual appliance processes the traffic, and forwards it back to the load balancer, or drops the traffic based on its configuration. This type of load balancer acts as a bump-in-the-wire between the source and destination.',
      'The load balancer forwards the traffic to its destination.',
    ],
    hasScheme: false,
    ipAddressTypeDescription:
      'Select the front-end IP address type to assign to the load balancer. The VPC and subnets mapped to this load balancer must include the selected IP address types.',
    vpcDescription: `The load balancer will exist and scale within the selected VPC. The selected VPC is also where the load balancer security appliance targets must be hosted unless routing to on-premises targets or if using VPC peering. ${VPC_TARGETS_NOTE}`,
    zonesDescription:
      "Select the desired zones and corresponding subnets. Subnets can't be removed after the load balancer is created. The load balancer routes traffic to targets in the selected subnets. Availability Zones that are not supported by the load balancer or the VPC are disabled. At least one subnet must be specified.",
    minZones: 1,
    securityGroups: null,
  },
};

interface ListenerDraft {
  key: number;
  protocol: string;
  port: string;
  targetGroupArn: string | null;
}

interface ListenerErrors {
  port?: string;
  targetGroup?: string;
}

function validateListeners(
  listeners: readonly ListenerDraft[],
  hasPorts: boolean,
): ListenerErrors[] {
  return listeners.map((listener, index) => {
    const repeated = listeners.some(
      (other, otherIndex) => otherIndex < index && other.port === listener.port,
    );
    return {
      port: hasPorts
        ? (validatePort(listener.port) ??
          (repeated ? 'Each listener needs its own port.' : undefined))
        : undefined,
      targetGroup: listener.targetGroupArn ? undefined : 'Choose a target group.',
    };
  });
}

const FORWARD_DESCRIPTION = (
  <>
    Choose a target group and specify routing weight or{' '}
    <Link href={ec2Paths.createTargetGroup} external variant="primary" fontSize="inherit">
      create target group
    </Link>
    .
  </>
);

function ListenerContainer({
  type,
  vpcId,
  listener,
  index,
  canRemove,
  errors,
  onChange,
  onRemove,
}: {
  type: Elbv2LoadBalancerType;
  vpcId: string | null;
  listener: ListenerDraft;
  index: number;
  canRemove: boolean;
  errors: ListenerErrors;
  onChange: (listener: ListenerDraft) => void;
  onRemove: () => void;
}) {
  const label = `${listener.protocol}:${listener.port}`;
  const protocolOptions = LISTENER_PROTOCOLS[type].map((value) => ({ value, label: value }));
  return (
    <Container
      header={
        <Header
          variant="h3"
          actions={
            <Button
              formAction="none"
              disabled={!canRemove}
              ariaLabel={`Remove listener ${label} on row ${index + 1}`}
              onClick={onRemove}
            >
              Remove
            </Button>
          }
        >
          Listener {label}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SpaceBetween direction="horizontal" size="m">
          <FormField label="Protocol" controlId={`listener-${listener.key}-protocol`}>
            <Select
              controlId={`listener-${listener.key}-protocol`}
              options={protocolOptions}
              selectedOption={{ value: listener.protocol, label: listener.protocol }}
              onChange={({ detail }) =>
                onChange({
                  ...listener,
                  protocol: detail.selectedOption.value ?? listener.protocol,
                  targetGroupArn: null,
                })
              }
            />
          </FormField>
          <FormField
            label="Port"
            controlId={`listener-${listener.key}-port`}
            constraintText="1-65535"
            errorText={errors.port}
          >
            <Input
              controlId={`listener-${listener.key}-port`}
              type="number"
              inputMode="numeric"
              value={listener.port}
              onChange={({ detail }) => onChange({ ...listener, port: detail.value })}
            />
          </FormField>
        </SpaceBetween>
        {type === 'application' && (
          <FormField
            label="Default action"
            info={<InfoLink topic="Default action" />}
            description="The default action is used if no other rules apply. Choose the default action for traffic on this listener."
            stretch
          >
            <Tiles
              ariaLabel="Routing action"
              value="forward"
              items={[{ value: 'forward', label: 'Forward to target groups' }]}
            />
          </FormField>
        )}
        <TargetGroupField
          controlId={`listener-${listener.key}-target-group`}
          label="Forward to target group"
          description={FORWARD_DESCRIPTION}
          vpcId={vpcId}
          protocols={targetGroupProtocolsFor(type, listener.protocol)}
          includeLambda={type === 'application'}
          selectedArn={listener.targetGroupArn}
          onChange={(targetGroupArn) => onChange({ ...listener, targetGroupArn })}
          errorText={errors.targetGroup}
        />
      </SpaceBetween>
    </Container>
  );
}

/** The Application, Network and Gateway create forms, which share most sections. */
export function Elbv2LoadBalancerForm({ type }: { type: Elbv2LoadBalancerType }) {
  const config = FORM_CONFIG[type];
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const targetGroups = useTargetGroups();
  const [name, setName] = useState('');
  const [scheme, setScheme] = useState<LoadBalancerScheme>('internet-facing');
  const [vpcId, setVpcId] = useState<string | null>(null);
  const [zones, setZones] = useState<ZoneSubnets>({});
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const groups = useSecurityGroupOptions(vpcId ?? undefined);
  const [nextKey, setNextKey] = useState(1);
  const defaultProtocol = LISTENER_PROTOCOLS[type][0] ?? '';
  const [listeners, setListeners] = useState<ListenerDraft[]>([
    {
      key: 0,
      protocol: defaultProtocol,
      port: String(DEFAULT_LISTENER_PORT),
      targetGroupArn: null,
    },
  ]);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const create = useLoadBalancingMutation((input: CreateLoadBalancerInput) =>
    loadBalancersApi.createLoadBalancer(input),
  );
  useDefaultSecurityGroup(
    config.securityGroups ? vpcId : null,
    useCallback((ids: string[]) => setGroupIds(ids), []),
  );

  const hasPorts = type !== 'gateway';
  const nameError = validateElbName(name);
  const zonesError = validateZones(zones, config.minZones);
  const groupsError =
    config.securityGroups?.required && groupIds.length === 0
      ? 'Select at least one security group.'
      : undefined;
  const listenerErrors = validateListeners(listeners, hasPorts);
  const tagErrors = validateTags(tags);
  const hasErrors =
    Boolean(nameError || zonesError || groupsError) ||
    listenerErrors.some((errors) => errors.port || errors.targetGroup) ||
    tagErrors.some(Boolean);

  function updateListener(index: number, listener: ListenerDraft): void {
    setListeners(listeners.map((current, other) => (other === index ? listener : current)));
  }

  function addListener(): void {
    setListeners([
      ...listeners,
      { key: nextKey, protocol: defaultProtocol, port: '', targetGroupArn: null },
    ]);
    setNextKey(nextKey + 1);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors) return;
    const subnetIds = Object.entries(zones)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([, subnetId]) => subnetId ?? '');
    create.mutate(
      {
        name,
        type,
        scheme: config.hasScheme ? scheme : undefined,
        ipAddressType: 'ipv4',
        subnetIds,
        securityGroupIds: config.securityGroups ? groupIds : [],
        listeners: listeners.map((listener) => ({
          protocol: hasPorts ? listener.protocol : undefined,
          port: hasPorts ? Number(listener.port) : undefined,
          targetGroupArn: listener.targetGroupArn ?? '',
        })),
        tags: fromTagDrafts(tags),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created load balancer: ${name}` });
          navigate(ec2Paths.loadBalancer(name));
        },
        onError: (error) => reportError(error, 'Failed to create load balancer'),
      },
    );
  }

  const targetGroupName = (arn: string | null) =>
    targetGroups.data?.find((group) => group.arn === arn)?.name;
  const groupLines = groupIds.map((groupId) => {
    const group = groups.data?.find((candidate) => candidate.groupId === groupId);
    return group ? `${group.groupName} ${groupId}` : groupId;
  });

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <SpaceBetween size="m">
            <Header
              variant="h1"
              info={<InfoLink topic={config.title} />}
              description={config.intro}
            >
              {config.title}
            </Header>
            <HowItWorks title={config.howItWorks} steps={config.steps} />
          </SpaceBetween>
        }
        actions={
          <FormActions
            submitLabel="Create load balancer"
            isSubmitting={create.isPending}
            onCancel={() => navigate(ec2Paths.loadBalancers)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Basic configuration</Header>}>
            <SpaceBetween size="l">
              <LoadBalancerNameField
                value={name}
                onChange={setName}
                errorText={hasSubmitted ? nameError : undefined}
              />
              {config.hasScheme && (
                <SchemeField
                  value={scheme}
                  onChange={setScheme}
                  internalNote={config.internalNote}
                />
              )}
              <IpAddressTypeField description={config.ipAddressTypeDescription} />
            </SpaceBetween>
          </Container>
          <NetworkMappingSection
            description="The load balancer routes traffic to targets in the selected subnets, and in accordance with your IP address settings."
            vpcDescription={config.vpcDescription}
            zonesDescription={config.zonesDescription}
            vpcId={vpcId}
            onVpcChange={(next) => {
              setVpcId(next);
              setListeners(listeners.map((listener) => ({ ...listener, targetGroupArn: null })));
            }}
            zones={zones}
            onZonesChange={setZones}
            zonesError={hasSubmitted ? zonesError : undefined}
          />
          {config.securityGroups && (
            <SecurityGroupsSection
              label={config.securityGroups.label}
              description={SECURITY_GROUPS_DESCRIPTION}
              fieldDescription={config.securityGroups.description}
              vpcId={vpcId}
              groupIds={groupIds}
              onChange={setGroupIds}
              errorText={hasSubmitted ? groupsError : undefined}
            />
          )}
          {hasPorts ? (
            <Container
              header={
                <Header
                  variant="h2"
                  info={<InfoLink topic="Listeners and routing" />}
                  description="A listener is a process that checks for connection requests using the port and protocol you configure. The rules that you define for a listener determine how the load balancer routes requests to its registered targets."
                >
                  Listeners and routing
                </Header>
              }
            >
              <SpaceBetween size="l">
                {listeners.map((listener, index) => (
                  <ListenerContainer
                    key={listener.key}
                    type={type}
                    vpcId={vpcId}
                    listener={listener}
                    index={index}
                    canRemove={listeners.length > 1}
                    errors={hasSubmitted ? (listenerErrors[index] ?? {}) : {}}
                    onChange={(next) => updateListener(index, next)}
                    onRemove={() => setListeners(listeners.filter((_, other) => other !== index))}
                  />
                ))}
                <SpaceBetween size="xxs">
                  <Button
                    formAction="none"
                    disabled={listeners.length >= MAX_LISTENERS}
                    onClick={addListener}
                  >
                    Add listener
                  </Button>
                  <Box variant="small" color="text-body-secondary">
                    You can add up to {MAX_LISTENERS - listeners.length} more listeners.
                  </Box>
                </SpaceBetween>
              </SpaceBetween>
            </Container>
          ) : (
            <Container
              header={
                <Header
                  variant="h2"
                  info={<InfoLink topic="IP listener routing" />}
                  description="The IP listener for your Gateway Load Balancer checks for connection requests and forwards them to the specified target group. For successful delivery, ensure that your route table has an entry to your Gateway Load Balancer endpoint through the Amazon VPC console."
                >
                  IP listener routing
                </Header>
              }
            >
              <SpaceBetween size="m">
                <FormField
                  label="Default action"
                  info={<InfoLink topic="Default action" />}
                  description="Only target groups with GENEVE protocol are available for use with Gateway Load Balancers."
                  controlId="gateway-forward-to"
                >
                  <Select
                    controlId="gateway-forward-to"
                    disabled
                    options={[{ value: 'forward', label: 'Forward to' }]}
                    selectedOption={{ value: 'forward', label: 'Forward to' }}
                    onChange={() => {}}
                  />
                </FormField>
                <TargetGroupField
                  controlId="gateway-target-group"
                  vpcId={vpcId}
                  protocols={targetGroupProtocolsFor('gateway', undefined)}
                  selectedArn={listeners[0]?.targetGroupArn ?? null}
                  onChange={(targetGroupArn) =>
                    setListeners(listeners.map((listener) => ({ ...listener, targetGroupArn })))
                  }
                  errorText={hasSubmitted ? listenerErrors[0]?.targetGroup : undefined}
                />
              </SpaceBetween>
            </Container>
          )}
          <LoadBalancerTagsSection tags={tags} onChange={setTags} showErrors={hasSubmitted} />
          <SummarySection
            columns={[
              {
                title: 'Basic configuration',
                lines: [
                  `Name: ${name || '-'}`,
                  ...(config.hasScheme
                    ? [`Scheme: ${scheme === 'internal' ? 'Internal' : 'Internet-facing'}`]
                    : []),
                  'IP address type: IPv4',
                ],
              },
              {
                title: 'Network mapping',
                lines: [`VPC: ${vpcId ?? '-'}`, ...zoneLines(zones)],
              },
              ...(config.securityGroups
                ? [{ title: 'Security groups', lines: groupLines.length > 0 ? groupLines : ['-'] }]
                : []),
              hasPorts
                ? {
                    title: 'Listeners and routing',
                    lines: listeners.map(
                      (listener) =>
                        `${listener.protocol}:${listener.port || '-'} | ${
                          targetGroupName(listener.targetGroupArn) ?? 'Forward to target group'
                        }`,
                    ),
                  }
                : {
                    title: 'IP listener routing',
                    lines: [
                      'All IP packets across all ports',
                      'Forward to target group',
                      `Target group: ${targetGroupName(listeners[0]?.targetGroupArn ?? null) ?? '-'}`,
                    ],
                  },
              { title: 'Tags', lines: tagLines(tags) },
            ]}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
