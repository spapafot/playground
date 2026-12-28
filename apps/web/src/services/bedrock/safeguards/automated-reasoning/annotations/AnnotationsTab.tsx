import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import type { BuildWorkflow, PolicyDefinition } from '../../safeguards-types';
import { AnnotationsSection } from './AnnotationsSection';

interface AnnotationsTabProps {
  policyId: string;
  /** The latest completed build, which the annotations belong to. */
  build: BuildWorkflow | undefined;
  rules: PolicyDefinition['rules'];
}

/** The "Annotations" tab of a policy; its content is built without a capture. */
export function AnnotationsTab({ policyId, build, rules }: AnnotationsTabProps) {
  if (build) return <AnnotationsSection policyId={policyId} workflowId={build.id} rules={rules} />;
  return (
    <Container header={<Header variant="h2">Annotations</Header>}>
      <Box color="text-body-secondary">
        Annotations belong to a completed build, and the policy has none.
      </Box>
    </Container>
  );
}
