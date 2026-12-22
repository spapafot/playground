import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../components/InfoLink';
import { LoadBalancingFields } from './LoadBalancingFields';
import type { LoadBalancingErrors } from './load-balancing-model';
import type { LoadBalancingForm } from './use-load-balancing-form';

export function LoadBalancingHeader() {
  return (
    <Header
      variant="h2"
      info={<InfoLink topic="Load balancing" />}
      description="Distribute traffic across the healthy tasks of this service."
    >
      Load balancing - <i>optional</i>
    </Header>
  );
}

/** "Load balancing" of Create service, built without a capture. */
export function LoadBalancingSection({
  form,
  errors,
}: {
  form: LoadBalancingForm;
  errors: LoadBalancingErrors;
}) {
  return (
    <Container header={<LoadBalancingHeader />}>
      <SpaceBetween size="l">
        <Toggle
          checked={form.values.enabled}
          onChange={({ detail }) => form.change({ enabled: detail.checked })}
        >
          Use load balancing
        </Toggle>
        {form.values.enabled && <LoadBalancingFields form={form} errors={errors} />}
      </SpaceBetween>
    </Container>
  );
}
