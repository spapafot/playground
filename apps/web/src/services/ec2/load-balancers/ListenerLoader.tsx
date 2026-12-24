import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ec2Paths } from '../ec2-paths';
import type { ListenerSummary, LoadBalancerSummary, RuleSummary } from './load-balancer-types';
import { useListeners, useLoadBalancer, useRules } from './load-balancers-queries';

/** Loads the load balancer in the path and its listeners, for the listener form pages. */
export function LoadBalancerListenersLoader({
  children,
}: {
  children: (loadBalancer: LoadBalancerSummary, listeners: ListenerSummary[]) => ReactNode;
}) {
  const { loadBalancerName = '' } = useParams();
  const loadBalancer = useLoadBalancer(loadBalancerName);
  const listeners = useListeners(loadBalancerName);
  const failed = loadBalancer.error ? loadBalancer : listeners.error ? listeners : undefined;
  if (failed) {
    return isNotFound(failed.error) ? (
      <NotFoundState
        title="Load balancer not found"
        message={`The load balancer ${loadBalancerName} does not exist.`}
        backHref={ec2Paths.loadBalancers}
        backText="Go to Load balancers"
      />
    ) : (
      <ResourceErrorAlert
        error={failed.error}
        resourceLabel="the load balancer"
        onRetry={() => void failed.refetch()}
      />
    );
  }
  if (!loadBalancer.data || !listeners.data) return <LoadingState text="Loading load balancer" />;
  return <>{children(loadBalancer.data, listeners.data)}</>;
}

/** Adds the listener in the path, or the page's not-found state. */
export function ListenerLoader({
  children,
}: {
  children: (context: {
    loadBalancer: LoadBalancerSummary;
    listener: ListenerSummary;
    listeners: ListenerSummary[];
  }) => ReactNode;
}) {
  const { listenerId } = useParams();
  return (
    <LoadBalancerListenersLoader>
      {(loadBalancer, listeners) => {
        const listener = listeners.find((candidate) => candidate.listenerId === listenerId);
        return listener ? (
          children({ loadBalancer, listener, listeners })
        ) : (
          <NotFoundState
            title="Listener not found"
            message={`The load balancer ${loadBalancer.name} has no listener with this ID.`}
            backHref={ec2Paths.loadBalancer(loadBalancer.name)}
            backText={`Go to ${loadBalancer.name}`}
          />
        );
      }}
    </LoadBalancerListenersLoader>
  );
}

/** Adds the listener's rules. */
export function RulesLoader({
  children,
}: {
  children: (context: {
    loadBalancer: LoadBalancerSummary;
    listener: ListenerSummary;
    rules: RuleSummary[];
  }) => ReactNode;
}) {
  return (
    <ListenerLoader>
      {({ loadBalancer, listener }) => (
        <LoadedRules loadBalancer={loadBalancer} listener={listener}>
          {(rules) => children({ loadBalancer, listener, rules })}
        </LoadedRules>
      )}
    </ListenerLoader>
  );
}

function LoadedRules({
  loadBalancer,
  listener,
  children,
}: {
  loadBalancer: LoadBalancerSummary;
  listener: ListenerSummary;
  children: (rules: RuleSummary[]) => ReactNode;
}) {
  const rules = useRules(loadBalancer.name, listener.listenerId);
  if (rules.error) {
    return (
      <ResourceErrorAlert
        error={rules.error}
        resourceLabel="the listener rules"
        onRetry={() => void rules.refetch()}
      />
    );
  }
  if (!rules.data) return <LoadingState text="Loading rules" />;
  return <>{children(rules.data)}</>;
}
