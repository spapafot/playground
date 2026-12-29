import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { createSubnet, NETWORK_MOCKS, SUBNET_ID, VPC_ID } from '../subnets/subnet-test-data';
import type {
  AuthorizationRule,
  ClientVpnEndpointSummary,
  ClientVpnRoute,
  TargetNetwork,
} from './client-vpn-api';

const LIST_API = '/api/vpc/client-vpn-endpoints';
const ENDPOINT_ID = 'cvpn-endpoint-0aaa';
const ENDPOINT_API = `${LIST_API}/${ENDPOINT_ID}`;
const LIST_PATH = '/vpc/client-vpn-endpoints';
const DETAILS_PATH = `${LIST_PATH}/${ENDPOINT_ID}`;
const ASSOCIATION_ID = 'cvpn-assoc-0aaa';
const GROUP_ID = 'sg-0aaa';
const OTHER_GROUP_ID = 'sg-0staff';
const SERVER_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/server';
const SAML_ARN = 'arn:aws:iam::000000000000:saml-provider/corp';
const HANDLER_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:AWSClientVPN-check';

function endpoint(changes: Partial<ClientVpnEndpointSummary> = {}): ClientVpnEndpointSummary {
  return {
    clientVpnEndpointId: ENDPOINT_ID,
    name: 'staff',
    description: 'Remote staff',
    state: 'pending-associate',
    dnsName: `${ENDPOINT_ID}.prod.clientvpn.us-east-1.amazonaws.com`,
    clientCidrBlock: '10.100.0.0/22',
    endpointIpAddressType: 'ipv4',
    trafficIpAddressType: 'dual-stack',
    transportProtocol: 'udp',
    clientCertificateArn: SERVER_ARN,
    samlProviderArn: null,
    createdAt: '2026-01-02T03:04:05Z',
    tags: [{ key: 'Name', value: 'staff' }],
    serverCertificateArn: SERVER_ARN,
    connectionLog: null,
    clientConnectHandlerArn: null,
    dnsServers: [],
    splitTunnel: false,
    vpcId: null,
    securityGroupIds: [],
    vpnPort: 443,
    sessionTimeoutHours: 24,
    disconnectOnSessionTimeout: true,
    loginBanner: null,
    clientRouteEnforcement: false,
    ...changes,
  };
}

const TARGET_NETWORK: TargetNetwork = {
  associationId: ASSOCIATION_ID,
  subnetId: SUBNET_ID,
  vpcId: VPC_ID,
  state: 'associated',
  securityGroupIds: [GROUP_ID],
};
const AVAILABLE_ENDPOINT = { state: 'available', vpcId: VPC_ID, securityGroupIds: [GROUP_ID] };
const GROUPS = {
  body: {
    securityGroups: [
      { groupId: GROUP_ID, groupName: 'clients', description: 'Clients', vpcId: VPC_ID },
      { groupId: OTHER_GROUP_ID, groupName: 'staff', description: 'Staff', vpcId: VPC_ID },
    ],
  },
};
const LOOKUPS = {
  ...NETWORK_MOCKS,
  '/api/apigateway/domain-names/certificates': {
    body: {
      certificates: [
        { arn: SERVER_ARN, domainName: 'vpn.example.com', status: 'ISSUED' },
        { arn: 'arn:pending', domainName: 'new.example.com', status: 'PENDING_VALIDATION' },
      ],
    },
  },
  '/api/iam/identity-providers': {
    body: {
      identityProviders: [
        { arn: SAML_ARN, name: 'corp', type: 'SAML', createDate: null },
        { arn: 'arn:oidc', name: 'web', type: 'OIDC', createDate: null },
      ],
    },
  },
  '/api/cloudwatch/log-groups': { body: { logGroups: [{ name: '/vpn/clients' }] } },
  '/api/lambda/functions': {
    body: {
      functions: [
        { functionName: 'AWSClientVPN-check', functionArn: HANDLER_ARN },
        { functionName: 'other', functionArn: 'arn:other' },
      ],
    },
  },
  [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: GROUPS,
  '/api/ec2/network/security-groups': GROUPS,
  [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: { body: { subnets: [createSubnet()] } },
  [`/api/vpc/subnets?vpcId=${VPC_ID}`]: { body: { subnets: [createSubnet()] } },
};

function mockEndpoint(changes: Partial<ClientVpnEndpointSummary> = {}) {
  return { [ENDPOINT_API]: { body: { clientVpnEndpoint: endpoint(changes) } } };
}

async function choose(user: UserEvent, label: RegExp, option: RegExp): Promise<void> {
  await user.click(await screen.findByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

function enter(label: RegExp, value: string): void {
  fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } });
}

async function chooseRowAction(
  user: UserEvent,
  row: string,
  menu: string,
  action: string,
): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: `Select ${row}` }));
  await user.click(screen.getByRole('button', { name: menu }));
  await user.click(await screen.findByRole('menuitem', { name: action }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Client VPN endpoints list', () => {
  it('should delete an endpoint and keep the message', async () => {
    // Arrange
    const user = userEvent.setup();
    let endpoints = [endpoint()];
    mockApi({
      [LIST_API]: () => ({ body: { clientVpnEndpoints: endpoints } }),
      [`DELETE ${ENDPOINT_API}`]: () => {
        endpoints = [];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    expect(await screen.findByText('Pending associate')).toBeInTheDocument();

    // Act
    await chooseRowAction(user, ENDPOINT_ID, 'Actions', 'Delete Client VPN endpoint');
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No Client VPN endpoints')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${ENDPOINT_ID}.*deleted`))).toBeInTheDocument();
  });

  it('should not delete an endpoint with a target network', async () => {
    const user = userEvent.setup();
    mockApi({ [LIST_API]: { body: { clientVpnEndpoints: [endpoint(AVAILABLE_ENDPOINT)] } } });
    renderApp(LIST_PATH);

    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    expect(
      await screen.findByRole('menuitem', { name: /^Delete Client VPN endpoint/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('Create Client VPN endpoint', () => {
  const SUBMIT = { name: 'Create Client VPN endpoint' };

  it('should offer to request and import a certificate, and to load the list again', async () => {
    mockApi(LOOKUPS);

    renderApp(`${LIST_PATH}/create`);

    // Once for the server and the client certificate, which share the list
    expect(await screen.findByRole('button', { name: 'Refresh certificates' })).toBeEnabled();
    expect(screen.getByRole('link', { name: /^Request certificate/ })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByRole('link', { name: /^Import certificate/ })).toHaveAttribute(
      'href',
      '/acm/certificates/import',
    );
  });

  it('should name every missing field and create a standard endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOOKUPS,
      ...mockEndpoint(),
      [`POST ${LIST_API}`]: { status: 201, body: { clientVpnEndpoint: endpoint() } },
    });
    renderApp(`${LIST_PATH}/create`);
    await user.click(await screen.findByRole('checkbox', { name: /^Use user-based/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Enable log details/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Enable client connect handler/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Enable client login banner/ }));

    // Act and assert: the messages
    await user.click(screen.getByRole('button', SUBMIT));
    for (const message of [
      'Enter an IPv4 CIDR block such as 10.100.0.0/22.',
      'Select a server certificate.',
      'Select a client certificate.',
      'Select a SAML provider.',
      'Select a log group.',
      'Select a function.',
      'Enter the text of the banner, up to 1400 characters.',
    ]) {
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([]);

    // Act: fill the form
    enter(/^Client IPv4 CIDR/, '10.100.0.0/22');
    await user.click(screen.getByRole('button', { name: /^Server certificate ARN/ }));
    expect(await screen.findByRole('option', { name: /new\.example\.com/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('option', { name: /vpn\.example\.com/ }));
    await choose(user, /^Client certificate ARN/, /vpn\.example\.com/);
    await user.click(screen.getByRole('button', { name: /^SAML provider ARN/ }));
    expect(await screen.findByRole('option', { name: /corp/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /web/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /corp/ }));
    await choose(user, /^CloudWatch Logs log group name/, /clients/);
    await choose(user, /^Client connect handler ARN/, /AWSClientVPN-check/);
    enter(/^Client login banner text/, 'Staff only');
    await user.click(screen.getByRole('button', SUBMIT));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: ENDPOINT_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([
      {
        description: '',
        serverCertificateArn: SERVER_ARN,
        connectionLog: { logGroupName: '/vpn/clients', logStreamName: null },
        clientConnectHandlerArn: HANDLER_ARN,
        dnsServers: [],
        splitTunnel: false,
        vpcId: null,
        securityGroupIds: [],
        vpnPort: 443,
        sessionTimeoutHours: 24,
        disconnectOnSessionTimeout: true,
        loginBanner: 'Staff only',
        clientRouteEnforcement: false,
        clientCidrBlock: '10.100.0.0/22',
        endpointIpAddressType: 'ipv4',
        trafficIpAddressType: 'ipv4',
        transportProtocol: 'udp',
        clientCertificateArn: SERVER_ARN,
        samlProviderArn: SAML_ARN,
        tags: [],
      },
    ]);
  });

  it('should clear the VPC and its security groups without sending the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(LOOKUPS);
    renderApp(`${LIST_PATH}/create`);
    await choose(user, /^VPC ID/, new RegExp(VPC_ID));

    // Act
    await user.click(screen.getByRole('button', { name: 'Clear VPC' }));

    // Assert
    expect(screen.queryByRole('button', { name: 'Clear VPC' })).not.toBeInTheDocument();
    expect(screen.queryByText('Select a server certificate.')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([]);
  });

  it('should create an endpoint with the quickstart', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOOKUPS,
      ...mockEndpoint(AVAILABLE_ENDPOINT),
      [`POST ${LIST_API}/quickstart`]: { status: 201, body: { clientVpnEndpoint: endpoint() } },
    });
    renderApp(`${LIST_PATH}/create`);
    await user.click(await screen.findByRole('radio', { name: /^Quickstart/ }));
    expect(screen.queryByText('Other parameters')).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', SUBMIT));
    expect(await screen.findByText('Select a VPC.')).toBeInTheDocument();
    expect(screen.getByText('Choose at least one subnet.')).toBeInTheDocument();
    enter(/^Client IPv4 CIDR/, '10.100.0.0/22');
    await choose(user, /^Server certificate ARN/, /vpn\.example\.com/);
    await choose(user, /^VPC/, new RegExp(VPC_ID));
    await user.click(await screen.findByRole('checkbox', { name: /us-east-1a/ }));
    await user.click(screen.getByRole('button', SUBMIT));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: ENDPOINT_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${LIST_API}/quickstart`)).toEqual([
      {
        clientCidrBlock: '10.100.0.0/22',
        vpcId: VPC_ID,
        subnetIds: [SUBNET_ID],
        serverCertificateArn: SERVER_ARN,
        tags: [],
      },
    ]);
  });
});

describe('Modify Client VPN endpoint', () => {
  it('should keep the VPC while it has a target network and save the changes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOOKUPS,
      ...mockEndpoint({
        ...AVAILABLE_ENDPOINT,
        connectionLog: { logGroupName: '/vpn/deleted', logStreamName: null },
      }),
      [`PATCH ${ENDPOINT_API}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify`);
    const submit = await screen.findByRole('button', { name: 'Modify Client VPN endpoint' });

    // Assert: what cannot change
    expect(screen.queryByRole('button', { name: /^VPC ID/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Transport protocol')).not.toBeInTheDocument();
    expect(await screen.findByText('/vpn/deleted')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('checkbox', { name: /^Enable split-tunnel/ }));
    enter(/^DNS server 1 IP address/, '10.0.0.2');
    await user.click(screen.getByRole('radio', { name: '1194' }));
    await user.click(submit);

    // Assert
    expect(
      await screen.findByText(`Client VPN endpoint ${ENDPOINT_ID} was modified.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', ENDPOINT_API)).toEqual([
      { splitTunnel: true, dnsServers: { servers: ['10.0.0.2'], previous: [] }, vpnPort: 1194 },
    ]);
  });

  it('should send only the log stream when the log group did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOOKUPS,
      ...mockEndpoint({ connectionLog: { logGroupName: '/vpn/clients', logStreamName: 'all' } }),
      [`PATCH ${ENDPOINT_API}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify`);
    const stream = await screen.findByRole('textbox', { name: /^CloudWatch Logs log stream/ });

    // Act
    await user.clear(stream);
    await user.type(stream, 'staff');
    await user.click(screen.getByRole('button', { name: 'Modify Client VPN endpoint' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', ENDPOINT_API)).toEqual([
        { connectionLog: { logStreamName: 'staff' } },
      ]),
    );
  });

  it('should ask for a security group of a new VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...LOOKUPS, ...mockEndpoint() });
    renderApp(`${DETAILS_PATH}/modify`);

    // Act
    await choose(user, /^VPC ID/, new RegExp(VPC_ID));
    await user.click(screen.getByRole('button', { name: 'Modify Client VPN endpoint' }));

    // Assert
    expect(await screen.findByText('Choose at least one security group.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', ENDPOINT_API)).toEqual([]);
  });
});

describe('Client VPN endpoint details', () => {
  const NETWORKS_API = `${ENDPOINT_API}/target-networks`;
  const RULES_API = `${ENDPOINT_API}/authorization-rules`;
  const ROUTES_API = `${ENDPOINT_API}/routes`;

  it('should show the settings with links to the log group and the function', async () => {
    mockApi({
      ...LOOKUPS,
      ...mockEndpoint({
        connectionLog: { logGroupName: '/vpn/clients', logStreamName: 'all' },
        clientConnectHandlerArn: HANDLER_ARN,
        samlProviderArn: SAML_ARN,
      }),
      [NETWORKS_API]: { body: { targetNetworks: [] } },
    });
    renderApp(DETAILS_PATH);

    expect(await screen.findByRole('link', { name: '/vpn/clients' })).toHaveAttribute(
      'href',
      '/cloudwatch/log-groups/%2Fvpn%2Fclients',
    );
    expect(screen.getByRole('link', { name: HANDLER_ARN })).toHaveAttribute(
      'href',
      '/lambda/functions/AWSClientVPN-check',
    );
    expect(screen.getByText('Mutual authentication, Federated authentication')).toBeInTheDocument();
    expect(screen.getByText(/no client can connect to them/)).toBeInTheDocument();
    expect(screen.getByText('Dual-stack')).toBeInTheDocument();
  });

  it('should show a not-found state for an unknown endpoint', async () => {
    mockApi({
      [ENDPOINT_API]: {
        status: 404,
        body: errorBody('InvalidClientVpnEndpointId.NotFound', 'Not there'),
      },
    });
    renderApp(DETAILS_PATH);

    expect(await screen.findByText('Client VPN endpoint not found')).toBeInTheDocument();
  });

  it('should download the client configuration', async () => {
    // Arrange
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:configuration');
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = createObjectURL;
        static revokeObjectURL = vi.fn();
      },
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    mockApi({
      ...mockEndpoint(),
      [NETWORKS_API]: { body: { targetNetworks: [] } },
      [`${ENDPOINT_API}/client-configuration`]: { body: { clientConfiguration: 'client' } },
    });
    renderApp(DETAILS_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Download client configuration' }),
    );

    // Assert
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(createObjectURL).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it('should associate the first subnet and disassociate it again', async () => {
    // Arrange
    const user = userEvent.setup();
    let networks: TargetNetwork[] = [];
    const fetchMock = mockApi({
      ...LOOKUPS,
      ...mockEndpoint(),
      [NETWORKS_API]: () => ({ body: { targetNetworks: networks } }),
      [`POST ${NETWORKS_API}`]: () => {
        networks = [TARGET_NETWORK];
        return { status: 204 };
      },
      [`DELETE ${NETWORKS_API}/${ASSOCIATION_ID}`]: () => {
        networks = [];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(DETAILS_PATH);
    expect(await screen.findByText('No target network associations')).toBeInTheDocument();

    // Act: associate
    const [openButton] = screen.getAllByRole('button', { name: 'Associate target network' });
    if (!openButton) throw new Error('No button to associate a target network');
    await user.click(openButton);
    const dialog = within(await screen.findByRole('dialog'));
    const confirm = dialog.getByRole('button', { name: 'Associate target network' });
    await user.click(confirm);
    expect(await screen.findByText('Select a subnet.')).toBeInTheDocument();
    // The table behind the dialog has a header "VPC ID"
    await choose(user, /^VPC(?! ID)/, new RegExp(VPC_ID));
    await choose(user, /^Choose a subnet to associate/, new RegExp(SUBNET_ID));
    await user.click(confirm);

    // Assert
    expect(
      await screen.findByText(`Subnet ${SUBNET_ID} was associated with ${ENDPOINT_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', NETWORKS_API)).toEqual([{ subnetId: SUBNET_ID }]);

    // Act: disassociate
    await chooseRowAction(
      user,
      ASSOCIATION_ID,
      'Actions for target network associations',
      'Disassociate target network',
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Disassociate target network',
      }),
    );

    // Assert
    expect(
      await screen.findByText(`Subnet ${SUBNET_ID} was disassociated from ${ENDPOINT_ID}.`),
    ).toBeInTheDocument();
  });

  it('should apply another security group and send only the change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOOKUPS,
      ...mockEndpoint(AVAILABLE_ENDPOINT),
      [NETWORKS_API]: { body: { targetNetworks: [TARGET_NETWORK] } },
      [`PUT ${ENDPOINT_API}/security-groups`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}?tab=security-groups`);
    expect(await screen.findByRole('link', { name: GROUP_ID })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply security groups' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: /^Security group IDs/ }));
    await user.click(await dialog.findByRole('option', { name: new RegExp(OTHER_GROUP_ID) }));
    await user.click(dialog.getByRole('button', { name: 'Apply security groups' }));

    // Assert
    expect(
      await screen.findByText(`The security groups were applied to ${ENDPOINT_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${ENDPOINT_API}/security-groups`)).toEqual([
      { securityGroupIds: { add: [OTHER_GROUP_ID], remove: [] } },
    ]);
  });

  it('should show a chosen security group that was deleted meanwhile and let the user remove it', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const listGroups = () => ({
      body: {
        securityGroups: GROUPS.body.securityGroups.filter(
          ({ groupId }) => !isDeleted || groupId !== OTHER_GROUP_ID,
        ),
      },
    });
    const fetchMock = mockApi({
      ...LOOKUPS,
      ...mockEndpoint(AVAILABLE_ENDPOINT),
      [NETWORKS_API]: { body: { targetNetworks: [TARGET_NETWORK] } },
      [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: listGroups,
      [`PUT ${ENDPOINT_API}/security-groups`]: () => {
        isDeleted = true;
        return {
          status: 400,
          body: errorBody(
            'InvalidGroup.NotFound',
            `The security group '${OTHER_GROUP_ID}' is gone`,
          ),
        };
      },
    });
    renderApp(`${DETAILS_PATH}?tab=security-groups`);
    expect(await screen.findByRole('link', { name: GROUP_ID })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply security groups' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /^Security group IDs/ }));
    await user.click(await dialog.findByRole('option', { name: new RegExp(OTHER_GROUP_ID) }));
    const confirm = dialog.getByRole('button', { name: 'Apply security groups' });
    await user.click(confirm);
    const warning = await dialog.findByText(`${OTHER_GROUP_ID} no longer exists. Remove it.`);
    // The token has a text, not only its remove button
    expect(dialog.getByText(OTHER_GROUP_ID)).toBeInTheDocument();

    // Act
    await user.click(dialog.getByRole('button', { name: `Remove ${OTHER_GROUP_ID}` }));

    // Assert
    expect(warning).not.toBeInTheDocument();
    await user.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'PUT', `${ENDPOINT_API}/security-groups`)).toEqual([
      { securityGroupIds: { add: [OTHER_GROUP_ID], remove: [] } },
    ]);
  });

  it('should close the security groups without a request or message when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOOKUPS,
      ...mockEndpoint(AVAILABLE_ENDPOINT),
      [NETWORKS_API]: { body: { targetNetworks: [TARGET_NETWORK] } },
    });
    renderApp(`${DETAILS_PATH}?tab=security-groups`);
    expect(await screen.findByRole('link', { name: GROUP_ID })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply security groups' }));

    // Act
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Apply security groups',
      }),
    );

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'PUT', `${ENDPOINT_API}/security-groups`)).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Dismiss notification' })).toBeNull();
  });

  it('should not apply security groups before there is a VPC', async () => {
    mockApi({
      ...LOOKUPS,
      ...mockEndpoint(),
      [NETWORKS_API]: { body: { targetNetworks: [] } },
    });
    renderApp(`${DETAILS_PATH}?tab=security-groups`);

    expect(await screen.findByRole('button', { name: /^Apply security groups/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should add a rule for a group and remove a rule for all users', async () => {
    // Arrange
    const user = userEvent.setup();
    const everyone: AuthorizationRule = {
      destinationCidrBlock: '10.0.0.0/16',
      accessGroupId: null,
      state: 'active',
      description: '',
    };
    let rules = [everyone];
    const removal = `${RULES_API}?destinationCidrBlock=10.0.0.0%2F16`;
    const fetchMock = mockApi({
      ...mockEndpoint(AVAILABLE_ENDPOINT),
      [NETWORKS_API]: { body: { targetNetworks: [TARGET_NETWORK] } },
      [RULES_API]: () => ({ body: { authorizationRules: rules } }),
      [`POST ${RULES_API}`]: { status: 204 },
      [`DELETE ${removal}`]: () => {
        rules = [];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(`${DETAILS_PATH}?tab=authorization-rules`);
    expect(await screen.findByRole('cell', { name: 'All users' })).toBeInTheDocument();

    // Act: add
    await user.click(screen.getByRole('button', { name: 'Add authorization rule' }));
    const dialog = within(await screen.findByRole('dialog'));
    const confirm = dialog.getByRole('button', { name: 'Add authorization rule' });
    await user.click(dialog.getByRole('radio', { name: /specific access group/ }));
    enter(/^Destination network to enable access/, '10.0.0.1/8');
    await user.click(confirm);
    expect(
      await screen.findByText('The CIDR block has host bits. Use 10.0.0.0/8.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter the ID of an access group.')).toBeInTheDocument();
    enter(/^Destination network to enable access/, '10.0.0.0/8');
    enter(/^Access group ID/, 'developers');
    await user.click(confirm);

    // Assert
    expect(
      await screen.findByText('The authorization rule 10.0.0.0/8 for developers was added.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RULES_API)).toEqual([
      { destinationCidrBlock: '10.0.0.0/8', accessGroupId: 'developers', description: '' },
    ]);

    // Act: remove
    await chooseRowAction(
      user,
      '10.0.0.0/16 for all users',
      'Actions for authorization rules',
      'Remove authorization rule',
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Remove authorization rule',
      }),
    );

    // Assert
    expect(await screen.findByText('No authorization rules')).toBeInTheDocument();
    expect(
      screen.getByText('The authorization rule 10.0.0.0/16 for all users was removed.'),
    ).toBeInTheDocument();
  });

  it('should create a local route and keep the route of the target network', async () => {
    // Arrange
    const user = userEvent.setup();
    const automatic: ClientVpnRoute = {
      destinationCidrBlock: '10.0.0.0/16',
      targetSubnetId: SUBNET_ID,
      type: 'Nat',
      origin: 'associate',
      state: 'active',
      description: '',
    };
    const manual = {
      ...automatic,
      destinationCidrBlock: '0.0.0.0/0',
      origin: 'add-route',
    };
    let routes = [automatic, manual];
    const removal = `${ROUTES_API}?destinationCidrBlock=0.0.0.0%2F0&targetSubnetId=${SUBNET_ID}`;
    const fetchMock = mockApi({
      ...mockEndpoint(AVAILABLE_ENDPOINT),
      [NETWORKS_API]: { body: { targetNetworks: [TARGET_NETWORK] } },
      [ROUTES_API]: () => ({ body: { routes } }),
      [`POST ${ROUTES_API}`]: { status: 204 },
      [`DELETE ${removal}`]: () => {
        routes = [automatic];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(`${DETAILS_PATH}?tab=route-table`);

    // Assert: the automatic route
    await user.click(
      await screen.findByRole('radio', { name: `Select 10.0.0.0/16 to ${SUBNET_ID}` }),
    );
    await user.click(screen.getByRole('button', { name: 'Actions for routes' }));
    expect(await screen.findByRole('menuitem', { name: /^Delete route/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.keyboard('{Escape}');

    // Act: create
    await user.click(screen.getByRole('button', { name: 'Create route' }));
    const dialog = within(await screen.findByRole('dialog'));
    const confirm = dialog.getByRole('button', { name: 'Create route' });
    await user.click(confirm);
    expect(await screen.findByText('Select a target network.')).toBeInTheDocument();
    enter(/^Route destination/, '10.100.0.0/22');
    await choose(user, /^Subnet ID for target network association/, /local/);
    await user.click(confirm);

    // Assert
    expect(
      await screen.findByText('The route 10.100.0.0/22 to local was created.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROUTES_API)).toEqual([
      { destinationCidrBlock: '10.100.0.0/22', targetSubnetId: 'local', description: '' },
    ]);

    // Act: delete the route that was added by hand
    await chooseRowAction(user, `0.0.0.0/0 to ${SUBNET_ID}`, 'Actions for routes', 'Delete route');
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete route' }),
    );

    // Assert
    expect(
      await screen.findByText(`The route 0.0.0.0/0 to ${SUBNET_ID} was deleted.`),
    ).toBeInTheDocument();
  });
});
