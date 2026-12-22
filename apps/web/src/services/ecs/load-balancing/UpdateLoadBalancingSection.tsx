import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ServiceLoadBalancer } from '../clusters/clusters-types';
import { GracePeriodField, LoadBalancingFields } from './LoadBalancingFields';
import { LoadBalancingSection, LoadBalancingHeader } from './LoadBalancingSection';
import type { LoadBalancingErrors } from './load-balancing-model';
import type { LoadBalancingForm } from './use-load-balancing-form';

/** What an update does with the load balancers the service already has. */
export type LoadBalancingChange = 'keep' | 'replace' | 'remove';

interface UpdateLoadBalancingSectionProps {
  current: readonly ServiceLoadBalancer[];
  change: LoadBalancingChange;
  onChange: (change: LoadBalancingChange) => void;
  /** The grace period of a service that keeps its load balancer. */
  gracePeriod: string;
  gracePeriodError: string | undefined;
  onGracePeriodChange: (gracePeriod: string) => void;
  form: LoadBalancingForm;
  errors: LoadBalancingErrors;
}

function describeLoadBalancer(loadBalancer: ServiceLoadBalancer): string {
  return `Target group ${loadBalancer.targetGroupName}, container ${loadBalancer.containerName}:${loadBalancer.containerPort ?? ''}`;
}

/** "Load balancing" of Update service: a service without one gets the same section as a create. */
export function UpdateLoadBalancingSection({
  current,
  change,
  onChange,
  gracePeriod,
  gracePeriodError,
  onGracePeriodChange,
  form,
  errors,
}: UpdateLoadBalancingSectionProps) {
  if (current.length === 0) return <LoadBalancingSection form={form} errors={errors} />;

  function choose(next: LoadBalancingChange): void {
    onChange(next);
    form.change({ enabled: next === 'replace' });
  }

  return (
    <Container header={<LoadBalancingHeader />}>
      <SpaceBetween size="l">
        <FormField label="Current load balancing">
          <RadioGroup
            ariaLabel="Current load balancing"
            value={change}
            onChange={({ detail }) => choose(detail.value as LoadBalancingChange)}
            items={[
              {
                value: 'keep',
                label: 'Keep',
                description: current.map(describeLoadBalancer).join('; '),
              },
              {
                value: 'replace',
                label: 'Use another target group',
                description: 'Tasks leave the current target group and register in the new one.',
              },
              {
                value: 'remove',
                label: 'Turn off load balancing',
                description: 'The load balancer and its target group stay in your account.',
              },
            ]}
          />
        </FormField>
        {change === 'keep' && (
          <GracePeriodField
            value={gracePeriod}
            error={gracePeriodError}
            onChange={onGracePeriodChange}
          />
        )}
        {change === 'replace' && <LoadBalancingFields form={form} errors={errors} />}
      </SpaceBetween>
    </Container>
  );
}
