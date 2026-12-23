import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import {
  attachment,
  ATTACHMENT_ID,
  ATTACHMENTS_API,
  ROUTE_TABLE_ID,
  ROUTE_TABLES_API,
  routeTable,
} from '../transit-gateways/transit-gateway-test-data';
import type { TransitGatewayRouteTableDetail } from './route-tables-api';

const LIST_PATH = '/vpc/transit-gateway-route-tables';
const DETAILS_PATH = `${LIST_PATH}/${ROUTE_TABLE_ID}`;
const TABLE_API = `${ROUTE_TABLES_API}/${ROUTE_TABLE_ID}`;
const ATTACHED = { attachmentId: ATTACHMENT_ID, resourceType: 'vpc', resourceId: 'vpc-0app' };
const FREE_ATTACHMENT = attachment({
  attachmentId: 'tgw-attach-0bbb',
  name: null,
  resourceId: 'vpc-0bbb',
  associationRouteTableId: null,
  associationState: null,
});
const ATTACHMENTS_MOCK = {
  [ATTACHMENTS_API]: { body: { transitGatewayAttachments: [attachment(), FREE_ATTACHMENT] } },
};

function tableMock(table: TransitGatewayRouteTableDetail) {
  return { [TABLE_API]: { body: { transitGatewayRouteTable: table } } };
}

type User = ReturnType<typeof userEvent.setup>;

async function openEntryAction(user: User, entryKey: string, menu: string, action: string) {
  await user.click(await screen.findByRole('radio', { name: `Select ${entryKey}` }));
  await user.click(screen.getByRole('button', { name: menu }));
  await user.click(screen.getByRole('menuitem', { name: action }));
  return within(await screen.findByRole('dialog'));
}

describe('Transit gateway route tables list', () => {
  it('should not offer to delete a default route table', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [ROUTE_TABLES_API]: { body: { transitGatewayRouteTables: [routeTable()] } } });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${ROUTE_TABLE_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(
      screen.getByRole('menuitem', { name: /Delete transit gateway route table/ }),
    ).toHaveAccessibleDescription('It is a default route table of its transit gateway.');
  });
});

describe('Associations of a transit gateway route table', () => {
  it('should offer only attachments without an association', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...tableMock(routeTable()),
      ...ATTACHMENTS_MOCK,
      [`PUT ${TABLE_API}/associations/tgw-attach-0bbb`]: { status: 204 },
    });
    renderApp(DETAILS_PATH);
    await user.click((await screen.findAllByRole('button', { name: 'Create association' }))[0]!);
    const dialog = within(await screen.findByRole('dialog'));
    const confirmButton = dialog.getByRole('button', { name: 'Create association' });

    // Act
    await user.click(confirmButton);
    expect(await dialog.findByText('Select an attachment.')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: /^Choose attachment/ }));
    await dialog.findByRole('option', { name: /tgw-attach-0bbb/ });
    expect(dialog.queryByRole('option', { name: /tgw-attach-0aaa/ })).not.toBeInTheDocument();
    await user.click(dialog.getByRole('option', { name: /tgw-attach-0bbb/ }));
    await user.click(confirmButton);

    // Assert
    expect(
      await screen.findByText('The association of tgw-attach-0bbb was created.'),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/associations/tgw-attach-0bbb`),
    ).toHaveLength(1);
  });

  it('should keep the success message when the table drops the association', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      ...ATTACHMENTS_MOCK,
      [TABLE_API]: () => ({
        body: {
          transitGatewayRouteTable: routeTable({
            associations: isDeleted ? [] : [{ ...ATTACHED, state: 'associated' }],
          }),
        },
      }),
      [`DELETE ${TABLE_API}/associations/${ATTACHMENT_ID}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(DETAILS_PATH);
    const dialog = await openEntryAction(
      user,
      ATTACHMENT_ID,
      'Actions for associations',
      'Delete association',
    );

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete association' }));

    // Assert
    expect(
      await screen.findByText(`The association of ${ATTACHMENT_ID} was deleted.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No associations')).toBeInTheDocument();
  });

  it('should refresh an association until it is associated', async () => {
    // Arrange
    let isRead = false;
    mockApi({
      [TABLE_API]: () => {
        const state = isRead ? 'associated' : 'associating';
        isRead = true;
        const table = routeTable({ associations: [{ ...ATTACHED, state }] });
        return { body: { transitGatewayRouteTable: table } };
      },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByText('Associating')).toBeInTheDocument();
    expect(await screen.findByText('Associated', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('Routes of a transit gateway route table', () => {
  it('should create a route that drops its traffic', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...tableMock(routeTable()),
      ...ATTACHMENTS_MOCK,
      [`POST ${TABLE_API}/routes`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}?tab=routes`);
    await user.click((await screen.findAllByRole('button', { name: 'Create static route' }))[0]!);
    const dialog = within(await screen.findByRole('dialog'));
    const confirmButton = dialog.getByRole('button', { name: 'Create static route' });

    // Act
    await user.click(confirmButton);
    expect(
      await dialog.findByText('Enter a CIDR block such as 10.0.0.0/16 or 2001:db8::/32.'),
    ).toBeInTheDocument();
    expect(dialog.getByText('Select an attachment.')).toBeInTheDocument();
    await user.type(dialog.getByRole('textbox', { name: 'CIDR' }), '10.50.0.9/16');
    await user.click(dialog.getByRole('radio', { name: /^Blackhole/ }));
    await user.click(confirmButton);

    // Assert
    expect(
      await screen.findByText('The static route for 10.50.0.0/16 was created.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${TABLE_API}/routes`)).toEqual([
      { destination: '10.50.0.0/16', target: null },
    ]);
  });

  it('should replace a static route but not a propagated one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...ATTACHMENTS_MOCK,
      ...tableMock(
        routeTable({
          routes: [
            {
              destination: '10.0.0.0/16',
              prefixListId: null,
              type: 'propagated',
              state: 'active',
              attachments: [ATTACHED],
            },
            {
              destination: '10.50.0.0/16',
              prefixListId: null,
              type: 'static',
              state: 'blackhole',
              attachments: [],
            },
          ],
        }),
      ),
      [`PUT ${TABLE_API}/routes`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}?tab=routes`);
    await user.click(await screen.findByRole('radio', { name: 'Select 10.0.0.0/16' }));
    await user.click(screen.getByRole('button', { name: 'Actions for routes' }));
    expect(
      screen.getByRole('menuitem', { name: /Replace static route/ }),
    ).toHaveAccessibleDescription('It is propagated by its attachment.');
    await user.keyboard('{Escape}');
    const dialog = await openEntryAction(
      user,
      '10.50.0.0/16',
      'Actions for routes',
      'Replace static route',
    );

    // Act
    await user.click(dialog.getByRole('radio', { name: /^Active/ }));
    await user.click(dialog.getByRole('button', { name: /^Choose attachment/ }));
    await user.click(await dialog.findByRole('option', { name: /tgw-attach-0aaa/ }));
    await user.click(dialog.getByRole('button', { name: 'Replace static route' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/routes`)).toEqual([
        { destination: '10.50.0.0/16', target: ATTACHMENT_ID },
      ]),
    );
  });
});

describe('Prefix list references of a transit gateway route table', () => {
  it('should offer the prefix lists of the account without a reference', async () => {
    // Arrange
    const user = userEvent.setup();
    const prefixList = (prefixListId: string, isAwsManaged: boolean) => ({
      prefixListId,
      name: prefixListId,
      isAwsManaged,
      tags: [],
    });
    const fetchMock = mockApi({
      ...ATTACHMENTS_MOCK,
      ...tableMock(
        routeTable({
          prefixListReferences: [
            { prefixListId: 'pl-0aaa', state: 'available', attachment: ATTACHED },
          ],
        }),
      ),
      '/api/vpc/managed-prefix-lists': {
        body: {
          prefixLists: [
            prefixList('pl-0aaa', false),
            prefixList('pl-0bbb', false),
            prefixList('pl-0aws', true),
          ],
        },
      },
      [`POST ${TABLE_API}/prefix-list-references/pl-0bbb`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}?tab=prefix-list-references`);
    await user.click(await screen.findByRole('button', { name: 'Create prefix list reference' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: /^Prefix list ID/ }));
    await dialog.findByRole('option', { name: /pl-0bbb/ });
    expect(dialog.getAllByRole('option')).toHaveLength(1);
    await user.click(dialog.getByRole('option', { name: /pl-0bbb/ }));
    await user.click(dialog.getByRole('radio', { name: /^Blackhole/ }));
    await user.click(dialog.getByRole('button', { name: 'Create prefix list reference' }));

    // Assert
    expect(await screen.findByText('The reference to pl-0bbb was created.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', `${TABLE_API}/prefix-list-references/pl-0bbb`),
    ).toEqual([{ target: null }]);
  });
});
