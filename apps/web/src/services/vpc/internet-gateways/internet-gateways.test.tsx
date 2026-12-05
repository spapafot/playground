import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { VpcSummary } from '../../ec2/shared/ec2-shared-types';
import { vpcPaths } from '../vpc-paths';
import type { InternetGatewaySummary } from './internet-gateways-api';

const GATEWAYS_API = '/api/vpc/internet-gateways';
const ATTACHED_ID = 'igw-0attached';
const DETACHED_ID = 'igw-0detached';

function gateway(overrides: Partial<InternetGatewaySummary> = {}): InternetGatewaySummary {
  return {
    internetGatewayId: ATTACHED_ID,
    name: 'web-igw',
    state: 'attached',
    vpcId: 'vpc-0a',
    ownerId: '000000000000',
    tags: [{ key: 'Name', value: 'web-igw' }],
    ...overrides,
  };
}

const DETACHED = gateway({
  internetGatewayId: DETACHED_ID,
  name: null,
  state: 'detached',
  vpcId: null,
  tags: [],
});

function vpc(vpcId: string, overrides: Partial<VpcSummary> = {}): VpcSummary {
  return {
    vpcId,
    name: null,
    cidrBlock: '10.0.0.0/16',
    isDefault: false,
    state: 'available',
    ...overrides,
  };
}

async function openActions(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Actions' }));
}

describe('InternetGatewayListPage', () => {
  it('should list the gateways with their state and VPC link', async () => {
    // Arrange
    mockApi({ [GATEWAYS_API]: { body: { internetGateways: [gateway(), DETACHED] } } });

    // Act
    renderApp(vpcPaths.internetGateways);

    // Assert
    const attachedRow = (await screen.findByRole('link', { name: ATTACHED_ID })).closest('tr');
    expect(attachedRow).not.toBeNull();
    const row = within(attachedRow as HTMLElement);
    expect(row.getByText('web-igw')).toBeInTheDocument();
    expect(row.getByText('Attached')).toBeInTheDocument();
    expect(row.getByRole('link', { name: 'vpc-0a' })).toHaveAttribute('href', '/vpc/vpcs/vpc-0a');
    expect(screen.getByText('Detached')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Internet gateways/ })).toHaveTextContent(
      '(2)',
    );
    expect(screen.getByPlaceholderText('Find internet gateways by attribute or tag')).toBeVisible();
  });

  it('should keep the gateway actions disabled until a gateway is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [GATEWAYS_API]: { body: { internetGateways: [gateway()] } } });
    renderApp(vpcPaths.internetGateways);
    await screen.findByRole('link', { name: ATTACHED_ID });

    // Act
    await openActions(user);

    // Assert
    for (const item of ['View details', 'Attach to VPC', 'Detach from VPC', 'Manage tags']) {
      expect(screen.getByRole('menuitem', { name: item })).toHaveAttribute('aria-disabled', 'true');
    }
    expect(screen.getByRole('menuitem', { name: 'Create internet gateway' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should disable Delete for an attached gateway with the reason', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [GATEWAYS_API]: { body: { internetGateways: [gateway()] } } });
    renderApp(vpcPaths.internetGateways);
    await user.click(await screen.findByRole('radio', { name: `Select ${ATTACHED_ID}` }));

    // Act
    await openActions(user);

    // Assert
    expect(screen.getByRole('menuitem', { name: /Delete internet gateway/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByText('Detach the internet gateway from its VPC first.')).toBeInTheDocument();
  });

  it('should detach the selected gateway after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [GATEWAYS_API]: { body: { internetGateways: [gateway()] } },
      [`DELETE ${GATEWAYS_API}/${ATTACHED_ID}/attachment`]: { status: 204 },
    });
    renderApp(vpcPaths.internetGateways);
    await user.click(await screen.findByRole('radio', { name: `Select ${ATTACHED_ID}` }));
    await openActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Detach from VPC' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('detach'), 'detach');
    await user.click(within(dialog).getByRole('button', { name: 'Detach internet gateway' }));

    // Assert
    expect(
      await screen.findByText(`Internet gateway ${ATTACHED_ID} successfully detached from vpc-0a`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'DELETE', `${GATEWAYS_API}/${ATTACHED_ID}/attachment`),
    ).toHaveLength(1);
  });

  it('should offer Delete for the still selected gateway once it is detached', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDetached = false;
    mockApi({
      [GATEWAYS_API]: () => ({
        body: {
          internetGateways: [
            isDetached ? { ...DETACHED, internetGatewayId: ATTACHED_ID } : gateway(),
          ],
        },
      }),
      [`DELETE ${GATEWAYS_API}/${ATTACHED_ID}/attachment`]: () => {
        isDetached = true;
        return { status: 204 };
      },
    });
    renderApp(vpcPaths.internetGateways);
    await user.click(await screen.findByRole('radio', { name: `Select ${ATTACHED_ID}` }));
    await openActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Detach from VPC' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByPlaceholderText('detach'), 'detach');
    await user.click(within(dialog).getByRole('button', { name: 'Detach internet gateway' }));
    // The row and the split panel both show the refetched state
    expect(await screen.findAllByText('Detached')).toHaveLength(2);

    // Act
    await openActions(user);

    // Assert
    expect(screen.getByRole('menuitem', { name: 'Delete internet gateway' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Detach from VPC' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should delete a detached gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [GATEWAYS_API]: { body: { internetGateways: [DETACHED] } },
      [`DELETE ${GATEWAYS_API}/${DETACHED_ID}`]: { status: 204 },
    });
    renderApp(vpcPaths.internetGateways);
    await user.click(await screen.findByRole('radio', { name: `Select ${DETACHED_ID}` }));
    await openActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Delete internet gateway' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete internet gateway' }));

    // Assert
    expect(
      await screen.findByText(`Successfully deleted internet gateway ${DETACHED_ID}`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${GATEWAYS_API}/${DETACHED_ID}`)).toHaveLength(1);
  });

  it('should show the empty state with Create internet gateway', async () => {
    // Arrange
    mockApi({ [GATEWAYS_API]: { body: { internetGateways: [] } } });

    // Act
    renderApp(vpcPaths.internetGateways);

    // Assert
    expect(await screen.findByText('No internet gateways')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create internet gateway' })).toHaveLength(2);
  });
});

describe('CreateInternetGatewayPage', () => {
  it('should create the gateway and offer Attach to a VPC in the flash', async () => {
    // Arrange
    const user = userEvent.setup();
    const created = gateway({ internetGatewayId: DETACHED_ID, state: 'detached', vpcId: null });
    const fetchMock = mockApi({
      [`POST ${GATEWAYS_API}`]: { status: 201, body: { internetGateway: created } },
      [`${GATEWAYS_API}/${DETACHED_ID}`]: { body: { internetGateway: created } },
    });
    renderApp(vpcPaths.createInternetGateway);
    await user.type(await screen.findByPlaceholderText('my-internet-gateway-01'), 'web-igw');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create internet gateway' }));

    // Assert
    expect(
      await screen.findByText(
        `The following internet gateway was created: ${DETACHED_ID} - web-igw. You can now attach to a VPC to enable the VPC to communicate with the internet.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attach to a VPC' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: DETACHED_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GATEWAYS_API)).toEqual([
      { name: 'web-igw', tags: [] },
    ]);
  });
});

describe('AttachInternetGatewayPage', () => {
  it('should list only VPCs without an internet gateway and attach to the chosen one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`${GATEWAYS_API}/${DETACHED_ID}`]: { body: { internetGateway: DETACHED } },
      [GATEWAYS_API]: { body: { internetGateways: [gateway(), DETACHED] } },
      '/api/ec2/network/vpcs': {
        body: { vpcs: [vpc('vpc-0a', { isDefault: true }), vpc('vpc-0b', { name: 'app' })] },
      },
      [`POST ${GATEWAYS_API}/${DETACHED_ID}/attachment`]: { status: 204 },
    });
    renderApp(vpcPaths.attachInternetGateway(DETACHED_ID));
    expect(
      await screen.findByRole('heading', { level: 1, name: `Attach to VPC (${DETACHED_ID})` }),
    ).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /Available VPCs/ }));
    const options = await screen.findAllByRole('option');
    await user.click(screen.getByRole('option', { name: /vpc-0b/ }));
    await user.click(screen.getByRole('button', { name: 'Attach internet gateway' }));

    // Assert
    expect(options).toHaveLength(1);
    expect(
      await screen.findByText(`Internet gateway ${DETACHED_ID} successfully attached to vpc-0b`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', `${GATEWAYS_API}/${DETACHED_ID}/attachment`),
    ).toEqual([{ vpcId: 'vpc-0b' }]);
  });

  it('should ask for a VPC before attaching', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`${GATEWAYS_API}/${DETACHED_ID}`]: { body: { internetGateway: DETACHED } },
      [GATEWAYS_API]: { body: { internetGateways: [DETACHED] } },
      '/api/ec2/network/vpcs': { body: { vpcs: [vpc('vpc-0b')] } },
    });
    renderApp(vpcPaths.attachInternetGateway(DETACHED_ID));
    await screen.findByRole('heading', { level: 1, name: `Attach to VPC (${DETACHED_ID})` });

    // Act
    await user.click(screen.getByRole('button', { name: 'Attach internet gateway' }));

    // Assert
    expect(await screen.findByText('Select a VPC.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', `${GATEWAYS_API}/${DETACHED_ID}/attachment`),
    ).toHaveLength(0);
  });
});

describe('InternetGatewayDetailPage', () => {
  it('should show the details and the Tags tab', async () => {
    // Arrange
    mockApi({ [`${GATEWAYS_API}/${ATTACHED_ID}`]: { body: { internetGateway: gateway() } } });

    // Act
    renderApp(vpcPaths.internetGateway(ATTACHED_ID));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: ATTACHED_ID })).toBeInTheDocument();
    expect(await screen.findByText('Attached')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tags' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage tags' })).toBeInTheDocument();
  });

  it('should show the not found state for a missing gateway', async () => {
    // Arrange
    mockApi({
      [`${GATEWAYS_API}/${ATTACHED_ID}`]: {
        status: 404,
        body: errorBody('InvalidInternetGatewayID.NotFound', 'does not exist'),
      },
    });

    // Act
    renderApp(vpcPaths.internetGateway(ATTACHED_ID));

    // Assert
    await waitFor(() => expect(screen.getByText('Internet gateway not found')).toBeInTheDocument());
  });
});
