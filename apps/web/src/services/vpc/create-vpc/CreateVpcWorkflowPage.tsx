import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import { useLocation, useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { vpcPaths } from '../vpc-paths';
import type { WorkflowStep, WorkflowStepStatus } from './create-vpc-api';
import { workflowFromState } from './workflow-state';
import './create-vpc-workflow.css';

const STEP_STATUS: Record<WorkflowStepStatus, { type: StatusIndicatorProps.Type; label: string }> =
  {
    complete: { type: 'success', label: 'Success' },
    failed: { type: 'error', label: 'Failed' },
    'not-started': { type: 'pending', label: 'Not started' },
  };

/** The pages Playground has for the IDs a step reports; NAT gateways and endpoints have none. */
function resourceHref(resourceId: string): string | null {
  if (resourceId.startsWith('vpc-')) return vpcPaths.vpc(resourceId);
  if (resourceId.startsWith('subnet-')) return vpcPaths.subnet(resourceId);
  if (resourceId.startsWith('rtb-')) return vpcPaths.routeTable(resourceId);
  if (resourceId.startsWith('igw-')) return vpcPaths.internetGateway(resourceId);
  return null;
}

function StepRow({ step }: { step: WorkflowStep }) {
  const status = STEP_STATUS[step.status];
  const href = step.resourceId ? resourceHref(step.resourceId) : null;
  return (
    <li>
      <StatusIndicator type={status.type} iconAriaLabel={status.label}>
        {step.label}
        {step.resourceId && (
          <>
            {': '}
            {href ? <RouterLink href={href}>{step.resourceId}</RouterLink> : step.resourceId}
          </>
        )}
      </StatusIndicator>
      {step.error && (
        <Box color="text-status-error" padding={{ left: 'l' }}>
          {step.error}
        </Box>
      )}
    </li>
  );
}

/** The result of "VPC and more" (built without a capture): each step with its status. */
export function CreateVpcWorkflowPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const workflow = workflowFromState(location.state);
  const vpcId = workflow?.vpcId ?? null;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            vpcId && (
              <Button variant="primary" onClick={() => navigate(vpcPaths.vpc(vpcId))}>
                View VPC
              </Button>
            )
          }
        >
          Create VPC workflow
        </Header>
      }
    >
      {workflow ? (
        <Container>
          <SpaceBetween size="m">
            {workflow.status === 'complete' ? (
              <StatusIndicator type="success">Success</StatusIndicator>
            ) : (
              <StatusIndicator type="error">Failed</StatusIndicator>
            )}
            <ol className="playground-workflow-steps" aria-label="Workflow steps">
              {workflow.steps.map((step, index) => (
                <StepRow key={`${index}-${step.label}`} step={step} />
              ))}
            </ol>
          </SpaceBetween>
        </Container>
      ) : (
        <Alert type="info" header="No workflow to show">
          The steps of &quot;VPC and more&quot; are shown right after Create VPC runs them. Find the
          VPC in <RouterLink href={vpcPaths.vpcs}>Your VPCs</RouterLink>.
        </Alert>
      )}
    </ContentLayout>
  );
}
