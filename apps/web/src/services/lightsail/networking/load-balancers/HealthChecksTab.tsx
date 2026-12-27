import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { healthCheckPathError } from '../networking-format';
import { useUpdateLoadBalancerAttributes } from '../networking-queries';
import type { LoadBalancerSummary } from '../networking-types';

/** "Health checks" (built without a capture): the path the load balancer checks on each target. */
export function HealthChecksTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const savedPath = loadBalancer.healthCheckPath ?? '/';
  const [draftPath, setDraftPath] = useState<string | null>(null);
  const update = useUpdateLoadBalancerAttributes();
  const flash = useFormFlash('lightsail-health-checks');
  const path = draftPath ?? savedPath;
  const pathError = healthCheckPathError(path);

  function save(): void {
    if (pathError) return;
    update.mutate(
      { loadBalancerName: loadBalancer.name, attributes: { healthCheckPath: path } },
      {
        onSuccess: () => {
          flash.reportSuccess(`Changed the health check path to ${path}.`);
          setDraftPath(null);
        },
        onError: (error) => flash.reportFailure(error, 'Failed to change the health check path'),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The load balancer sends a request to this path on each target instance and routes traffic only to the ones that answer. The emulator runs no health checks: targets stay Initial."
        >
          Health checking
        </Header>
      }
    >
      <SpaceBetween size="m">
        <FormField
          label="Health check path"
          constraintText="Starts with /, for example / or /health."
          errorText={draftPath !== null ? pathError : null}
        >
          <Input
            value={path}
            onChange={({ detail }) => setDraftPath(detail.value)}
            ariaLabel="Health check path"
          />
        </FormField>
        <DoubleClickGuard>
          <Button
            variant="primary"
            disabled={path === savedPath || Boolean(pathError)}
            loading={update.isPending}
            onClick={save}
          >
            Save
          </Button>
        </DoubleClickGuard>
      </SpaceBetween>
    </Container>
  );
}
