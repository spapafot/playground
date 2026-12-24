import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  connection,
  ENDPOINT_ID,
  endpointService,
  FREE_NLB_ARN,
  GWLB_ARN,
  LOAD_BALANCERS,
  NLB_ARN,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICES_API,
} from './endpoint-service-test-data';

const LIST_PATH = '/vpc/endpoint-services';
const DETAILS_PATH = `${LIST_PATH}/${SERVICE_ID}`;
const SERVICE_API = `${SERVICES_API}/${SERVICE_ID}`;
const LOAD_BALANCERS_API = `${SERVICES_API}/load-balancers`;
const CONNECTIONS_API = `${SERVICE_API}/connections`;
const LOAD_BALANCERS_MOCK = { [LOAD_BALANCERS_API]: { body: { loadBalancers: LOAD_BALANCERS } } };

const VERIFIABLE = endpointService({
  privateDnsName: 'orders.example.com',
  privateDnsVerification: {
    state: 'pendingVerification',
    type: 'TXT',
    name: '_abc',
    value: 'vpce:123',
  },
});

type User = ReturnType<typeof userEvent.setup>;

async function openDetailActions(user: User) {
  await screen.findByRole('heading', { level: 1, name: SERVICE_ID });
  await user.click(screen.getByRole('button', { name: 'Actions' }));
}

async function openDialog(user: User, action: string) {
  await openDetailActions(user);
  await user.click(screen.getByRole('menuitem', { name: action }));
  return within(await screen.findByRole('dialog'));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Endpoint services list', () => {
  it('should keep the success message when the list drops the deleted service', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [SERVICES_API]: () => ({ body: { endpointServices: isDeleted ? [] : [endpointService()] } }),
      [`DELETE ${SERVICE_API}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: `Select ${SERVICE_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete endpoint service' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.type(dialog.getByPlaceholderText('delete'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Endpoint service ${SERVICE_ID} was deleted.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No endpoint services')).toBeInTheDocument();
  });

  it('should not offer a private DNS name for a service on Gateway Load Balancers', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [SERVICES_API]: {
        body: { endpointServices: [endpointService({ serviceType: 'GatewayLoadBalancer' })] },
      },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${SERVICE_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(
      screen.getByRole('menuitem', { name: /^Modify private DNS name/ }),
    ).toHaveAccessibleDescription(
      'Only a service on Network Load Balancers has a private DNS name.',
    );
    expect(screen.getByText('Gateway Load Balancer')).toBeInTheDocument();
  });
});

describe('Create endpoint service', () => {
  it('should create a service on the selected load balancer', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOAD_BALANCERS_MOCK,
      [`POST ${SERVICES_API}`]: { status: 201, body: { endpointService: endpointService() } },
      [SERVICE_API]: { body: { endpointService: endpointService() } },
    });
    renderApp(`${LIST_PATH}/create`);
    const createButton = await screen.findByRole('button', { name: 'Create endpoint service' });
    expect(await screen.findByRole('checkbox', { name: 'Select orders' })).toBeDisabled();
    expect(screen.queryByRole('checkbox', { name: 'Select firewall' })).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('checkbox', { name: /^Associate a private DNS name/ }));
    await user.click(createButton);
    expect(await screen.findByText('Select at least one load balancer.')).toBeInTheDocument();
    expect(screen.getByText(/^Enter a domain name such as/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Select spare' }));
    expect(
      screen.getByText('Included Availability Zones: us-east-1a, us-east-1b'),
    ).toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: 'Private DNS name' }),
      'orders.example.com',
    );
    await user.click(screen.getByRole('checkbox', { name: /^Acceptance required/ }));
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: SERVICE_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SERVICES_API)).toEqual([
      {
        tags: [],
        loadBalancerArns: [FREE_NLB_ARN],
        acceptanceRequired: false,
        supportedIpAddressTypes: ['ipv4'],
        privateDnsName: 'orders.example.com',
      },
    ]);
  });

  it('should offer Gateway Load Balancers and no private DNS name for the type Gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOAD_BALANCERS_MOCK,
      [`POST ${SERVICES_API}`]: { status: 400, body: errorBody('InvalidParameter', 'refused') },
    });
    renderApp(`${LIST_PATH}/create`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /^Gateway/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select firewall' }));
    await user.click(screen.getByRole('button', { name: 'Create endpoint service' }));

    // Assert
    expect(await screen.findByText(/refused/)).toBeInTheDocument();
    expect(screen.queryByText('Enable private DNS name')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SERVICES_API)).toEqual([
      expect.objectContaining({ loadBalancerArns: [GWLB_ARN] }),
    ]);
  });

  it('should show an error instead of an empty table when the load balancers fail', async () => {
    // Arrange
    mockApi({ [LOAD_BALANCERS_API]: { status: 500, body: errorBody('InternalError', 'boom') } });

    // Act
    renderApp(`${LIST_PATH}/create`);

    // Assert
    expect(await screen.findByText(/boom/)).toBeInTheDocument();
    expect(screen.queryByText('No Network Load Balancers')).not.toBeInTheDocument();
  });
});

describe('Endpoint service details', () => {
  it('should show a deleted load balancer of the service', async () => {
    // Arrange
    mockApi({
      [SERVICE_API]: { body: { endpointService: endpointService() } },
      [LOAD_BALANCERS_API]: { body: { loadBalancers: [] } },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    const row = (await screen.findByRole('rowheader', { name: 'orders' })).closest('tr');
    expect(within(row as HTMLElement).getByText('Deleted')).toBeInTheDocument();
    expect(within(row as HTMLElement).queryByRole('link')).not.toBeInTheDocument();
  });

  it('should show the DNS record in the dialog that verifies the domain', async () => {
    // Arrange
    const user = userEvent.setup();
    let isVerified = false;
    const verified = {
      ...VERIFIABLE,
      privateDnsVerification: { ...VERIFIABLE.privateDnsVerification, state: 'verified' },
    };
    const fetchMock = mockApi({
      ...LOAD_BALANCERS_MOCK,
      [SERVICE_API]: () => ({ body: { endpointService: isVerified ? verified : VERIFIABLE } }),
      [`POST ${SERVICE_API}/private-dns-verification`]: () => {
        isVerified = true;
        return { status: 204 };
      },
    });
    renderApp(DETAILS_PATH);

    // Act
    const dialog = await openDialog(user, 'Verify domain ownership for private DNS name');
    expect(dialog.getByText('vpce:123')).toBeInTheDocument();
    expect(screen.getByText(/The emulator looks up no DNS record/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Verify' }));

    // Assert
    expect(await screen.findByText('Verified')).toBeInTheDocument();
    expect(
      screen.getByText('The verification of orders.example.com was started.'),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith('/private-dns-verification')),
    ).toBe(true);
  });

  it('should ask again for the state of a domain only for a while after a check', async () => {
    // Arrange: an hour later, so that no check of another test is still waited for
    vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.now() + 3_600_000 });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const fetchMock = mockApi({
      ...LOAD_BALANCERS_MOCK,
      [SERVICE_API]: { body: { endpointService: VERIFIABLE } },
      [`POST ${SERVICE_API}/private-dns-verification`]: { status: 204 },
    });
    const loads = () => getRequestBodies(fetchMock, 'GET', SERVICE_API).length;
    const loadsWithin = async (milliseconds: number) => {
      const before = loads();
      await act(() => vi.advanceTimersByTimeAsync(milliseconds));
      return loads() - before;
    };
    renderApp(DETAILS_PATH);
    await screen.findByRole('heading', { level: 1, name: SERVICE_ID });

    // Act and assert: no check was started
    expect(await loadsWithin(10_000)).toBe(0);

    const dialog = await openDialog(user, 'Verify domain ownership for private DNS name');
    await user.click(dialog.getByRole('button', { name: 'Verify' }));
    await screen.findByText('The verification of orders.example.com was started.');
    expect(await loadsWithin(5000)).toBeGreaterThan(0);

    await loadsWithin(15_000);
    expect(await loadsWithin(10_000)).toBe(0);
  });

  it('should remove the private DNS name when its option is turned off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOAD_BALANCERS_MOCK,
      [SERVICE_API]: { body: { endpointService: VERIFIABLE } },
      [`PATCH ${SERVICE_API}`]: { status: 204 },
    });
    renderApp(DETAILS_PATH);

    // Act
    const dialog = await openDialog(user, 'Modify private DNS name');
    await user.click(dialog.getByRole('checkbox', { name: /^Associate a private DNS name/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Endpoint service ${SERVICE_ID} was modified.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API)).toEqual([{ privateDnsName: null }]);
  });

  it('should explain why the service cannot accept IPv6', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOAD_BALANCERS_MOCK,
      [SERVICE_API]: { body: { endpointService: endpointService() } },
    });
    renderApp(DETAILS_PATH);
    // The rows of the tab show that the load balancers are loaded
    await screen.findByRole('rowheader', { name: 'orders' });

    // Act
    const dialog = await openDialog(user, 'Modify supported IP address types');
    await user.click(dialog.getByRole('checkbox', { name: /^IPv6/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await dialog.findByText(/^IPv6 needs load balancers/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API)).toEqual([]);
  });

  it('should accept a pending endpoint connection', async () => {
    // Arrange
    const user = userEvent.setup();
    let state = 'pendingAcceptance';
    const fetchMock = mockApi({
      ...LOAD_BALANCERS_MOCK,
      [SERVICE_API]: { body: { endpointService: endpointService() } },
      [CONNECTIONS_API]: () => ({ body: { endpointConnections: [connection({ state })] } }),
      [`PUT ${CONNECTIONS_API}/${ENDPOINT_ID}`]: () => {
        state = 'available';
        return { status: 204 };
      },
    });
    renderApp(`${DETAILS_PATH}?tab=endpoint-connections`);
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_ID}` }));
    const actions = screen.getByRole('button', { name: 'Actions for endpoint connections' });

    // Act
    await user.click(actions);
    await user.click(screen.getByRole('menuitem', { name: 'Accept endpoint connection request' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Accept' }));

    // Assert
    expect(
      await screen.findByText(`The connection request of ${ENDPOINT_ID} was accepted.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${CONNECTIONS_API}/${ENDPOINT_ID}`)).toEqual([
      { answer: 'accept' },
    ]);
    await waitFor(() => expect(screen.queryByText('Pending acceptance')).not.toBeInTheDocument());
    await user.click(actions);
    expect(
      screen.getByRole('menuitem', { name: /^Reject endpoint connection request/ }),
    ).toHaveAccessibleDescription('The connection does not wait for an answer.');
  });

  it('should hand the service name over to Create endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...LOAD_BALANCERS_MOCK,
      [SERVICE_API]: { body: { endpointService: endpointService() } },
      [CONNECTIONS_API]: { body: { endpointConnections: [] } },
    });
    renderApp(`${DETAILS_PATH}?tab=endpoint-connections`);
    await screen.findByText('No endpoint connections');

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Create endpoint' })[0] as HTMLElement);

    // Assert
    expect(await screen.findByRole('textbox', { name: 'Service name' })).toHaveValue(SERVICE_NAME);
    expect(
      screen.getByRole('radio', { name: /^Endpoint services that use NLBs and GWLBs/ }),
    ).toBeChecked();
  });

  it('should say when the service does not exist', async () => {
    // Arrange
    mockApi({
      [SERVICE_API]: { status: 404, body: errorBody('InvalidVpcEndpointServiceId.NotFound', 'no') },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByText(/not found/i)).toBeInTheDocument();
  });
});

describe('Associate or disassociate load balancers', () => {
  it('should exchange the load balancer of the service', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOAD_BALANCERS_MOCK,
      [SERVICE_API]: { body: { endpointService: endpointService() } },
      [`PATCH ${SERVICE_API}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/load-balancers`);
    const current = await screen.findByRole('checkbox', { name: 'Select orders' });
    expect(current).toBeChecked();

    // Act
    await user.click(current);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Select at least one load balancer.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Select spare' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`The load balancers of ${SERVICE_ID} were saved.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API)).toEqual([
      { loadBalancerArns: { add: [FREE_NLB_ARN], remove: [NLB_ARN] } },
    ]);
  });

  it('should drop a deleted load balancer when another one is saved', async () => {
    // Arrange
    const user = userEvent.setup();
    const deletedArn = `${NLB_ARN}9`;
    const fetchMock = mockApi({
      ...LOAD_BALANCERS_MOCK,
      [SERVICE_API]: {
        body: { endpointService: endpointService({ loadBalancerArns: [deletedArn] }) },
      },
      [`PATCH ${SERVICE_API}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/load-balancers`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Select spare' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`The load balancers of ${SERVICE_ID} were saved.`);
    expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API)).toEqual([
      { loadBalancerArns: { add: [FREE_NLB_ARN], remove: [deletedArn] } },
    ]);
  });
});
