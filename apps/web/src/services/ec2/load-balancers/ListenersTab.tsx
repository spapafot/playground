import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormModal } from '../components/FormModal';
import { ec2Paths } from '../ec2-paths';
import {
  DEFAULT_LISTENER_PORT,
  LISTENER_PROTOCOLS,
  targetGroupProtocolsFor,
  validatePort,
} from './listener-protocols';
import { describeAction, describeCondition, listenerLabel } from './load-balancer-format';
import type {
  Elbv2LoadBalancerType,
  ListenerAction,
  ListenerSummary,
  LoadBalancerSummary,
  RuleSummary,
} from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useListeners, useLoadBalancingMutation, useRules } from './load-balancers-queries';
import { TargetGroupField } from './TargetGroupField';

const MIN_RULE_PRIORITY = 1;
const MAX_RULE_PRIORITY = 50_000;

function ActionText({ action }: { action: ListenerAction }) {
  if (action.type !== 'forward' || action.targetGroups.length === 0) {
    return <>{describeAction(action)}</>;
  }
  return (
    <>
      Forward to target group:{' '}
      {action.targetGroups.map((group, index) => (
        <span key={group.arn}>
          {index > 0 && ', '}
          <RouterLink href={ec2Paths.targetGroup(group.name)}>{group.name}</RouterLink>
        </span>
      ))}
    </>
  );
}

function AddListenerModal({
  loadBalancer,
  listeners,
  onDismiss,
}: {
  loadBalancer: LoadBalancerSummary;
  listeners: readonly ListenerSummary[];
  onDismiss: () => void;
}) {
  const type = loadBalancer.type as Elbv2LoadBalancerType;
  const protocols = LISTENER_PROTOCOLS[type];
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [protocol, setProtocol] = useState(protocols[0]);
  const usedPorts = new Set(listeners.map((listener) => listener.port));
  const [port, setPort] = useState(
    usedPorts.has(DEFAULT_LISTENER_PORT) ? '' : String(DEFAULT_LISTENER_PORT),
  );
  const [targetGroupArn, setTargetGroupArn] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const add = useLoadBalancingMutation(() =>
    loadBalancersApi.addListener(loadBalancer.name, {
      protocol,
      port: protocol ? Number(port) : undefined,
      targetGroupArn: targetGroupArn ?? '',
    }),
  );
  const portError =
    protocol === undefined
      ? undefined
      : (validatePort(port) ??
        (usedPorts.has(Number(port)) ? 'Each listener needs its own port.' : undefined));
  const targetGroupError = targetGroupArn ? undefined : 'Choose a target group.';

  function submit(): void {
    setHasSubmitted(true);
    if (portError || targetGroupError) return;
    add.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully added the listener.' });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to add the listener'),
    });
  }

  return (
    <FormModal
      header="Add listener"
      saveLabel="Add"
      saving={add.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {protocol !== undefined && (
          <SpaceBetween direction="horizontal" size="m">
            <FormField label="Protocol" controlId="add-listener-protocol">
              <Select
                controlId="add-listener-protocol"
                options={protocols.map((value) => ({ value, label: value }))}
                selectedOption={{ value: protocol, label: protocol }}
                onChange={({ detail }) => {
                  setProtocol(detail.selectedOption.value ?? protocol);
                  setTargetGroupArn(null);
                }}
              />
            </FormField>
            <FormField
              label="Port"
              controlId="add-listener-port"
              constraintText="1-65535"
              errorText={hasSubmitted ? portError : undefined}
            >
              <Input
                controlId="add-listener-port"
                type="number"
                inputMode="numeric"
                value={port}
                onChange={({ detail }) => setPort(detail.value)}
              />
            </FormField>
          </SpaceBetween>
        )}
        <TargetGroupField
          controlId="add-listener-target-group"
          label="Forward to target group"
          vpcId={loadBalancer.vpcId}
          protocols={targetGroupProtocolsFor(type, protocol)}
          includeLambda={type === 'application'}
          selectedArn={targetGroupArn}
          onChange={setTargetGroupArn}
          errorText={hasSubmitted ? targetGroupError : undefined}
        />
      </SpaceBetween>
    </FormModal>
  );
}

function AddRuleModal({
  loadBalancer,
  listener,
  onDismiss,
}: {
  loadBalancer: LoadBalancerSummary;
  listener: ListenerSummary;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [priority, setPriority] = useState('');
  const [pathPattern, setPathPattern] = useState('');
  const [targetGroupArn, setTargetGroupArn] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const create = useLoadBalancingMutation(() =>
    loadBalancersApi.createRule(loadBalancer.name, listener.listenerId, {
      priority: Number(priority),
      pathPatterns: [pathPattern.trim()],
      targetGroupArn: targetGroupArn ?? '',
    }),
  );
  const priorityNumber = Number(priority);
  const priorityError =
    Number.isInteger(priorityNumber) &&
    priorityNumber >= MIN_RULE_PRIORITY &&
    priorityNumber <= MAX_RULE_PRIORITY
      ? undefined
      : 'Enter a priority from 1 to 50000.';
  const pathError = pathPattern.trim() ? undefined : 'Enter a path pattern, for example /api/*.';
  const targetGroupError = targetGroupArn ? undefined : 'Choose a target group.';

  function submit(): void {
    setHasSubmitted(true);
    if (priorityError || pathError || targetGroupError) return;
    create.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully added the rule.' });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to add the rule'),
    });
  }

  return (
    <FormModal
      header={`Add rule to ${listenerLabel(listener)}`}
      saveLabel="Add"
      saving={create.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Priority"
          controlId="add-rule-priority"
          description="Rules are evaluated in priority order, from the lowest value to the highest value."
          constraintText="1-50000"
          errorText={hasSubmitted ? priorityError : undefined}
        >
          <Input
            controlId="add-rule-priority"
            type="number"
            inputMode="numeric"
            value={priority}
            onChange={({ detail }) => setPriority(detail.value)}
          />
        </FormField>
        <FormField
          label="Path pattern"
          controlId="add-rule-path"
          constraintText="Up to 128 characters. Use * and ? as wildcards."
          errorText={hasSubmitted ? pathError : undefined}
        >
          <Input
            controlId="add-rule-path"
            placeholder="/api/*"
            value={pathPattern}
            onChange={({ detail }) => setPathPattern(detail.value)}
          />
        </FormField>
        <TargetGroupField
          controlId="add-rule-target-group"
          label="Forward to target group"
          vpcId={loadBalancer.vpcId}
          protocols={targetGroupProtocolsFor('application', 'HTTP')}
          includeLambda
          selectedArn={targetGroupArn}
          onChange={setTargetGroupArn}
          errorText={hasSubmitted ? targetGroupError : undefined}
        />
      </SpaceBetween>
    </FormModal>
  );
}

function RulesTable({
  loadBalancer,
  listener,
}: {
  loadBalancer: LoadBalancerSummary;
  listener: ListenerSummary;
}) {
  const rules = useRules(loadBalancer.name, listener.listenerId);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selected, setSelected] = useState<RuleSummary | undefined>();
  const [isAdding, setIsAdding] = useState(false);
  const [deletingRule, setDeletingRule] = useState<RuleSummary | undefined>();
  const remove = useLoadBalancingMutation((rule: RuleSummary) =>
    loadBalancersApi.deleteRule(loadBalancer.name, listener.listenerId, rule.ruleId),
  );

  return (
    <>
      <Table
        items={rules.data ?? []}
        trackBy="ruleId"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems[0])}
        loading={rules.isPending}
        loadingText="Loading rules"
        ariaLabels={{
          selectionGroupLabel: 'Rules selection',
          itemSelectionLabel: (_selection, rule) => `Select rule ${rule.priority}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${rules.data?.length ?? 0})`}
            description={`Rules of the ${listenerLabel(listener)} listener, in priority order.`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected || selected.isDefault}
                  onClick={() => setDeletingRule(selected)}
                >
                  Delete rule
                </Button>
                <Button onClick={() => setIsAdding(true)}>Add rule</Button>
              </SpaceBetween>
            }
          >
            Listener rules
          </Header>
        }
        empty={<EmptyState title="No rules" description="This listener has no rules." />}
        columnDefinitions={[
          {
            id: 'priority',
            header: 'Priority',
            cell: (rule) => (rule.isDefault ? 'Default' : rule.priority),
            isRowHeader: true,
          },
          {
            id: 'conditions',
            header: 'Conditions (If)',
            cell: (rule) =>
              rule.isDefault
                ? 'If no other rule applies'
                : rule.conditions.map((condition) => (
                    <Box key={condition.field}>{describeCondition(condition)}</Box>
                  )),
          },
          {
            id: 'actions',
            header: 'Actions (Then)',
            cell: (rule) =>
              rule.actions.map((action, index) => (
                <Box key={`${action.type}-${index}`}>
                  <ActionText action={action} />
                </Box>
              )),
          },
        ]}
      />
      {isAdding && (
        <AddRuleModal
          loadBalancer={loadBalancer}
          listener={listener}
          onDismiss={() => setIsAdding(false)}
        />
      )}
      {deletingRule && (
        <FormModal
          header="Delete rule"
          saveLabel="Delete"
          saving={remove.isPending}
          onDismiss={() => setDeletingRule(undefined)}
          onSave={() =>
            remove.mutate(deletingRule, {
              onSuccess: () => {
                notify({ type: 'success', content: 'Successfully deleted the rule.' });
                setSelected(undefined);
                setDeletingRule(undefined);
              },
              onError: (error) => reportError(error, 'Failed to delete the rule'),
            })
          }
        >
          Delete the rule with priority {deletingRule.priority}? You can&apos;t undo this action.
        </FormModal>
      )}
    </>
  );
}

/** "Listeners and rules": the listeners, and the rules of the selected Application listener. */
export function ListenersTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const listeners = useListeners(loadBalancer.name);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [isAdding, setIsAdding] = useState(false);
  const [deletingListener, setDeletingListener] = useState<ListenerSummary | undefined>();
  const remove = useLoadBalancingMutation((listener: ListenerSummary) =>
    loadBalancersApi.deleteListener(loadBalancer.name, listener.listenerId),
  );
  const selected = listeners.data?.find((listener) => listener.listenerId === selectedId);
  // A Gateway Load Balancer has a single IP listener
  const canAdd = loadBalancer.type !== 'gateway' || (listeners.data?.length ?? 0) === 0;

  return (
    <SpaceBetween size="l">
      <Table
        items={listeners.data ?? []}
        trackBy="listenerId"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedId(detail.selectedItems[0]?.listenerId)}
        loading={listeners.isPending}
        loadingText="Loading listeners"
        ariaLabels={{
          selectionGroupLabel: 'Listeners selection',
          itemSelectionLabel: (_selection, listener) => `Select ${listenerLabel(listener)}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${listeners.data?.length ?? 0})`}
            description="A listener checks for connection requests on its port and protocol. Traffic received by the listener is routed according to the default action and any additional rules."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh listeners"
                  onClick={() => void listeners.refetch()}
                />
                <Button disabled={!selected} onClick={() => setDeletingListener(selected)}>
                  Delete
                </Button>
                <Button disabled={!canAdd} onClick={() => setIsAdding(true)}>
                  Add listener
                </Button>
              </SpaceBetween>
            }
          >
            Listeners and rules
          </Header>
        }
        empty={
          <EmptyState
            title="No listeners"
            description={
              listeners.error ? listeners.error.message : 'This load balancer has no listeners.'
            }
          />
        }
        columnDefinitions={[
          {
            id: 'listener',
            header: 'Protocol:Port',
            cell: (listener) => listenerLabel(listener),
            isRowHeader: true,
          },
          {
            id: 'defaultAction',
            header: 'Default action',
            cell: (listener) =>
              listener.defaultActions.map((action, index) => (
                <Box key={`${action.type}-${index}`}>
                  <ActionText action={action} />
                </Box>
              )),
          },
          {
            id: 'arn',
            header: 'ARN',
            cell: (listener) => <CopyableValue label="Listener ARN" value={listener.arn} />,
          },
        ]}
      />
      {loadBalancer.type === 'application' && selected && (
        <RulesTable key={selected.listenerId} loadBalancer={loadBalancer} listener={selected} />
      )}
      {isAdding && (
        <AddListenerModal
          loadBalancer={loadBalancer}
          listeners={listeners.data ?? []}
          onDismiss={() => setIsAdding(false)}
        />
      )}
      {deletingListener && (
        <FormModal
          header="Delete listener"
          saveLabel="Delete"
          saving={remove.isPending}
          onDismiss={() => setDeletingListener(undefined)}
          onSave={() =>
            remove.mutate(deletingListener, {
              onSuccess: () => {
                notify({
                  type: 'success',
                  content: `Successfully deleted listener ${listenerLabel(deletingListener)}.`,
                });
                setSelectedId(undefined);
                setDeletingListener(undefined);
              },
              onError: (error) => reportError(error, 'Failed to delete the listener'),
            })
          }
        >
          Delete the listener {listenerLabel(deletingListener)} and its rules? You can&apos;t undo
          this action.
        </FormModal>
      )}
    </SpaceBetween>
  );
}
