import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { NotEditablePage } from '../components/NotEditablePage';
import { ec2Paths } from '../ec2-paths';
import {
  canEditActions,
  emptyListenerDraft,
  hasMessages,
  toListenerChanges,
  toListenerDraft,
  toListenerInput,
  validateListener,
} from './listener-draft';
import { ListenerFields } from './ListenerFields';
import { ListenerLoader, LoadBalancerListenersLoader } from './ListenerLoader';
import { DEFAULT_LISTENER_PORT } from './listener-protocols';
import { listenerLabel } from './load-balancer-format';
import type {
  Elbv2LoadBalancerType,
  ListenerSummary,
  LoadBalancerSummary,
} from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useLoadBalancingMutation } from './load-balancers-queries';

function ListenerForm({
  loadBalancer,
  listeners,
  listener,
}: {
  loadBalancer: LoadBalancerSummary;
  listeners: readonly ListenerSummary[];
  /** The listener to edit; left out to add one. */
  listener?: ListenerSummary;
}) {
  const type = loadBalancer.type as Elbv2LoadBalancerType;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const usedPorts = new Set(
    listeners
      .filter((other) => other.listenerId !== listener?.listenerId)
      .map((other) => other.port ?? 0),
  );
  // Kept as loaded: an edit sends only what the user changed since then
  const [loaded] = useState(() =>
    listener
      ? toListenerDraft(type, listener)
      : emptyListenerDraft(
          type,
          usedPorts.has(DEFAULT_LISTENER_PORT) ? '' : String(DEFAULT_LISTENER_PORT),
        ),
  );
  const [draft, setDraft] = useState(loaded);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const save = useLoadBalancingMutation(() =>
    listener
      ? loadBalancersApi.updateListener(
          loadBalancer.name,
          listener.listenerId,
          toListenerChanges(draft, loaded),
        )
      : loadBalancersApi.addListener(loadBalancer.name, toListenerInput(draft)),
  );
  const errors = validateListener(draft, usedPorts);
  const title = listener ? `Edit listener ${listenerLabel(listener)}` : 'Add listener';
  const backPath = ec2Paths.loadBalancer(loadBalancer.name, { listenerId: listener?.listenerId });

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasMessages(errors)) return;
    save.mutate(undefined, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: listener
            ? `Successfully saved listener ${listenerLabel(listener)}.`
            : 'Successfully added the listener.',
        });
        navigate(backPath);
      },
      onError: (error) =>
        reportError(error, listener ? 'Failed to save the listener' : 'Failed to add the listener'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description={`Load balancer ${loadBalancer.name}. A listener checks for connection requests on its port and protocol.`}
          >
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={listener ? 'Save changes' : 'Add listener'}
            isSubmitting={save.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Listener configuration</Header>}>
          <ListenerFields
            idPrefix="listener"
            type={type}
            vpcId={loadBalancer.vpcId}
            draft={draft}
            errors={hasSubmitted ? errors : {}}
            onChange={setDraft}
          />
        </Container>
      </Form>
    </form>
  );
}

export function AddListenerPage() {
  return (
    <LoadBalancerListenersLoader>
      {(loadBalancer, listeners) => (
        <ListenerForm loadBalancer={loadBalancer} listeners={listeners} />
      )}
    </LoadBalancerListenersLoader>
  );
}

export function EditListenerPage() {
  return (
    <ListenerLoader>
      {(context) =>
        canEditActions(context.listener.defaultActions) ? (
          <ListenerForm {...context} />
        ) : (
          <NotEditablePage
            title={`Edit listener ${listenerLabel(context.listener)}`}
            header="This listener can't be edited here"
            reason="The listener authenticates users or validates tokens before it routes the request. Playground cannot edit that action, and a change here would remove it."
            backHref={ec2Paths.loadBalancer(context.loadBalancer.name, {
              listenerId: context.listener.listenerId,
            })}
            backText={`Go to ${context.loadBalancer.name}`}
          />
        )
      }
    </ListenerLoader>
  );
}
