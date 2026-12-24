import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { TABLE_ID } from '../route-tables/route-table-test-data';
import { SUBNET_ID } from '../subnets/subnet-test-data';
import { createVpcDetail, vpcApi } from '../vpcs/vpc-test-data';
import {
  createEndpoint,
  createGatewayEndpoint,
  createInstanceConnectEndpoint,
  createService,
  ENDPOINT_ID,
  ENDPOINTS_API,
  INSTANCE_CONNECT_ID,
  LOOKUP_MOCKS,
  OTHER_ZONE_SUBNET_ID,
  SECOND_SUBNET_ID,
} from './endpoint-test-data';
import type { EndpointSummary } from './endpoints-api';

const ENDPOINT_API = `${ENDPOINTS_API}/${ENDPOINT_ID}`;
const INSTANCE_CONNECT_API = `${ENDPOINTS_API}/${INSTANCE_CONNECT_ID}`;

type User = ReturnType<typeof userEvent.setup>;

function mockEndpoint(endpoint: EndpointSummary, routes: Parameters<typeof mockApi>[0] = {}) {
  const path = `${ENDPOINTS_API}/${endpoint.endpointId}`;
  return mockApi({
    ...LOOKUP_MOCKS,
    [path]: { body: { endpoint } },
    [`PATCH ${path}`]: { status: 204 },
    ...routes,
  });
}

async function openAction(user: User, name: string): Promise<void> {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Actions' })).toBeEnabled());
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(await screen.findByRole('menuitem', { name }));
}

async function chooseVpc(user: User): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /^VPC/ }));
  await user.click(await screen.findByRole('option', { name: /vpc-0app/ }));
}

describe('Endpoints list', () => {
  it('should list VPC endpoints and Instance Connect endpoints together', async () => {
    // Arrange
    mockApi({
      [ENDPOINTS_API]: {
        body: { endpoints: [createEndpoint(), createInstanceConnectEndpoint()] },
      },
    });

    // Act
    renderApp('/vpc/endpoints');

    // Assert
    const link = await screen.findByRole('link', { name: ENDPOINT_ID });
    expect(link).toHaveAttribute('href', `/vpc/endpoints/${ENDPOINT_ID}`);
    expect(within(link.closest('tr')!).getByText('Interface')).toBeInTheDocument();
    const other = screen.getByRole('link', { name: INSTANCE_CONNECT_ID }).closest('tr')!;
    expect(within(other).getByText('EC2 Instance Connect Endpoint')).toBeInTheDocument();
    expect(within(other).getByText('Create complete')).toBeInTheDocument();
  });

  it('should keep the success message when the list drops the deleted endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [ENDPOINTS_API]: () => ({ body: { endpoints: isDeleted ? [] : [createEndpoint()] } }),
      [`DELETE ${ENDPOINT_API}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp('/vpc/endpoints');
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_ID}` }));
    await openAction(user, 'Delete VPC endpoint');
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Endpoint ${ENDPOINT_ID} was deleted.`)).toBeInTheDocument();
    expect(await screen.findByText('No endpoints')).toBeInTheDocument();
  });

  it('should disable the actions that the endpoint type does not have', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [ENDPOINTS_API]: { body: { endpoints: [createGatewayEndpoint()] } } });
    renderApp('/vpc/endpoints');
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    const isDisabled = (name: RegExp) =>
      screen.getByRole('menuitem', { name }).getAttribute('aria-disabled') === 'true';
    expect(isDisabled(/^Manage route tables/)).toBe(false);
    expect(isDisabled(/^Manage policy/)).toBe(false);
    expect(isDisabled(/^Manage subnets/)).toBe(true);
    expect(isDisabled(/^Manage security groups/)).toBe(true);
    expect(isDisabled(/^Modify private DNS name/)).toBe(true);
    expect(isDisabled(/^Modify client IP preservation/)).toBe(true);
  });

  it('should not change the subnets of a rejected endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [ENDPOINTS_API]: { body: { endpoints: [createEndpoint({ state: 'rejected' })] } } });
    renderApp('/vpc/endpoints');
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    const action = screen.getByRole('menuitem', { name: /^Manage subnets/ });
    expect(action).toHaveAttribute('aria-disabled', 'true');
    await user.hover(action);
    // The same text also stands in a hidden element for screen readers
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'The endpoint service rejected this endpoint.',
    );
  });
});

describe('Endpoint details', () => {
  it('should show the addresses and tabs of an interface endpoint', async () => {
    // Arrange
    mockEndpoint(createEndpoint());

    // Act
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}`);

    // Assert
    expect(await screen.findByText('Private DNS names enabled')).toBeInTheDocument();
    expect(await screen.findByText('10.0.1.20')).toBeInTheDocument();
    expect(screen.getByText('com.amazonaws.us-east-1.sqs')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'eni-0sqs' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Subnets',
      'Security groups',
      'Policy',
      'Tags',
    ]);
  });

  it('should link the endpoint service of the account that an endpoint uses', async () => {
    // Arrange
    const serviceName = 'com.amazonaws.vpce.us-east-1.vpce-svc-0aaa';
    mockEndpoint(createEndpoint({ serviceName }));

    // Act
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}`);

    // Assert
    expect(await screen.findByRole('link', { name: serviceName })).toHaveAttribute(
      'href',
      '/vpc/endpoint-services/vpce-svc-0aaa',
    );
  });

  it('should show the route tables and no addresses of a gateway endpoint', async () => {
    // Arrange
    mockEndpoint(createGatewayEndpoint());

    // Act
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}`);

    // Assert
    expect(await screen.findByRole('link', { name: TABLE_ID })).toBeInTheDocument();
    expect(screen.queryByText('DNS names')).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Route tables',
      'Policy',
      'Tags',
    ]);
  });

  it('should show the policy as indented JSON', async () => {
    // Arrange
    mockEndpoint(createEndpoint());

    // Act
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}?tab=policy`);

    // Assert
    expect(await screen.findByLabelText('Endpoint policy')).toHaveTextContent('"Effect": "Allow"');
    expect(screen.getByText(/without applying it/)).toBeInTheDocument();
  });

  it('should say when the endpoint does not exist', async () => {
    // Arrange
    mockApi({
      [ENDPOINT_API]: {
        status: 404,
        body: errorBody('InvalidVpcEndpointId.NotFound', 'It does not exist'),
      },
    });

    // Act
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}`);

    // Assert
    expect(await screen.findByText('Endpoint not found')).toBeInTheDocument();
  });
});

describe('Endpoint settings', () => {
  it('should turn private DNS names off in a dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEndpoint(createEndpoint());
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}`);
    await openAction(user, 'Modify private DNS name');
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.click(within(dialog).getByRole('checkbox', { name: 'Enable for this endpoint' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`The private DNS name of endpoint ${ENDPOINT_ID} was turned off.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', ENDPOINT_API)).toEqual([
      { privateDnsEnabled: false },
    ]);
  });

  it('should not turn private DNS names on in a VPC without DNS hostnames', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEndpoint(createEndpoint({ privateDnsEnabled: false }), {
      [vpcApi('vpc-0app')]: {
        body: { vpc: createVpcDetail({ vpcId: 'vpc-0app', dnsHostnames: false }) },
      },
    });
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}`);
    await openAction(user, 'Modify private DNS name');
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.click(within(dialog).getByRole('checkbox', { name: 'Enable for this endpoint' }));
    expect(await within(dialog).findByText(/Turn on DNS resolution/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(dialog).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', ENDPOINT_API)).toEqual([]);
  });

  it('should keep the dialog open with the error when the change is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    mockEndpoint(createEndpoint(), {
      [`PATCH ${ENDPOINT_API}`]: {
        status: 400,
        body: errorBody('InvalidParameter', 'Another endpoint has a conflicting DNS domain.'),
      },
    });
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}`);
    await openAction(user, 'Modify private DNS name');
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: 'Enable for this endpoint' }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await dialog.findByText(/conflicting DNS domain/)).toBeInTheDocument();
    expect(dialog.getByRole('checkbox', { name: 'Enable for this endpoint' })).not.toBeChecked();
  });

  it('should turn client IP preservation on for an Instance Connect endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEndpoint(createInstanceConnectEndpoint());
    renderApp(`/vpc/endpoints/${INSTANCE_CONNECT_ID}`);
    await openAction(user, 'Modify client IP preservation');
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.click(within(dialog).getByRole('checkbox', { name: 'Preserve Client IP' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/was turned on\./)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', INSTANCE_CONNECT_API)).toEqual([
      { preserveClientIp: true },
    ]);
  });

  it('should save the route tables of a gateway endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEndpoint(createGatewayEndpoint());
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}/manage-route-tables`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Select rtb-0data' }));
    await user.click(screen.getByRole('checkbox', { name: `Select ${TABLE_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/The route tables of endpoint .* were updated/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', ENDPOINT_API)).toEqual([
      { routeTableIds: { add: ['rtb-0data'], remove: [TABLE_ID] } },
    ]);
  });

  it('should move an interface endpoint to another subnet of the zone', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEndpoint(createEndpoint());
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}/manage-subnets`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Subnet in us-east-1a/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SECOND_SUBNET_ID) }));
    await user.click(screen.getByRole('checkbox', { name: 'Select us-east-1b' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/The subnets of endpoint .* were updated/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', ENDPOINT_API)).toEqual([
      { subnetIds: { add: [SECOND_SUBNET_ID, OTHER_ZONE_SUBNET_ID], remove: [SUBNET_ID] } },
    ]);
  });

  it('should not save an interface endpoint without a subnet or a security group', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEndpoint(createEndpoint());
    const { unmount } = renderApp(`/vpc/endpoints/${ENDPOINT_ID}/manage-subnets`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Select us-east-1a' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Choose at least one subnet.')).toBeInTheDocument();
    unmount();

    // Act
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}/manage-security-groups`);
    await user.click(await screen.findByRole('button', { name: 'Remove web' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Choose at least one security group.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', ENDPOINT_API)).toEqual([]);
  });

  it('should put the full access policy back', async () => {
    // Arrange
    const user = userEvent.setup();
    const policyDocument = '{"Statement":[]}';
    const fetchMock = mockEndpoint(createEndpoint({ policyDocument }));
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}/manage-policy`);
    expect(await screen.findByLabelText('Endpoint policy')).toBeInTheDocument();
    expect(screen.getByText(/without applying it/)).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: /^Full access/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(/The policy settings of endpoint .* were updated/),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', ENDPOINT_API)).toEqual([
      { policy: { document: null, previous: policyDocument } },
    ]);
  });

  it('should explain why a page does not fit the endpoint type', async () => {
    // Arrange
    mockEndpoint(createEndpoint());

    // Act
    renderApp(`/vpc/endpoints/${ENDPOINT_ID}/manage-route-tables`);

    // Assert
    expect(await screen.findByText('Only gateway endpoints have route tables.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });
});

describe('Create endpoint', () => {
  it('should ask for the service and the VPC before it sends anything', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(LOOKUP_MOCKS);
    renderApp('/vpc/endpoints/create');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create endpoint' }));

    // Assert
    expect(await screen.findByText('Choose a service.')).toBeInTheDocument();
    expect(screen.getByText('Choose a VPC.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ENDPOINTS_API)).toEqual([]);
  });

  it('should list the services of AWS without the endpoint services of the account', async () => {
    // Arrange
    const ownName = 'com.amazonaws.vpce.us-east-1.vpce-svc-0aaa';
    mockApi({
      ...LOOKUP_MOCKS,
      [`${ENDPOINTS_API}/services`]: {
        body: {
          services: [
            createService(),
            createService({ serviceName: ownName, owner: '000000000000' }),
          ],
        },
      },
    });

    // Act
    renderApp('/vpc/endpoints/create');

    // Assert
    expect(await screen.findByText(createService().serviceName)).toBeInTheDocument();
    expect(screen.queryByText(ownName)).not.toBeInTheDocument();
  });

  it('should create an interface endpoint in a zone of the service', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEndpoint(createEndpoint(), {
      [`POST ${ENDPOINTS_API}`]: { status: 201, body: { endpoint: createEndpoint() } },
    });
    renderApp('/vpc/endpoints/create');
    await user.click(await screen.findByRole('radio', { name: /^Select .*\.sqs \(Interface\)/ }));
    await chooseVpc(user);
    await user.click(await screen.findByRole('checkbox', { name: 'Select us-east-1a' }));
    expect(screen.getByRole('checkbox', { name: 'Select us-east-1c' })).toBeDisabled();
    expect(screen.getByText(/without applying it/)).toBeInTheDocument();

    // Act
    await user.type(
      screen.getByRole('textbox', { name: 'IPv4 address in us-east-1a' }),
      '10.0.1.9',
    );
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));

    // Assert
    expect(await screen.findByText(`Endpoint ${ENDPOINT_ID} was created.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ENDPOINTS_API)).toEqual([
      {
        type: 'Interface',
        tags: [],
        vpcId: 'vpc-0app',
        serviceName: 'com.amazonaws.us-east-1.sqs',
        subnets: [{ subnetId: SUBNET_ID, ipv4Address: '10.0.1.9' }],
        securityGroupIds: [],
        privateDnsEnabled: true,
        ipAddressType: 'ipv4',
      },
    ]);
  });

  it('should create a gateway endpoint with a route table', async () => {
    // Arrange
    const user = userEvent.setup();
    const endpoint = createGatewayEndpoint();
    const fetchMock = mockEndpoint(endpoint, {
      [`POST ${ENDPOINTS_API}`]: { status: 201, body: { endpoint } },
    });
    renderApp('/vpc/endpoints/create');
    await user.click(await screen.findByRole('radio', { name: /^Select .*\.s3 \(Gateway\)/ }));
    await chooseVpc(user);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Select rtb-0data' }));
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));

    // Assert
    expect(await screen.findByText(`Endpoint ${ENDPOINT_ID} was created.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ENDPOINTS_API)).toMatchObject([
      { type: 'Gateway', routeTableIds: ['rtb-0data'] },
    ]);
  });

  it('should create an Instance Connect endpoint without a service', async () => {
    // Arrange
    const user = userEvent.setup();
    const endpoint = createInstanceConnectEndpoint();
    const fetchMock = mockEndpoint(endpoint, {
      [`POST ${ENDPOINTS_API}`]: { status: 201, body: { endpoint } },
    });
    renderApp('/vpc/endpoints/create');
    await user.click(await screen.findByRole('radio', { name: /^EC2 Instance Connect Endpoint/ }));
    await chooseVpc(user);

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Preserve Client IP/ }));
    await user.click(screen.getByRole('button', { name: /^Subnet/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_ID) }));
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));

    // Assert
    expect(await screen.findByText(`Endpoint ${INSTANCE_CONNECT_ID} was created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', ENDPOINTS_API)).toMatchObject([
      { type: 'InstanceConnect', subnetId: SUBNET_ID, preserveClientIp: true },
    ]);
  });

  it('should say when no endpoint service has the name', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...LOOKUP_MOCKS,
      [`${ENDPOINTS_API}/services?serviceName=nope`]: {
        status: 400,
        body: errorBody('InvalidServiceName', "The Vpc Endpoint Service 'nope' does not exist"),
      },
    });
    renderApp('/vpc/endpoints/create');
    await user.click(await screen.findByRole('radio', { name: /^Endpoint services that use/ }));

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Service name' }), 'nope');
    await user.click(screen.getByRole('button', { name: 'Verify service' }));

    // Assert
    expect(await screen.findByText('No endpoint service has this name.')).toBeInTheDocument();
  });
});
