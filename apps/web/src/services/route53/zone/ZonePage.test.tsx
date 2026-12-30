import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  dnsRecord,
  NS_RECORD,
  ZONE_ID,
  ZONE_PATH,
  ZONE_URL,
  zoneDetail,
  zoneRoutes,
} from '../route53-test-data';

const TAGS_URL = `/api/route53/tags/hostedzone/${ZONE_ID}`;

describe('ZonePage', () => {
  it('should show a public zone with its records, tags and name in the breadcrumbs', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail(), records: [NS_RECORD, dnsRecord()] }));

    // Act
    renderApp(ZONE_PATH);

    // Assert
    expect(await screen.findByRole('tab', { name: 'Records (4)' })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Hosted zone tags (1)' })).toBeInTheDocument();
    const breadcrumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
    expect(within(breadcrumbs).getAllByText('shop.test')[0]).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Test record' })).toBeEnabled();
    expect(screen.getByText('ns-2.example.org')).toBeInTheDocument();
  });

  it('should show the VPCs of a private zone, which cannot be tested', async () => {
    // Arrange
    const zone = zoneDetail({
      isPrivate: true,
      tier: 'ADVANCED',
      isPublicDnsFallbackEnabled: true,
      vpcs: [{ vpcId: 'vpc-1', region: 'us-east-1' }],
    });
    mockApi(zoneRoutes({ zone, records: [] }));

    // Act
    renderApp(ZONE_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'vpc-1' })).toHaveAttribute(
      'href',
      '/vpc/vpcs/vpc-1',
    );
    expect(screen.getByRole('button', { name: /^Test record/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.queryByRole('button', { name: 'Upgrade to advanced' })).not.toBeInTheDocument();
  });

  it('should go back to the list after the zone was deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      ...zoneRoutes({ zone: zoneDetail(), records: [] }),
      [ZONE_URL]: ({ method }) => {
        if (method === 'DELETE') isDeleted = true;
        if (method === 'DELETE') return { status: 204 };
        return isDeleted
          ? { status: 404, body: errorBody('NoSuchHostedZone', 'No hosted zone.') }
          : { body: { hostedZone: zoneDetail() } };
      },
      '/api/route53/hosted-zones': { body: { hostedZones: [] } },
    });
    renderApp(ZONE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete zone' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete hosted zone shop.test?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Hosted zone shop.test was deleted.')).toBeInTheDocument();
    expect(await screen.findByText('No hosted zones')).toBeInTheDocument();
  });

  it('should close the deletion when the user follows its link to the same page', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes({ zone: zoneDetail(), records: [NS_RECORD, dnsRecord()] }));
    renderApp(ZONE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Delete zone' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete hosted zone shop.test?' });

    // Act
    await user.click(within(dialog).getByRole('link', { name: 'Go to hosted zone details' }));

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /shop\.test/ })).toBeInTheDocument();
  });

  it('should send the changed tags with those that the dialog was opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...zoneRoutes({ zone: zoneDetail(), records: [] }),
      [`PUT ${TAGS_URL}`]: { status: 204 },
    });
    renderApp(`${ZONE_PATH}?tab=tags`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });
    await user.click(within(dialog).getByRole('button', { name: 'Add tag' }));
    const inputs = within(dialog).getAllByRole('textbox');
    const [key, value] = inputs.slice(-2);
    if (!key || !value) throw new Error('The new row has no inputs');
    await user.type(key, 'stage');
    await user.type(value, 'dev');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('The tags were updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_URL)).toEqual([
      { tags: { team: 'web', stage: 'dev' }, loaded: { team: 'web' } },
    ]);
  });

  it('should say when the zone does not exist', async () => {
    // Arrange
    mockApi({
      [ZONE_URL]: { status: 404, body: errorBody('NoSuchHostedZone', 'No hosted zone.') },
    });

    // Act
    renderApp(ZONE_PATH);

    // Assert
    expect(await screen.findByText(/not found/i)).toBeInTheDocument();
  });
});
