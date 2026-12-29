import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { hostedZone, ZONE_ID, ZONE_URL, zoneDetail } from '../route53-test-data';

const LIST_URL = '/api/route53/hosted-zones';
const PAGE = '/route53/hosted-zones';
const PUBLIC_ZONE = hostedZone();
const PRIVATE_ZONE = hostedZone({
  id: 'Z00000000000000000002',
  isPrivate: true,
  tier: 'ADVANCED',
  description: null,
});

function select(zone: { name: string; id: string }) {
  return screen.findByRole('checkbox', { name: `Select ${zone.name} (${zone.id})` });
}

describe('HostedZonesPage', () => {
  it('should tell two zones with one name apart by their type and ID', async () => {
    // Arrange
    mockApi({ [LIST_URL]: { body: { hostedZones: [PUBLIC_ZONE, PRIVATE_ZONE] } } });

    // Act
    renderApp(PAGE);

    // Assert
    const publicRow = await screen.findByRole('row', { name: new RegExp(PUBLIC_ZONE.id) });
    expect(publicRow).toHaveTextContent('Standard');
    expect(publicRow).toHaveTextContent('Public');
    const privateRow = screen.getByRole('row', { name: new RegExp(PRIVATE_ZONE.id) });
    expect(privateRow).toHaveTextContent('Advanced');
    expect(privateRow).toHaveTextContent('Private');
    expect(within(privateRow).getByRole('link', { name: 'shop.test' })).toHaveAttribute(
      'href',
      `${PAGE}/${PRIVATE_ZONE.id}`,
    );
  });

  it('should offer to create the first zone', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [LIST_URL]: { body: { hostedZones: [] } } });
    renderApp(PAGE);
    const table = await screen.findByRole('table', { name: 'Hosted zones' });
    expect(await within(table).findByText('No hosted zones')).toBeInTheDocument();

    // Act
    await user.click(within(table).getByRole('button', { name: 'Create hosted zone' }));

    // Assert
    expect(await screen.findByRole('heading', { name: /^Create hosted zone/ })).toBeInTheDocument();
  });

  it('should show the name servers of the selected zone', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [LIST_URL]: { body: { hostedZones: [PUBLIC_ZONE] } },
      [ZONE_URL]: { body: { hostedZone: zoneDetail() } },
    });
    renderApp(PAGE);

    // Act
    await user.click(await select(PUBLIC_ZONE));

    // Assert
    expect(await screen.findByText('ns-1.example.com')).toBeInTheDocument();
  });

  it('should show why a zone was not deleted, and keep the dialog open', async () => {
    // Arrange
    const user = userEvent.setup();
    const reason = 'The specified hosted zone contains non-required resource record sets.';
    mockApi({
      [LIST_URL]: { body: { hostedZones: [PUBLIC_ZONE] } },
      [ZONE_URL]: ({ method }) =>
        method === 'DELETE'
          ? { status: 409, body: errorBody('HostedZoneNotEmpty', reason) }
          : { body: { hostedZone: zoneDetail() } },
    });
    renderApp(PAGE);
    await user.click(await select(PUBLIC_ZONE));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete hosted zone shop.test?' });
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await within(dialog).findByText(reason)).toBeInTheDocument();
  });

  it('should send the new tier and show why it was refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const reason = 'Disable all advanced tier features first.';
    const fetchMock = mockApi({
      [LIST_URL]: { body: { hostedZones: [PRIVATE_ZONE] } },
      [`${LIST_URL}/${PRIVATE_ZONE.id}`]: {
        body: { hostedZone: zoneDetail({ ...PRIVATE_ZONE }) },
      },
      [`PUT ${LIST_URL}/${PRIVATE_ZONE.id}/tier`]: {
        status: 400,
        body: errorBody('InvalidInput', reason),
      },
    });
    renderApp(PAGE);
    await user.click(await select(PRIVATE_ZONE));

    // Act
    await user.click(screen.getByRole('button', { name: 'Manage tier' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Change to standard tier' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change to standard tier' });
    await user.click(within(dialog).getByRole('button', { name: 'Change to standard tier' }));

    // Assert
    expect(await within(dialog).findByText(reason)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${LIST_URL}/${PRIVATE_ZONE.id}/tier`)).toEqual([
      { tier: 'STANDARD' },
    ]);
  });

  it('should offer a retry when the zones do not load', async () => {
    // Arrange
    const user = userEvent.setup();
    let isBroken = true;
    mockApi({
      [LIST_URL]: () =>
        isBroken
          ? { status: 500, body: errorBody('ServiceUnavailable', 'Try again later.') }
          : { body: { hostedZones: [PUBLIC_ZONE] } },
    });
    renderApp(PAGE);
    await screen.findByText('Failed to load hosted zones');

    // Act
    isBroken = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Assert
    expect(await select(PUBLIC_ZONE)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('Failed to load hosted zones')).not.toBeInTheDocument(),
    );
  });
});

describe('CreateHostedZonePage', () => {
  it('should create a public zone and open its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${LIST_URL}`]: { status: 201, body: { hostedZone: zoneDetail() } },
      [ZONE_URL]: { body: { hostedZone: zoneDetail() } },
      '/api/ec2/vpcs': { body: { vpcs: [] } },
    });
    renderApp(`${PAGE}/create`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: /^Domain name/ }), 'shop.test');
    await user.click(screen.getByRole('button', { name: 'Create hosted zone' }));

    // Assert
    expect(await screen.findByRole('heading', { name: /shop\.test/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([
      {
        name: 'shop.test',
        description: null,
        isPrivate: false,
        tier: 'STANDARD',
        isPublicDnsFallbackEnabled: false,
        vpcs: [],
        tags: {},
      },
    ]);
  });

  it('should ask for a VPC of a private zone before anything is sent', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ '/api/ec2/vpcs': { body: { vpcs: [] } } });
    renderApp(`${PAGE}/create`);
    await user.type(await screen.findByRole('textbox', { name: /^Domain name/ }), 'shop.test');

    // Act
    await user.click(screen.getByRole('radio', { name: /^Private hosted zone/ }));
    await user.click(screen.getByRole('button', { name: 'Create hosted zone' }));

    // Assert
    expect(await screen.findByText('Choose a VPC.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([]);
  });

  it('should show the reason of a refused zone and keep the input', async () => {
    // Arrange
    const user = userEvent.setup();
    const reason = 'A conflicting domain is already associated with the VPC.';
    mockApi({
      [`POST ${LIST_URL}`]: { status: 400, body: errorBody('ConflictingDomainExists', reason) },
    });
    renderApp(`${PAGE}/create`);
    const name = await screen.findByRole('textbox', { name: /^Domain name/ });
    await user.type(name, 'shop.test');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create hosted zone' }));

    // Assert
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(name).toHaveValue('shop.test');
  });
});

describe('EditHostedZonePage', () => {
  it('should send the settings that the user left alone as they are', async () => {
    // Arrange
    const user = userEvent.setup();
    const zone = zoneDetail({
      isPrivate: true,
      tier: 'ADVANCED',
      isPublicDnsFallbackEnabled: true,
      vpcs: [{ vpcId: 'vpc-1', region: 'us-east-1' }],
      description: 'Old',
    });
    const fetchMock = mockApi({
      [ZONE_URL]: ({ method }) =>
        method === 'GET' ? { body: { hostedZone: zone } } : { status: 204 },
      [`/api/route53/tags/hostedzone/${ZONE_ID}`]: { body: { tags: { team: 'web' } } },
      '/api/ec2/vpcs': { body: { vpcs: [] } },
    });
    renderApp(`${PAGE}/${ZONE_ID}/edit`);

    // Act
    const description = await screen.findByRole('textbox', { name: /^Description/ });
    await user.clear(description);
    await user.type(description, 'New');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    const loaded = {
      description: 'Old',
      tags: { team: 'web' },
      isPublicDnsFallbackEnabled: true,
      vpcs: [{ vpcId: 'vpc-1', region: 'us-east-1' }],
    };
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', ZONE_URL)).toEqual([
        { ...loaded, description: 'New', loaded },
      ]),
    );
  });

  it('should say when the zone does not exist', async () => {
    // Arrange
    mockApi({
      [ZONE_URL]: { status: 404, body: errorBody('NoSuchHostedZone', 'No hosted zone.') },
      [`/api/route53/tags/hostedzone/${ZONE_ID}`]: {
        status: 404,
        body: errorBody('NoSuchHostedZone', 'No hosted zone.'),
      },
    });

    // Act
    renderApp(`${PAGE}/${ZONE_ID}/edit`);

    // Assert
    expect(await screen.findByText(/not found/i)).toBeInTheDocument();
  });
});
