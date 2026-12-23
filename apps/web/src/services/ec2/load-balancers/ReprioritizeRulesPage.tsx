import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Table from '@cloudscape-design/components/table';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { RulesLoader } from './ListenerLoader';
import {
  describeAction,
  describeCondition,
  describeTransform,
  listenerLabel,
  TextLines,
} from './load-balancer-format';
import type { ListenerSummary, LoadBalancerSummary, RuleSummary } from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { loadBalancerQueryKeys, useLoadBalancingMutation } from './load-balancers-queries';
import { MAX_PRIORITY, priorityError } from './rule-draft';

function ReprioritizeForm({
  loadBalancer,
  listener,
  rules,
}: {
  loadBalancer: LoadBalancerSummary;
  listener: ListenerSummary;
  rules: readonly RuleSummary[];
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const ordered = rules.filter((rule) => !rule.isDefault);
  // Only what the user typed: the other rules follow the list, which can change meanwhile
  const [changed, setChanged] = useState<Record<string, string>>({});
  const priorities: Record<string, string> = {
    ...Object.fromEntries(ordered.map((rule) => [rule.ruleId, rule.priority])),
    ...changed,
  };
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const save = useLoadBalancingMutation((changes: Array<{ ruleId: string; priority: number }>) =>
    loadBalancersApi.setRulePriorities(loadBalancer.name, listener.listenerId, changes),
  );
  const backPath = ec2Paths.loadBalancer(loadBalancer.name, { listenerId: listener.listenerId });

  const errorOf = (rule: RuleSummary) =>
    priorityError(
      priorities[rule.ruleId] ?? '',
      new Set(
        ordered
          .filter((other) => other.ruleId !== rule.ruleId)
          .map((other) => Number(priorities[other.ruleId])),
      ),
    );

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (ordered.some((rule) => errorOf(rule) !== undefined)) return;
    const changes = ordered
      .filter((rule) => Number(priorities[rule.ruleId]) !== Number(rule.priority))
      .map((rule) => ({ ruleId: rule.ruleId, priority: Number(priorities[rule.ruleId]) }));
    if (changes.length === 0) {
      navigate(backPath);
      return;
    }
    save.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully saved the rule priorities.' });
        navigate(backPath);
      },
      onError: (error) => {
        reportError(error, 'Failed to save the rule priorities');
        // Another rule can have the priority since the page loaded: the new list shows which one
        void queryClient.invalidateQueries({
          queryKey: loadBalancerQueryKeys.rules(loadBalancer.name, listener.listenerId),
        });
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description={`Listener ${listenerLabel(listener)} of the load balancer ${loadBalancer.name}. Rules are evaluated from the lowest priority value to the highest, and the default rule last.`}
          >
            Reprioritize rules
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={save.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <Table
          items={ordered}
          trackBy="ruleId"
          wrapLines
          header={
            <Header variant="h2" counter={`(${ordered.length})`}>
              Listener rules
            </Header>
          }
          empty={
            <EmptyState
              title="No rules"
              description="This listener has only the default rule, which is always last."
            />
          }
          columnDefinitions={[
            {
              id: 'priority',
              header: `Priority (1-${MAX_PRIORITY})`,
              cell: (rule) => (
                <FormField errorText={hasSubmitted ? errorOf(rule) : undefined}>
                  <Input
                    ariaLabel={`Priority of the rule with priority ${rule.priority}`}
                    type="number"
                    inputMode="numeric"
                    value={priorities[rule.ruleId] ?? ''}
                    onChange={({ detail }) =>
                      setChanged({ ...changed, [rule.ruleId]: detail.value })
                    }
                  />
                </FormField>
              ),
            },
            { id: 'name', header: 'Name', cell: (rule) => formatValue(rule.name) },
            {
              id: 'conditions',
              header: 'Conditions (If)',
              cell: (rule) => <TextLines lines={rule.conditions.map(describeCondition)} />,
            },
            {
              id: 'transforms',
              header: 'Transforms',
              cell: (rule) => <TextLines lines={rule.transforms.map(describeTransform)} />,
            },
            {
              id: 'actions',
              header: 'Actions (Then)',
              cell: (rule) => <TextLines lines={rule.actions.map(describeAction)} />,
            },
          ]}
        />
      </Form>
    </form>
  );
}

export function ReprioritizeRulesPage() {
  return <RulesLoader>{(context) => <ReprioritizeForm {...context} />}</RulesLoader>;
}
