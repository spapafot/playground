import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { NotEditablePage } from '../components/NotEditablePage';
import { ec2Paths } from '../ec2-paths';
import {
  isCertificateRefused,
  refusedCertificateErrors,
  withCertificateErrors,
} from './certificate-draft';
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
import { namedListener } from './load-balancer-format';
import type {
  Elbv2LoadBalancerType,
  ListenerChanges,
  ListenerInput,
  ListenerSummary,
  LoadBalancerSummary,
} from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useLoadBalancingMutation } from './load-balancers-queries';
import { isPortTaken, takenPortError } from './taken-port';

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
  const add = useLoadBalancingMutation((input: ListenerInput) =>
    loadBalancersApi.addListener(loadBalancer.name, input),
  );
  const update = useLoadBalancingMutation((changes: ListenerChanges) =>
    loadBalancersApi.updateListener(loadBalancer.name, listener?.listenerId ?? '', changes),
  );
  const save = listener ? update : add;
  const errors = validateListener(draft, usedPorts);
  const title = listener ? `Edit ${namedListener(listener)}` : 'Add listener';
  const backPath = ec2Paths.loadBalancer(loadBalancer.name, { listenerId: listener?.listenerId });

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    if (hasMessages(errors)) return;
    const finish = (content: string) => {
      notify({ type: 'success', content });
      navigate(backPath);
    };
    const onError = (error: ApiError) => {
      if (isPortTaken(error) || isCertificateRefused(error)) {
        focusInvalidField(form);
        return;
      }
      reportError(error, listener ? 'Failed to save the listener' : 'Failed to add the listener');
    };
    if (listener) {
      update.mutate(toListenerChanges(draft, loaded), {
        // The saved listener: its port can have changed elsewhere while the form was open
        onSuccess: (saved) => finish(`Successfully saved ${namedListener(saved)}.`),
        onError,
      });
    } else {
      add.mutate(toListenerInput(draft), {
        onSuccess: () => finish('Successfully added the listener.'),
        onError,
      });
    }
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
            errors={
              hasSubmitted
                ? withCertificateErrors(
                    { ...errors, port: takenPortError(save, draft.port) ?? errors.port },
                    refusedCertificateErrors(save.error, save.variables, draft.certificate),
                  )
                : {}
            }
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
            title={`Edit ${namedListener(context.listener)}`}
            header="This listener can't be edited here"
            reason="The listener authenticates users or validates tokens before it routes the request. Playground cannot edit that action, so it has no form for this listener."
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
