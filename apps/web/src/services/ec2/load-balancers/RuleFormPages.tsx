import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { NotFoundState } from '../../../components/NotFoundState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { NotEditablePage } from '../components/NotEditablePage';
import { ec2Paths } from '../ec2-paths';
import { canEditActions, hasMessages } from './listener-draft';
import { RulesLoader } from './ListenerLoader';
import { describeTransform, listenerLabel, TextLines } from './load-balancer-format';
import type { ListenerSummary, LoadBalancerSummary, RuleSummary } from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useLoadBalancingMutation } from './load-balancers-queries';
import { RoutingActionFields } from './RoutingActionFields';
import { RuleConditionFields } from './RuleConditionFields';
import {
  emptyRuleDraft,
  MAX_PRIORITY,
  toRuleChanges,
  toRuleDraft,
  toRuleInput,
  validateRule,
} from './rule-draft';

function RuleForm({
  loadBalancer,
  listener,
  rules,
  rule,
}: {
  loadBalancer: LoadBalancerSummary;
  listener: ListenerSummary;
  rules: readonly RuleSummary[];
  /** The rule to edit; left out to add one. */
  rule?: RuleSummary;
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  // Kept as loaded: an edit sends only what the user changed since then
  const [loaded] = useState(() => (rule ? toRuleDraft(rule) : emptyRuleDraft()));
  const [draft, setDraft] = useState(loaded);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const save = useLoadBalancingMutation<void, unknown>(() =>
    rule
      ? loadBalancersApi.updateRule(
          loadBalancer.name,
          listener.listenerId,
          rule.ruleId,
          toRuleChanges(draft, loaded),
        )
      : loadBalancersApi.createRule(loadBalancer.name, listener.listenerId, toRuleInput(draft)),
  );
  const usedPriorities = new Set(
    rules.filter((other) => other.ruleId !== rule?.ruleId).map((other) => Number(other.priority)),
  );
  const errors = validateRule(
    draft,
    { protocol: listener.protocol ?? '', port: String(listener.port ?? '') },
    usedPriorities,
  );
  const shown = hasSubmitted ? errors : undefined;
  const backPath = ec2Paths.loadBalancer(loadBalancer.name, { listenerId: listener.listenerId });

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasMessages(errors)) return;
    save.mutate(undefined, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: rule ? 'Successfully saved the rule.' : 'Successfully added the rule.',
        });
        navigate(backPath);
      },
      onError: (error) =>
        reportError(error, rule ? 'Failed to save the rule' : 'Failed to add the rule'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description={`Listener ${listenerLabel(listener)} of the load balancer ${loadBalancer.name}. When traffic matches all the conditions, the load balancer runs the action.`}
          >
            {rule ? 'Edit rule' : 'Add rule'}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={rule ? 'Save changes' : 'Add rule'}
            isSubmitting={save.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Name and priority</Header>}>
            <SpaceBetween size="l">
              <FormField
                label={
                  <>
                    Name - <i>optional</i>
                  </>
                }
                controlId="rule-name"
                description="Playground stores it as the Name tag of the rule."
                errorText={shown?.name}
              >
                <Input
                  controlId="rule-name"
                  value={draft.name}
                  onChange={({ detail }) => setDraft({ ...draft, name: detail.value })}
                />
              </FormField>
              <FormField
                label="Priority"
                controlId="rule-priority"
                description="Rules are evaluated in priority order, from the lowest value to the highest value."
                constraintText={`1-${MAX_PRIORITY}`}
                errorText={shown?.priority}
              >
                <Input
                  controlId="rule-priority"
                  type="number"
                  inputMode="numeric"
                  value={draft.priority}
                  onChange={({ detail }) => setDraft({ ...draft, priority: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {rule && rule.transforms.length > 0 && (
            <Alert type="info" header="This rule rewrites the request before it runs the action">
              <TextLines lines={rule.transforms.map(describeTransform)} />
              You can&apos;t change this here, and an edit keeps it.
            </Alert>
          )}
          <RuleConditionFields
            conditions={draft.conditions}
            errors={shown?.conditions ?? []}
            errorText={shown?.conditionsSummary}
            onChange={(conditions) => setDraft({ ...draft, conditions })}
          />
          <Container header={<Header variant="h2">Actions</Header>}>
            <RoutingActionFields
              idPrefix="rule"
              label="Routing action"
              description="What the load balancer does with the traffic that matches the conditions."
              type="application"
              vpcId={loadBalancer.vpcId}
              listenerProtocol={listener.protocol ?? ''}
              draft={draft.action}
              errors={shown?.action ?? {}}
              onChange={(action) => setDraft({ ...draft, action })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function AddRulePage() {
  return <RulesLoader>{(context) => <RuleForm {...context} />}</RulesLoader>;
}

export function EditRulePage() {
  const { ruleId } = useParams();
  return (
    <RulesLoader>
      {(context) => {
        const rule = context.rules.find((candidate) => candidate.ruleId === ruleId);
        const backPath = ec2Paths.loadBalancer(context.loadBalancer.name, {
          listenerId: context.listener.listenerId,
        });
        if (!rule || rule.isDefault) {
          return (
            <NotFoundState
              title="Rule not found"
              message={`The listener ${listenerLabel(context.listener)} has no rule with this ID that can be edited.`}
              backHref={backPath}
              backText={`Go to ${context.loadBalancer.name}`}
            />
          );
        }
        if (!canEditActions(rule.actions)) {
          return (
            <NotEditablePage
              title="Edit rule"
              header="This rule can't be edited here"
              reason="The rule authenticates users or validates tokens before it routes the request. Playground cannot edit that action, and a change here would remove it."
              backHref={backPath}
              backText={`Go to ${context.loadBalancer.name}`}
            />
          );
        }
        return <RuleForm {...context} rule={rule} />;
      }}
    </RulesLoader>
  );
}
