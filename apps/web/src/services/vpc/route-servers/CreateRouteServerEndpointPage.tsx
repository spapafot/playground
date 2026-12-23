import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { SubnetSelect } from '../../ec2/components/SubnetSelect';
import { EditResourceForm } from '../components/EditResourceForm';
import { NameTagField, TagsContainer } from '../components/NameAndTagsFields';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useNameAndTags } from '../components/use-name-and-tags';
import { routeServerPaths } from '../vpc-paths';
import { CREATE_ENDPOINT_TITLE, ENDPOINTS_TAB, NO_VPC_REASON } from './route-server-pages';
import { routeServersApi } from './route-servers-api';
import { useRouteServer, useRouteServerChange } from './route-servers-queries';

const SUBNET_CONTROL_ID = 'route-server-endpoint-subnet';

interface EndpointFormProps {
  routeServerId: string;
  vpcId: string;
}

function EndpointForm({ routeServerId, vpcId }: EndpointFormProps) {
  const nameAndTags = useNameAndTags();
  const [subnetId, setSubnetId] = useState<string | null>(null);
  type EndpointInput = Parameters<typeof routeServersApi.createEndpoint>[1];
  return (
    <EditResourceForm
      flashId={`vpc-create-route-server-endpoint-${routeServerId}`}
      update={useRouteServerChange((input: EndpointInput) =>
        routeServersApi.createEndpoint(routeServerId, input),
      )}
      toInput={() =>
        nameAndTags.isValid && subnetId ? { ...nameAndTags.toInput(), subnetId } : null
      }
      successText="The route server endpoint was created."
      failureHeader="Failed to create route server endpoint"
      returnPath={routeServerPaths.details(routeServerId, ENDPOINTS_TAB)}
      submitLabel={CREATE_ENDPOINT_TITLE}
    >
      {(showErrors) => {
        const isSubnetMissing = showErrors && subnetId === null;
        return [
          <Container
            key="settings"
            header={<Header variant="h2">Route server endpoint settings</Header>}
          >
            <SpaceBetween size="l">
              <NameTagField
                form={nameAndTags}
                showErrors={showErrors}
                placeholder="my-route-server-endpoint-01"
              />
              <FormField label="Route server">{routeServerId}</FormField>
              <FormField
                label="Subnet"
                description="Create two endpoints per subnet for redundancy."
                controlId={SUBNET_CONTROL_ID}
                errorText={isSubnetMissing ? 'Select a subnet.' : undefined}
              >
                <SubnetSelect
                  controlId={SUBNET_CONTROL_ID}
                  vpcId={vpcId}
                  selectedSubnetId={subnetId}
                  invalid={isSubnetMissing}
                  onChange={setSubnetId}
                />
              </FormField>
            </SpaceBetween>
          </Container>,
          <TagsContainer key="tags" form={nameAndTags} showErrors={showErrors} />,
        ];
      }}
    </EditResourceForm>
  );
}

export function CreateRouteServerEndpointPage() {
  const { routeServerId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={routeServerId}
      heading={CREATE_ENDPOINT_TITLE}
      resourceType="route server"
      query={useRouteServer(routeServerId)}
      listHref={routeServerPaths.list}
      listTitle="Route servers"
    >
      {({ vpcId }) =>
        vpcId === null ? (
          <Alert type="info">{NO_VPC_REASON}</Alert>
        ) : (
          <EndpointForm routeServerId={routeServerId} vpcId={vpcId} />
        )
      }
    </ResourceDetailLayout>
  );
}
