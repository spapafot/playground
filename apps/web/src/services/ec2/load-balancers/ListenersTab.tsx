import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { CertificateArn } from '../../../components/CertificateArn';
import { CopyableValue } from '../../../components/CopyableValue';
import { dialogFailure } from '../../../components/dialog-failure';
import { EmptyState } from '../../../components/EmptyState';
import { FormModal } from '../../../components/FormModal';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications } from '../../../shell/notifications';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths, LOAD_BALANCER_SEARCH_PARAMS } from '../ec2-paths';
import { ListenerCertificates } from './ListenerCertificates';
import { listenerPaths } from './listener-paths';
import { isSecureProtocol } from './listener-protocols';
import {
  describeAction,
  describeCondition,
  describeTransform,
  listenerLabel,
  namedListener,
  weightSuffix,
  TextLines,
} from './load-balancer-format';
import type {
  ListenerAction,
  ListenerSummary,
  LoadBalancerSummary,
  RuleSummary,
} from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useListeners, useLoadBalancingMutation, useRules } from './load-balancers-queries';

function ActionText({ action }: { action: ListenerAction }) {
  if (action.type !== 'forward' || action.targetGroups.length === 0) {
    return <>{describeAction(action)}</>;
  }
  const weights = action.targetGroups.map((group) => group.weight ?? 0);
  return (
    <>
      Forward to target group:{' '}
      {action.targetGroups.map((group, index) => (
        <span key={group.arn}>
          {index > 0 && ', '}
          <RouterLink href={ec2Paths.targetGroup(group.name)}>{group.name}</RouterLink>
          {weightSuffix(weights, index)}
        </span>
      ))}
    </>
  );
}

const MUTUAL_AUTHENTICATION_LABELS: Readonly<Record<string, string>> = {
  off: 'Off',
  passthrough: 'Passthrough',
  verify: 'Verify with trust store',
};

function mutualAuthenticationText({ mutualAuthentication }: ListenerSummary): string {
  if (!mutualAuthentication) return MISSING_VALUE;
  return MUTUAL_AUTHENTICATION_LABELS[mutualAuthentication.mode] ?? mutualAuthentication.mode;
}

function DeleteRuleModal({
  loadBalancer,
  listener,
  rule,
  onDismiss,
  onDeleted,
}: {
  loadBalancer: LoadBalancerSummary;
  listener: ListenerSummary;
  rule: RuleSummary;
  onDismiss: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useNotifications();
  const remove = useLoadBalancingMutation(() =>
    loadBalancersApi.deleteRule(loadBalancer.name, listener.listenerId, rule.ruleId),
  );
  return (
    <FormModal
      header="Delete rule"
      saveLabel="Delete"
      saving={remove.isPending}
      error={dialogFailure(remove.error, 'Failed to delete the rule')}
      onDismiss={onDismiss}
      onSave={() =>
        remove.mutate(undefined, {
          onSuccess: () => {
            notify({ type: 'success', content: 'Successfully deleted the rule.' });
            onDismiss();
            onDeleted();
          },
        })
      }
    >
      Delete the rule with priority {rule.priority}? You can&apos;t undo this action.
    </FormModal>
  );
}

function DeleteListenerModal({
  loadBalancer,
  listener,
  onDismiss,
  onDeleted,
}: {
  loadBalancer: LoadBalancerSummary;
  listener: ListenerSummary;
  onDismiss: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useNotifications();
  const remove = useLoadBalancingMutation(() =>
    loadBalancersApi.deleteListener(loadBalancer.name, listener.listenerId),
  );
  return (
    <FormModal
      header="Delete listener"
      saveLabel="Delete"
      saving={remove.isPending}
      error={dialogFailure(remove.error, 'Failed to delete the listener')}
      onDismiss={onDismiss}
      onSave={() =>
        remove.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully deleted ${namedListener(listener)}.`,
            });
            onDismiss();
            onDeleted();
          },
        })
      }
    >
      Delete the {namedListener(listener)} and its rules? You can&apos;t undo this action.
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
  const navigate = useNavigate();
  const rules = useRules(loadBalancer.name, listener.listenerId);
  const [selected, setSelected] = useState<RuleSummary | undefined>();
  const [deletingRule, setDeletingRule] = useState<RuleSummary | undefined>();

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
                <Button
                  disabled={!selected || selected.isDefault}
                  onClick={() =>
                    selected &&
                    navigate(
                      listenerPaths.editRule(
                        loadBalancer.name,
                        listener.listenerId,
                        selected.ruleId,
                      ),
                    )
                  }
                >
                  Edit rule
                </Button>
                <Button
                  disabled={!rules.data?.some((rule) => !rule.isDefault)}
                  onClick={() =>
                    navigate(
                      listenerPaths.reprioritizeRules(loadBalancer.name, listener.listenerId),
                    )
                  }
                >
                  Reprioritize rules
                </Button>
                <Button
                  onClick={() =>
                    navigate(listenerPaths.addRule(loadBalancer.name, listener.listenerId))
                  }
                >
                  Add rule
                </Button>
              </SpaceBetween>
            }
          >
            Listener rules
          </Header>
        }
        // The conditions, transforms and actions of a rule are long: together they fit when they wrap
        wrapLines
        empty={<EmptyState title="No rules" description="This listener has no rules." />}
        columnDefinitions={[
          {
            id: 'priority',
            header: 'Priority',
            cell: (rule) => (rule.isDefault ? 'Default' : rule.priority),
            isRowHeader: true,
          },
          { id: 'name', header: 'Name', cell: (rule) => formatValue(rule.name) },
          {
            id: 'conditions',
            header: 'Conditions (If)',
            cell: (rule) =>
              rule.isDefault ? (
                'If no other rule applies'
              ) : (
                <TextLines lines={rule.conditions.map(describeCondition)} />
              ),
          },
          {
            id: 'transforms',
            header: 'Transforms',
            cell: (rule) => <TextLines lines={rule.transforms.map(describeTransform)} />,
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
      {deletingRule && (
        <DeleteRuleModal
          loadBalancer={loadBalancer}
          listener={listener}
          rule={deletingRule}
          onDismiss={() => setDeletingRule(undefined)}
          onDeleted={() => setSelected(undefined)}
        />
      )}
    </>
  );
}

/** "Listeners and rules": the listeners, and the rules of the selected Application listener. */
export function ListenersTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const listeners = useListeners(loadBalancer.name);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // The form pages come back with the listener they changed
  const [selectedId, setSelectedId] = useState(
    searchParams.get(LOAD_BALANCER_SEARCH_PARAMS.listener) ?? undefined,
  );
  const [deletingListener, setDeletingListener] = useState<ListenerSummary | undefined>();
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
                <Button
                  disabled={!selected}
                  onClick={() =>
                    selected &&
                    navigate(listenerPaths.editListener(loadBalancer.name, selected.listenerId))
                  }
                >
                  Edit listener
                </Button>
                <Button
                  disabled={!canAdd}
                  onClick={() => navigate(listenerPaths.addListener(loadBalancer.name))}
                >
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
          ...(loadBalancer.type === 'gateway'
            ? []
            : [
                {
                  id: 'securityPolicy',
                  header: 'Security policy',
                  cell: (listener: ListenerSummary) => listener.sslPolicy ?? 'Not applicable',
                },
                {
                  id: 'certificate',
                  header: 'Default SSL/TLS certificate',
                  cell: (listener: ListenerSummary) =>
                    listener.certificateArn ? (
                      <CertificateArn arn={listener.certificateArn} />
                    ) : (
                      'Not applicable'
                    ),
                },
              ]),
          ...(loadBalancer.type === 'application'
            ? [
                {
                  id: 'mutualAuthentication',
                  header: 'mTLS',
                  cell: (listener: ListenerSummary) => mutualAuthenticationText(listener),
                },
              ]
            : []),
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
      {selected && isSecureProtocol(selected.protocol ?? '') && (
        <ListenerCertificates
          key={`certificates-${selected.listenerId}`}
          loadBalancerName={loadBalancer.name}
          listener={selected}
        />
      )}
      {deletingListener && (
        <DeleteListenerModal
          loadBalancer={loadBalancer}
          listener={deletingListener}
          onDismiss={() => setDeletingListener(undefined)}
          onDeleted={() => setSelectedId(undefined)}
        />
      )}
    </SpaceBetween>
  );
}
