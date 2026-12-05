import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import { useSecurityGroupOptions } from '../shared/network-queries';
import {
  ClassicHealthCheckFields,
  DEFAULT_CLASSIC_HEALTH_CHECK,
  pingTarget,
  toClassicHealthCheck,
  validateClassicHealthCheck,
} from './ClassicHealthCheckFields';
import { CLASSIC_PROTOCOLS } from './ClassicTabs';
import { fromTagDrafts } from './ElbTags';
import { InstancePickerModal, InstanceTable } from './InstancePicker';
import { DEFAULT_LISTENER_PORT, validatePort } from './listener-protocols';
import type { CreateClassicLoadBalancerInput, LoadBalancerScheme } from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useInstanceOptions, useLoadBalancingMutation } from './load-balancers-queries';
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
  validateZones,
  zoneLines,
  type ZoneSubnets,
} from './LoadBalancerFormSections';

const MAX_LISTENERS = 100;
const DEFAULT_DRAINING_TIMEOUT = '300';
const MIN_DRAINING_TIMEOUT = 1;
const MAX_DRAINING_TIMEOUT = 3600;

const STEPS = [
  'Clients make requests to your application.',
  'The listeners in your load balancer receive requests matching their protocol and port.',
  'The receiving listener forwards requests to healthy registered instances using the routing algorithm of the listener protocol. You configure the health checks that monitor the health of the registered instances.',
  'The healthy instances receive traffic. You can register or deregister instances to your load balancer either manually or by way of an autoscaling group without disrupting the overall flow of requests to your application.',
];

interface ClassicListenerDraft {
  key: number;
  protocol: string;
  port: string;
  instanceProtocol: string;
  instancePort: string;
}

function listenerErrors(listeners: readonly ClassicListenerDraft[]) {
  return listeners.map((listener, index) => ({
    port:
      validatePort(listener.port) ??
      (listeners.some((other, otherIndex) => otherIndex < index && other.port === listener.port)
        ? 'Each listener needs its own port.'
        : undefined),
    instancePort: validatePort(listener.instancePort),
  }));
}

function validateDrainingTimeout(text: string): string | undefined {
  const value = Number(text);
  return text.trim() !== '' &&
    Number.isInteger(value) &&
    value >= MIN_DRAINING_TIMEOUT &&
    value <= MAX_DRAINING_TIMEOUT
    ? undefined
    : 'Valid values: 1-3600 (integers only)';
}

export function CreateClassicLoadBalancerPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const allInstances = useInstanceOptions();
  const [name, setName] = useState('');
  const [scheme, setScheme] = useState<LoadBalancerScheme>('internet-facing');
  const [vpcId, setVpcId] = useState<string | null>(null);
  const [zones, setZones] = useState<ZoneSubnets>({});
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const groups = useSecurityGroupOptions(vpcId ?? undefined);
  const [nextKey, setNextKey] = useState(1);
  const [listeners, setListeners] = useState<ClassicListenerDraft[]>([
    {
      key: 0,
      protocol: 'HTTP',
      port: String(DEFAULT_LISTENER_PORT),
      instanceProtocol: 'HTTP',
      instancePort: String(DEFAULT_LISTENER_PORT),
    },
  ]);
  const [healthCheck, setHealthCheck] = useState(DEFAULT_CLASSIC_HEALTH_CHECK);
  const [instanceIds, setInstanceIds] = useState<string[]>([]);
  const [selectedInstanceIds, setSelectedInstanceIds] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [crossZone, setCrossZone] = useState(true);
  const [draining, setDraining] = useState(true);
  const [drainingTimeout, setDrainingTimeout] = useState(DEFAULT_DRAINING_TIMEOUT);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const create = useLoadBalancingMutation((input: CreateClassicLoadBalancerInput) =>
    loadBalancersApi.createClassicLoadBalancer(input),
  );
  useDefaultSecurityGroup(
    vpcId,
    useCallback((ids: string[]) => setGroupIds(ids), []),
  );

  const nameError = validateElbName(name);
  const zonesError = validateZones(zones, 1);
  const groupsError = groupIds.length === 0 ? 'Select at least one security group.' : undefined;
  const errorsByListener = listenerErrors(listeners);
  const healthCheckErrors = validateClassicHealthCheck(healthCheck);
  const drainingError = draining ? validateDrainingTimeout(drainingTimeout) : undefined;
  const tagErrors = validateTags(tags);
  const hasErrors =
    Boolean(nameError || zonesError || groupsError || drainingError) ||
    errorsByListener.some((errors) => errors.port || errors.instancePort) ||
    Object.keys(healthCheckErrors).length > 0 ||
    tagErrors.some(Boolean);
  const chosenInstances = (allInstances.data ?? []).filter((instance) =>
    instanceIds.includes(instance.instanceId),
  );

  function updateListener(index: number, changes: Partial<ClassicListenerDraft>): void {
    setListeners(
      listeners.map((listener, other) =>
        other === index ? { ...listener, ...changes } : listener,
      ),
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors) return;
    create.mutate(
      {
        name,
        scheme,
        subnetIds: Object.values(zones).map((subnetId) => subnetId ?? ''),
        securityGroupIds: groupIds,
        listeners: listeners.map((listener) => ({
          protocol: listener.protocol,
          port: Number(listener.port),
          instanceProtocol: listener.instanceProtocol,
          instancePort: Number(listener.instancePort),
        })),
        healthCheck: toClassicHealthCheck(healthCheck),
        instanceIds,
        attributes: {
          crossZoneLoadBalancing: crossZone,
          connectionDraining: {
            enabled: draining,
            timeout: Number(drainingTimeout) || Number(DEFAULT_DRAINING_TIMEOUT),
          },
        },
        tags: fromTagDrafts(tags),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created load balancer: ${name}` });
          navigate(ec2Paths.loadBalancer(name, { classic: true }));
        },
        onError: (error) => reportError(error, 'Failed to create load balancer'),
      },
    );
  }

  const protocolOptions = CLASSIC_PROTOCOLS.map((value) => ({ value, label: value }));
  const groupLines = groupIds.map((groupId) => {
    const group = groups.data?.find((candidate) => candidate.groupId === groupId);
    return group ? `${group.groupName} ${groupId}` : groupId;
  });

  return (
    <>
      <form onSubmit={submit}>
        <Form
          header={
            <SpaceBetween size="m">
              <Header
                variant="h1"
                info={<InfoLink topic="Create Classic Load Balancer" />}
                description="The Classic Load Balancer distributes incoming application traffic across multiple EC2 instance targets in multiple Availability Zones. This increases the fault tolerance of your applications. Elastic Load Balancing detects unhealthy instances and routes traffic only to healthy instances."
              >
                Create Classic Load Balancer
              </Header>
              <HowItWorks title="How Classic Load Balancers work" steps={STEPS} />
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
                <SchemeField value={scheme} onChange={setScheme} />
              </SpaceBetween>
            </Container>
            <NetworkMappingSection
              description="The load balancer routes traffic to targets in the selected subnets, and in accordance with your network settings."
              vpcDescription="Select the virtual private cloud (VPC) for your targets. The selected VPC cannot be changed after the load balancer is created."
              zonesDescription="Select at least one Availability Zone and one subnet for each zone. We recommend selecting at least two Availability Zones. The load balancer will route traffic only to targets in the selected Availability Zones. Availability Zones that are not supported by the load balancer or the VPC are not available for selection."
              vpcId={vpcId}
              onVpcChange={(next) => {
                setVpcId(next);
                setInstanceIds([]);
              }}
              zones={zones}
              onZonesChange={setZones}
              zonesError={hasSubmitted ? zonesError : undefined}
            />
            <SecurityGroupsSection
              label="Security groups"
              description="A security group is a set of firewall rules that control the traffic to your load balancer. Select an existing security group, or you can create a new security group."
              vpcId={vpcId}
              groupIds={groupIds}
              onChange={setGroupIds}
              errorText={hasSubmitted ? groupsError : undefined}
            />
            <Container
              header={
                <Header
                  variant="h2"
                  info={<InfoLink topic="Listeners and routing" />}
                  description="A listener is a process that checks for connection requests using the protocol and port you configure. The settings you define for a listener determine how the load balancer routes requests to its registered targets."
                >
                  Listeners and routing
                </Header>
              }
            >
              <SpaceBetween size="l">
                {listeners.map((listener, index) => {
                  const label = `${listener.protocol}:${listener.port}`;
                  const errors: { port?: string; instancePort?: string } =
                    (hasSubmitted && errorsByListener[index]) || {};
                  return (
                    <Container
                      key={listener.key}
                      header={
                        <Header
                          variant="h3"
                          description={`Instance ${listener.instanceProtocol}:${listener.instancePort}`}
                          actions={
                            <Button
                              formAction="none"
                              disabled={listeners.length === 1}
                              ariaLabel={`Remove listener ${label} on row ${index + 1}`}
                              onClick={() =>
                                setListeners(listeners.filter((_, other) => other !== index))
                              }
                            >
                              Remove
                            </Button>
                          }
                        >
                          Listener {label}
                        </Header>
                      }
                    >
                      <SpaceBetween direction="horizontal" size="m">
                        <FormField
                          label="Listener protocol"
                          controlId={`classic-${listener.key}-protocol`}
                        >
                          <Select
                            controlId={`classic-${listener.key}-protocol`}
                            options={protocolOptions}
                            selectedOption={{ value: listener.protocol, label: listener.protocol }}
                            onChange={({ detail }) =>
                              updateListener(index, {
                                protocol: detail.selectedOption.value ?? listener.protocol,
                              })
                            }
                          />
                        </FormField>
                        <FormField
                          label="Listener port"
                          controlId={`classic-${listener.key}-port`}
                          constraintText="1-65535"
                          errorText={errors.port}
                        >
                          <Input
                            controlId={`classic-${listener.key}-port`}
                            type="number"
                            value={listener.port}
                            onChange={({ detail }) => updateListener(index, { port: detail.value })}
                          />
                        </FormField>
                        <FormField
                          label="Instance protocol"
                          controlId={`classic-${listener.key}-instance-protocol`}
                        >
                          <Select
                            controlId={`classic-${listener.key}-instance-protocol`}
                            options={protocolOptions}
                            selectedOption={{
                              value: listener.instanceProtocol,
                              label: listener.instanceProtocol,
                            }}
                            onChange={({ detail }) =>
                              updateListener(index, {
                                instanceProtocol:
                                  detail.selectedOption.value ?? listener.instanceProtocol,
                              })
                            }
                          />
                        </FormField>
                        <FormField
                          label="Instance port"
                          controlId={`classic-${listener.key}-instance-port`}
                          constraintText="1-65535"
                          errorText={errors.instancePort}
                        >
                          <Input
                            controlId={`classic-${listener.key}-instance-port`}
                            type="number"
                            value={listener.instancePort}
                            onChange={({ detail }) =>
                              updateListener(index, { instancePort: detail.value })
                            }
                          />
                        </FormField>
                      </SpaceBetween>
                    </Container>
                  );
                })}
                <SpaceBetween size="xxs">
                  <Button
                    formAction="none"
                    disabled={listeners.length >= MAX_LISTENERS}
                    onClick={() => {
                      setListeners([
                        ...listeners,
                        {
                          key: nextKey,
                          protocol: 'HTTP',
                          port: '',
                          instanceProtocol: 'HTTP',
                          instancePort: '',
                        },
                      ]);
                      setNextKey(nextKey + 1);
                    }}
                  >
                    Add listener
                  </Button>
                  <Box variant="small" color="text-body-secondary">
                    You can add up to {MAX_LISTENERS - listeners.length} more listeners.
                  </Box>
                </SpaceBetween>
              </SpaceBetween>
            </Container>
            <Container
              header={
                <Header
                  variant="h2"
                  info={<InfoLink topic="Health checks" />}
                  description="Your load balancer automatically performs health checks to test the availability of all registered instances. Traffic is only routed to healthy instances, which is determined on their response to the health check."
                >
                  Health checks
                </Header>
              }
            >
              <ClassicHealthCheckFields
                value={healthCheck}
                onChange={setHealthCheck}
                errors={hasSubmitted ? healthCheckErrors : {}}
              />
            </Container>
            <InstanceTable
              instances={chosenInstances}
              selectedIds={selectedInstanceIds}
              onSelectionChange={setSelectedInstanceIds}
              header={
                <Header
                  variant="h2"
                  counter={`(${chosenInstances.length})`}
                  description="You can add instances to register as targets of the load balancer. Alternatively, after your load balancer is created, you can add it to an Amazon EC2 Auto Scaling group to ensure you maintain the correct number of instances to handle the load for your application. For maximum fault tolerance, we recommend maintaining approximately equivalent numbers of instances in each Availability Zone."
                  actions={
                    <SpaceBetween direction="horizontal" size="xs">
                      <Button
                        formAction="none"
                        disabled={selectedInstanceIds.length === 0}
                        onClick={() => {
                          setInstanceIds(
                            instanceIds.filter((id) => !selectedInstanceIds.includes(id)),
                          );
                          setSelectedInstanceIds([]);
                        }}
                      >
                        Remove
                      </Button>
                      <Button formAction="none" disabled={!vpcId} onClick={() => setPicking(true)}>
                        Add instances
                      </Button>
                    </SpaceBetween>
                  }
                >
                  Instances
                </Header>
              }
              empty={<EmptyState title="No instances added" description="" />}
            />
            <Container
              header={
                <Header
                  variant="h2"
                  description="Creating your load balancer using the console gives you the opportunity specify additional features at launch. You can also find and adjust these settings in the load balancer’s “Attributes” section after your load balancer is created."
                >
                  Attributes
                </Header>
              }
            >
              <SpaceBetween size="l">
                <Checkbox
                  checked={crossZone}
                  onChange={({ detail }) => setCrossZone(detail.checked)}
                  description="With cross-zone load balancing, each load balancer node for your Classic Load Balancer distributes requests evenly across the registered instances in all enabled Availability Zones. If cross-zone load balancing is disabled, each load balancer node distributes requests evenly across the registered instances in its Availability Zone only."
                >
                  Enable cross-zone load balancing
                </Checkbox>
                <Checkbox
                  checked={draining}
                  onChange={({ detail }) => setDraining(detail.checked)}
                  description="Applicable to instances that are deregistering, this feature allows existing connections to complete (during a specified draining interval) before reporting the instance as deregistered."
                >
                  Enable connection draining
                </Checkbox>
                {draining && (
                  <FormField
                    label="Timeout (draining interval)"
                    controlId="classic-create-draining-timeout"
                    description="The maximum time for the load balancer to allow existing connections to complete. When the maximum time limit is reached, the load balancer forcibly closes any remaining connections and reports the instance as deregistered."
                    constraintText="Valid values: 1-3600 (integers only)"
                    errorText={hasSubmitted ? drainingError : undefined}
                  >
                    <Input
                      controlId="classic-create-draining-timeout"
                      type="number"
                      value={drainingTimeout}
                      onChange={({ detail }) => setDrainingTimeout(detail.value)}
                    />
                  </FormField>
                )}
              </SpaceBetween>
            </Container>
            <LoadBalancerTagsSection tags={tags} onChange={setTags} showErrors={hasSubmitted} />
            <SummarySection
              attributesNote={null}
              columns={[
                {
                  title: 'Basic configuration',
                  lines: [
                    `Name: ${name || '-'}`,
                    `Scheme: ${scheme === 'internal' ? 'Internal' : 'Internet-facing'}`,
                  ],
                },
                { title: 'Network mapping', lines: [`VPC: ${vpcId ?? '-'}`, ...zoneLines(zones)] },
                { title: 'Security groups', lines: groupLines.length > 0 ? groupLines : ['-'] },
                {
                  title: 'Listeners and routing',
                  lines: listeners.map(
                    (listener) => `${listener.protocol}:${listener.port || '-'}`,
                  ),
                },
                {
                  title: 'Health checks',
                  lines: [
                    pingTarget(healthCheck),
                    `Timeout: ${healthCheck.timeout} seconds`,
                    `Interval: ${healthCheck.interval} seconds`,
                    `Unhealthy threshold: ${healthCheck.unhealthyThreshold}`,
                    `Healthy threshold: ${healthCheck.healthyThreshold}`,
                  ],
                },
                {
                  title: 'Instances',
                  lines: instanceIds.length > 0 ? instanceIds : ['No instances added yet'],
                },
                {
                  title: 'Attributes',
                  lines: [
                    `Cross-zone load balancing: ${crossZone ? 'On' : 'Off'}`,
                    `Connection draining: ${draining ? 'On' : 'Off'}`,
                    ...(draining
                      ? [`Connection draining timeout: ${drainingTimeout} seconds`]
                      : []),
                  ],
                },
                { title: 'Tags', lines: tagLines(tags) },
              ]}
            />
          </SpaceBetween>
        </Form>
      </form>
      {picking && (
        <InstancePickerModal
          title="Add instances"
          vpcId={vpcId}
          excludeIds={instanceIds}
          confirmLabel="Confirm"
          onDismiss={() => setPicking(false)}
          onConfirm={(ids) => {
            setInstanceIds([...instanceIds, ...ids]);
            setPicking(false);
          }}
        />
      )}
    </>
  );
}
