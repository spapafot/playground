import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useAvailabilityZones } from '../../ec2/shared/network-queries';
import { CREATE_VPC_MORE_MODE, VPC_SEARCH_PARAMS, vpcPaths } from '../vpc-paths';
import { useCreateVpc, useRunVpcWorkflow } from './create-vpc-api';
import {
  type CreateVpcMode,
  DEFAULT_VPC_AND_MORE_VALUES,
  DEFAULT_VPC_ONLY_VALUES,
  hasVpcAndMoreErrors,
  hasVpcOnlyErrors,
  layoutOf,
  toCreateVpcRequest,
  toWorkflowRequest,
  validateVpcAndMore,
  validateVpcOnly,
  type VpcAndMoreValues,
  type VpcOnlyValues,
} from './create-vpc-form';
import { CreateVpcPreview } from './CreateVpcPreview';
import { workflowState } from './workflow-state';
import { VpcAndMoreFields } from './VpcAndMoreFields';
import { VpcOnlyFields } from './VpcOnlyFields';

const DESCRIPTION =
  'A VPC is an isolated portion of the AWS Cloud populated by AWS objects, such as Amazon EC2 instances.';
const MORE_DESCRIPTION = ' Mouse over a resource to highlight the related resources.';
const AVAILABILITY_ZONE_TYPE = 'availability-zone';
// As captured, the form takes a third of the page and the Preview two thirds
const FORM_WIDTH = { colspan: { default: 12, l: 4 } };
const PREVIEW_WIDTH = { colspan: { default: 12, l: 8 } };

/**
 * Create VPC (04, 05). The page is not a native form: the CIDR stepper buttons would submit it
 * and Enter in a field would press the first of them. "Create VPC" submits on click.
 */
export function CreateVpcPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [searchParams, setSearchParams] = useSearchParams();
  const mode: CreateVpcMode =
    searchParams.get(VPC_SEARCH_PARAMS.mode) === CREATE_VPC_MORE_MODE ? 'vpc-and-more' : 'vpc-only';
  const availabilityZones = useAvailabilityZones();
  const zones = useMemo(
    () =>
      (availabilityZones.data ?? [])
        .filter((zone) => !zone.zoneType || zone.zoneType === AVAILABILITY_ZONE_TYPE)
        .sort((first, second) => first.zoneName.localeCompare(second.zoneName)),
    [availabilityZones.data],
  );
  const zoneNames = useMemo(() => zones.map((zone) => zone.zoneName), [zones]);
  const [vpcOnly, setVpcOnly] = useState<VpcOnlyValues>(DEFAULT_VPC_ONLY_VALUES);
  const [vpcAndMore, setVpcAndMore] = useState<VpcAndMoreValues>(DEFAULT_VPC_AND_MORE_VALUES);
  const layout = useMemo(() => layoutOf(vpcAndMore, zoneNames), [vpcAndMore, zoneNames]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const createVpc = useCreateVpc();
  const runWorkflow = useRunVpcWorkflow();
  const isSubmitting = createVpc.isPending || runWorkflow.isPending;

  function selectMode(next: string): void {
    const params = new URLSearchParams(searchParams);
    if (next === 'vpc-and-more') params.set(VPC_SEARCH_PARAMS.mode, CREATE_VPC_MORE_MODE);
    else params.delete(VPC_SEARCH_PARAMS.mode);
    setSearchParams(params, { replace: true });
    setHasSubmitted(false);
  }

  function submitVpcOnly(): void {
    if (hasVpcOnlyErrors(validateVpcOnly(vpcOnly))) return;
    const input = toCreateVpcRequest(vpcOnly);
    createVpc.mutate(input, {
      onSuccess: (vpc) => {
        notify({
          type: 'success',
          content: `You successfully created ${vpc.vpcId}${input.name ? ` / ${input.name}` : ''}`,
        });
        navigate(vpcPaths.vpc(vpc.vpcId));
      },
      onError: (error) => reportError(error, 'Failed to create VPC'),
    });
  }

  function submitVpcAndMore(): void {
    if (hasVpcAndMoreErrors(validateVpcAndMore(vpcAndMore, zoneNames))) return;
    runWorkflow.mutate(toWorkflowRequest(vpcAndMore, zoneNames), {
      onSuccess: (workflow) =>
        navigate(vpcPaths.createVpcWorkflow, { state: workflowState(workflow) }),
      onError: (error) => reportError(error, 'Failed to create VPC'),
    });
  }

  function submit(): void {
    setHasSubmitted(true);
    if (mode === 'vpc-only') submitVpcOnly();
    else submitVpcAndMore();
  }

  const resourcesField = (
    <FormField
      label="Resources to create"
      info={<InfoLink topic="Resources to create" />}
      description="Create only the VPC resource or the VPC and other networking resources."
    >
      <Tiles
        value={mode}
        onChange={({ detail }) => selectMode(detail.value)}
        items={[
          { value: 'vpc-only', label: 'VPC only' },
          { value: 'vpc-and-more', label: 'VPC and more' },
        ]}
      />
    </FormField>
  );

  return (
    <Form
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Create VPC" />}
          description={mode === 'vpc-and-more' ? `${DESCRIPTION}${MORE_DESCRIPTION}` : DESCRIPTION}
        >
          Create VPC
        </Header>
      }
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={() => navigate(vpcPaths.vpcs)}>
            Cancel
          </Button>
          <Button variant="primary" loading={isSubmitting} onClick={submit}>
            Create VPC
          </Button>
        </SpaceBetween>
      }
    >
      {mode === 'vpc-only' ? (
        <VpcOnlyFields
          resourcesField={resourcesField}
          values={vpcOnly}
          errors={hasSubmitted ? validateVpcOnly(vpcOnly) : null}
          onChange={(changes) => setVpcOnly((current) => ({ ...current, ...changes }))}
        />
      ) : (
        <SpaceBetween size="l">
          {availabilityZones.error && (
            <ResourceErrorAlert
              error={availabilityZones.error}
              resourceLabel="Availability Zones"
              onRetry={() => void availabilityZones.refetch()}
            />
          )}
          <Grid gridDefinition={[FORM_WIDTH, PREVIEW_WIDTH]}>
            <VpcAndMoreFields
              resourcesField={resourcesField}
              values={vpcAndMore}
              errors={hasSubmitted ? validateVpcAndMore(vpcAndMore, zoneNames) : null}
              zones={zones}
              onChange={(changes) => setVpcAndMore((current) => ({ ...current, ...changes }))}
            />
            <CreateVpcPreview layout={layout} vpcCidrBlock={vpcAndMore.cidrBlock} />
          </Grid>
        </SpaceBetween>
      )}
    </Form>
  );
}
