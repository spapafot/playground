import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useWebAclOptions } from '../../../components/web-acl-options';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { useCreateDistribution } from '../../cloudfront/cloudfront-queries';
import { plural } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  isCertificateRefused,
  refusedCertificateErrors,
  withCertificateErrors,
} from './certificate-draft';
import { useSecurityGroupOptions, useSubnets } from '../shared/network-queries';
import { useTargetGroups } from '../target-groups/target-groups-queries';
import { validatePlainTags } from '../shared/plain-tags';
import { isNameTaken, takenNameError } from './ElbNameField';
import { fromTagDrafts } from './ElbTags';
import {
  emptyListenerDraft,
  hasMessages,
  toListenerInput,
  validateListener,
  type ListenerDraft,
  type ListenerErrors,
} from './listener-draft';
import { canOmitPublicIpv4, IpAddressTypeField, ipAddressTypeLabel } from './IpAddressTypeField';
import { ListenerFields } from './ListenerFields';
import { targetGroupProtocolsFor } from './listener-protocols';
import type {
  CreateLoadBalancerInput,
  Elbv2LoadBalancerType,
  LoadBalancerIpAddressType,
  LoadBalancerScheme,
} from './load-balancer-types';
import { canUseCloudFront, toDistributionInput } from './load-balancer-distribution';
import { loadBalancersApi } from './load-balancers-api';
import { useLoadBalancingMutation } from './load-balancers-queries';
import {
  HowItWorks,
  LoadBalancerNameField,
  LoadBalancerTagsSection,
  NetworkMappingSection,
  SchemeField,
  SecurityGroupsSection,
  SummarySection,
  tagLines,
  useDefaultSecurityGroup,
  validateElbName,
  zoneLines,
} from './LoadBalancerFormSections';
import {
  NO_FIREWALL,
  ServiceIntegrationsSection,
  validateFirewall,
  type FirewallDraft,
} from './ServiceIntegrationsSection';
import { TargetGroupField } from './TargetGroupField';
import { chosenSubnetIds, validateZones, withIpv6Only, type ZoneSubnets } from './ZoneSubnetsField';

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

/** One listener of the form; the key keeps its fields when another listener is removed. */
interface ListenerEntry {
  key: number;
  draft: ListenerDraft;
}

function validateEntries(entries: readonly ListenerEntry[]): ListenerErrors[] {
  return entries.map((entry, index) =>
    validateListener(
      entry.draft,
      new Set(entries.slice(0, index).map((earlier) => Number(earlier.draft.port))),
    ),
  );
}

/** Target groups belong to a VPC, so a new VPC clears the ones chosen before. */
function withoutTargetGroups(draft: ListenerDraft): ListenerDraft {
  return {
    ...draft,
    action: {
      ...draft.action,
      targetGroups: draft.action.targetGroups.map((group) => ({ ...group, arn: null })),
    },
  };
}

function ListenerContainer({
  type,
  vpcId,
  entry,
  index,
  canRemove,
  errors,
  onChange,
  onRemove,
}: {
  type: Elbv2LoadBalancerType;
  vpcId: string | null;
  entry: ListenerEntry;
  index: number;
  canRemove: boolean;
  errors: ListenerErrors;
  onChange: (draft: ListenerDraft) => void;
  onRemove: () => void;
}) {
  const label = `${entry.draft.protocol}:${entry.draft.port}`;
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
      <ListenerFields
        idPrefix={`listener-${entry.key}`}
        type={type}
        vpcId={vpcId}
        draft={entry.draft}
        errors={errors}
        onChange={onChange}
      />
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
  const [ipAddressType, setIpAddressType] = useState<LoadBalancerIpAddressType>('ipv4');
  const [vpcId, setVpcId] = useState<string | null>(null);
  const subnets = useSubnets(vpcId ?? undefined);
  const [zones, setZones] = useState<ZoneSubnets>({});
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const groups = useSecurityGroupOptions(vpcId ?? undefined);
  const webAcls = useWebAclOptions('REGIONAL', type === 'application');
  const [nextKey, setNextKey] = useState(1);
  const [listeners, setListeners] = useState<ListenerEntry[]>([
    { key: 0, draft: emptyListenerDraft(type) },
  ]);
  const [firewall, setFirewall] = useState<FirewallDraft>(NO_FIREWALL);
  const [wantsCloudFront, setWantsCloudFront] = useState(false);
  const hasCloudFront = wantsCloudFront && canUseCloudFront(scheme);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const createDistribution = useCreateDistribution();
  /** Answers why the distribution is missing: the load balancer is there without it. */
  const create = useLoadBalancingMutation(
    async (input: CreateLoadBalancerInput): Promise<ApiError | null> => {
      const loadBalancer = await loadBalancersApi.createLoadBalancer(input);
      if (!hasCloudFront) return null;
      try {
        await createDistribution.mutateAsync(
          toDistributionInput(
            loadBalancer,
            input.listeners.map(({ protocol }) => protocol),
          ),
        );
        return null;
      } catch (error) {
        return error as ApiError;
      }
    },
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
  const firewallError = validateFirewall(firewall);
  const listenerErrors = validateEntries(listeners);
  const tagErrors = validatePlainTags(tags);
  const hasErrors =
    Boolean(nameError || zonesError || groupsError || firewallError) ||
    listenerErrors.some(hasMessages) ||
    tagErrors.some(Boolean);

  function changeScheme(next: LoadBalancerScheme): void {
    setScheme(next);
    if (ipAddressType === 'dualstack-without-public-ipv4' && !canOmitPublicIpv4(type, next)) {
      setIpAddressType('dualstack');
    }
  }

  function changeIpAddressType(next: LoadBalancerIpAddressType): void {
    setIpAddressType(next);
    if (next !== 'ipv4') setZones(withIpv6Only(zones, subnets.data ?? []));
  }

  function updateListener(key: number, draft: ListenerDraft): void {
    setListeners(listeners.map((entry) => (entry.key === key ? { key, draft } : entry)));
  }

  function addListener(): void {
    setListeners([...listeners, { key: nextKey, draft: emptyListenerDraft(type, '') }]);
    setNextKey(nextKey + 1);
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    if (hasErrors) return;
    create.mutate(
      {
        name,
        type,
        scheme: config.hasScheme ? scheme : undefined,
        ipAddressType,
        subnetIds: chosenSubnetIds(zones),
        securityGroupIds: config.securityGroups ? groupIds : [],
        listeners: listeners.map((entry) => toListenerInput(entry.draft)),
        webAclArn: firewall.isOn ? (firewall.webAclArn ?? undefined) : undefined,
        tags: fromTagDrafts(tags),
      },
      {
        onSuccess: (distributionError) => {
          notify({ type: 'success', content: `Successfully created load balancer: ${name}` });
          if (distributionError) {
            reportError(
              distributionError,
              `The load balancer ${name} is there without a CloudFront distribution`,
            );
          }
          navigate(ec2Paths.loadBalancer(name));
        },
        onError: (error) => {
          if (isNameTaken(error) || isCertificateRefused(error)) focusInvalidField(form);
          else reportError(error, 'Failed to create load balancer');
        },
      },
    );
  }

  const targetGroupNames = (draft: ListenerDraft) =>
    draft.action.targetGroups
      .map(({ arn }) => targetGroups.data?.find((group) => group.arn === arn)?.name)
      .filter((groupName) => groupName !== undefined)
      .join(', ');
  const actionSummary = (draft: ListenerDraft) => {
    if (draft.action.type === 'redirect') return 'Redirect to URL';
    if (draft.action.type === 'fixed-response') return 'Return fixed response';
    return targetGroupNames(draft) || 'Forward to target group';
  };
  const webAclName = webAcls.data?.find((webAcl) => webAcl.arn === firewall.webAclArn)?.name;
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
                takenError={takenNameError(create, name)}
              />
              {config.hasScheme && (
                <SchemeField
                  value={scheme}
                  onChange={changeScheme}
                  internalNote={config.internalNote}
                />
              )}
              <IpAddressTypeField
                description={config.ipAddressTypeDescription}
                type={type}
                scheme={config.hasScheme ? scheme : null}
                value={ipAddressType}
                onChange={changeIpAddressType}
              />
            </SpaceBetween>
          </Container>
          <NetworkMappingSection
            description="The load balancer routes traffic to targets in the selected subnets, and in accordance with your IP address settings."
            vpcDescription={config.vpcDescription}
            zonesDescription={config.zonesDescription}
            vpcId={vpcId}
            onVpcChange={(next) => {
              setVpcId(next);
              setListeners(
                listeners.map(({ key, draft }) => ({ key, draft: withoutTargetGroups(draft) })),
              );
            }}
            zones={zones}
            onZonesChange={setZones}
            zonesError={hasSubmitted ? zonesError : undefined}
            requiresIpv6={ipAddressType !== 'ipv4'}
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
                {listeners.map((entry, index) => (
                  <ListenerContainer
                    key={entry.key}
                    type={type}
                    vpcId={vpcId}
                    entry={entry}
                    index={index}
                    canRemove={listeners.length > 1}
                    errors={
                      hasSubmitted
                        ? withCertificateErrors(
                            listenerErrors[index] ?? {},
                            refusedCertificateErrors(
                              create.error,
                              create.variables?.listeners[index],
                              entry.draft.certificate,
                              `listeners.${index}.`,
                            ),
                          )
                        : {}
                    }
                    onChange={(draft) => updateListener(entry.key, draft)}
                    onRemove={() =>
                      setListeners(listeners.filter((other) => other.key !== entry.key))
                    }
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
                    You can add up to {plural(MAX_LISTENERS - listeners.length, 'more listener')}.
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
                  selectedArn={listeners[0]?.draft.action.targetGroups[0]?.arn ?? null}
                  onChange={(arn) =>
                    setListeners(
                      listeners.map(({ key, draft }) => ({
                        key,
                        draft: {
                          ...draft,
                          action: { ...draft.action, targetGroups: [{ arn, weight: '1' }] },
                        },
                      })),
                    )
                  }
                  errorText={
                    hasSubmitted ? listenerErrors[0]?.action?.targetGroups?.[0]?.arn : undefined
                  }
                />
              </SpaceBetween>
            </Container>
          )}
          <LoadBalancerTagsSection tags={tags} onChange={setTags} showErrors={hasSubmitted} />
          {type === 'application' && (
            <ServiceIntegrationsSection
              cloudFront={{ isOn: wantsCloudFront, isAvailable: canUseCloudFront(scheme) }}
              onCloudFrontChange={setWantsCloudFront}
              firewall={firewall}
              onChange={setFirewall}
              errorText={hasSubmitted ? firewallError : undefined}
            />
          )}
          <SummarySection
            columns={[
              {
                title: 'Basic configuration',
                lines: [
                  `Name: ${name || '-'}`,
                  ...(config.hasScheme
                    ? [`Scheme: ${scheme === 'internal' ? 'Internal' : 'Internet-facing'}`]
                    : []),
                  `IP address type: ${ipAddressTypeLabel(ipAddressType)}`,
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
                      ({ draft }) =>
                        `${draft.protocol}:${draft.port || '-'} | ${actionSummary(draft)}`,
                    ),
                  }
                : {
                    title: 'IP listener routing',
                    lines: [
                      'All IP packets across all ports',
                      'Forward to target group',
                      `Target group: ${(listeners[0] && targetGroupNames(listeners[0].draft)) || '-'}`,
                    ],
                  },
              ...(type === 'application'
                ? [
                    {
                      title: 'Service integrations',
                      lines: [
                        `Amazon CloudFront: ${hasCloudFront ? 'New distribution with a web ACL' : '-'}`,
                        `AWS WAF: ${firewall.isOn ? (webAclName ?? '-') : '-'}`,
                      ],
                    },
                  ]
                : []),
              { title: 'Tags', lines: tagLines(tags) },
            ]}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
