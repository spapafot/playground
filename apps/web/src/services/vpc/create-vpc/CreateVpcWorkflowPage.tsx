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
import { ec2Paths } from '../../ec2/ec2-paths';
import {
  egressOnlyGatewayPaths,
  encryptionControlPaths,
  endpointPaths,
  natGatewayPaths,
  vpcPaths,
} from '../vpc-paths';
import type { WorkflowStep, WorkflowStepStatus } from './create-vpc-api';
import { workflowFromState } from './workflow-state';
import './create-vpc-workflow.css';

const STEP_STATUS: Record<WorkflowStepStatus, { type: StatusIndicatorProps.Type; label: string }> =
  {
    complete: { type: 'success', label: 'Success' },
    failed: { type: 'error', label: 'Failed' },
    'not-started': { type: 'pending', label: 'Not started' },
  };

/** The details page of each kind of resource that a step can create, by the prefix of its ID. */
const DETAILS_PATHS: Readonly<Record<string, (id: string) => string>> = {
  vpc: vpcPaths.vpc,
  subnet: vpcPaths.subnet,
  rtb: vpcPaths.routeTable,
  igw: vpcPaths.internetGateway,
  eigw: egressOnlyGatewayPaths.details,
  eipalloc: ec2Paths.elasticIp,
  nat: natGatewayPaths.details,
  vpce: endpointPaths.details,
  vec: encryptionControlPaths.details,
};

function resourceHref(resourceId: string): string | null {
  const [prefix = ''] = resourceId.split('-');
  return DETAILS_PATHS[prefix]?.(resourceId) ?? null;
}

const ELASTIC_IP_PREFIX = 'eipalloc-';

/** A failed run removes nothing, and Delete VPC does not release its Elastic IPs. */
function StoppedAlert({ steps }: { steps: readonly WorkflowStep[] }) {
  const hasElasticIp = steps.some((step) => step.resourceId?.startsWith(ELASTIC_IP_PREFIX));
  return (
    <Alert type="warning" header="The workflow stopped at the failed step">
      The resources of the steps before it were created and stay. To remove them, delete the VPC
      {hasElasticIp && (
        <span>
          , then release the Elastic IP addresses on the{' '}
          <RouterLink href={ec2Paths.elasticIps}>Elastic IPs</RouterLink> page
        </span>
      )}
      .
    </Alert>
  );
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
            {workflow.status === 'failed' && <StoppedAlert steps={workflow.steps} />}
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
