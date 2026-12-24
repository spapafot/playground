import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { reservedInstancesPaths } from './reserved-instances-paths';
import {
  createListing,
  createOffering,
  createReservedInstances,
  LISTING_ID,
  RESERVED_ID,
} from './reserved-instances-test-data';
import type { ReservedInstances } from './reserved-instances-types';

const API = '/api/ec2/reserved-instances';
const OTHER_ID = 'ec200000-0000-8000-8000-0000000000a2';
const OFFERINGS_API = `${API}/offerings?instanceType=m3.medium&platform=Linux%2FUNIX&scope=Region`;

function mockReservedInstances(
  items: ReservedInstances[],
  overrides: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [API]: { body: { reservedInstances: items } },
    [`${API}/listings`]: { body: { listings: [] } },
    [`${API}/offered-instance-types`]: { body: { instanceTypes: ['m3.large', 'm3.medium'] } },
    '/api/ec2/network/availability-zones': {
      body: {
        availabilityZones: [
          { zoneName: 'us-east-1a', zoneId: 'use1-az1', state: 'available' },
          { zoneName: 'us-east-1b', zoneId: 'use1-az2', state: 'available' },
        ],
      },
    },
    ...overrides,
  });
}

async function selectRow(user: UserEvent, id: string = RESERVED_ID): Promise<void> {
  await user.click(await screen.findByRole('checkbox', { name: `Select ${id}` }));
}

async function openAction(user: UserEvent, name: string): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(await screen.findByRole('menuitem', { name }));
  return screen.findByRole('dialog', { name });
}

async function choose(user: UserEvent, scope: HTMLElement, label: string, option: string) {
  await user.click(within(scope).getByRole('button', { name: new RegExp(`^${label}`) }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${option}`) }));
}

describe('Reserved Instances list', () => {
  it('should show the terms of a purchase and its details in the split panel', async () => {
    // Arrange
    mockReservedInstances([
      createReservedInstances({ tags: [{ key: 'team', value: 'payments' }] }),
    ]);
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);

    // Act
    const row = await screen.findByRole('row', { name: new RegExp(RESERVED_ID) });
    await selectRow(user);

    // Assert
    expect(screen.getByText('The emulator bills nothing.')).toBeInTheDocument();
    for (const text of ['m3.medium', '1 year', 'No Upfront', 'Standard', '$0.042', 'Active']) {
      expect(within(row).getByText(text)).toBeInTheDocument();
    }
    expect(
      await screen.findByRole('heading', { name: `Reserved Instances: ${RESERVED_ID}` }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Tags' }));
    expect(await screen.findByText('payments')).toBeInTheDocument();
  });

  it('should invite to a purchase when there are none', async () => {
    // Arrange
    mockReservedInstances([]);

    // Act
    renderApp(reservedInstancesPaths.list);

    // Assert
    expect(
      await screen.findByText('You currently have no Reserved Instances in this region.'),
    ).toBeInTheDocument();
  });

  it('should show why the list failed to load', async () => {
    // Arrange
    mockReservedInstances([], {
      [API]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'No emulator') },
    });

    // Act
    renderApp(reservedInstancesPaths.list);

    // Assert
    expect(await screen.findByText('No emulator')).toBeInTheDocument();
  });

  it('should delete the selected queued purchases', async () => {
    // Arrange
    const fetchMock = mockReservedInstances(
      [
        createReservedInstances({ state: 'queued' }),
        createReservedInstances({ reservedInstancesId: OTHER_ID, state: 'queued' }),
      ],
      {
        [`DELETE ${API}/${RESERVED_ID}`]: { status: 204 },
        [`DELETE ${API}/${OTHER_ID}`]: { status: 204 },
      },
    );
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);
    await selectRow(user);
    await selectRow(user, OTHER_ID);

    // Act
    const dialog = await openAction(user, 'Delete queued Reserved Instances');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted 2 queued purchases')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${API}/${OTHER_ID}`)).toHaveLength(1);
  });

  it('should say which queued purchases were deleted and try only the others again', async () => {
    // Arrange
    const refusal = 'Reserved instances not in queued state.';
    const fetchMock = mockReservedInstances(
      [
        createReservedInstances({ state: 'queued' }),
        createReservedInstances({ reservedInstancesId: OTHER_ID, state: 'queued' }),
      ],
      {
        [`DELETE ${API}/${RESERVED_ID}`]: { status: 204 },
        [`DELETE ${API}/${OTHER_ID}`]: {
          status: 400,
          body: errorBody('InvalidReservedInstancesID', refusal),
        },
      },
    );
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);
    await selectRow(user);
    await selectRow(user, OTHER_ID);
    const dialog = await openAction(user, 'Delete queued Reserved Instances');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await within(dialog).findByText(`${OTHER_ID} was not deleted: ${refusal}`),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(`Deleted: ${RESERVED_ID}`)).toBeInTheDocument();
    expect(dialog).toHaveTextContent(`Delete the queued purchase ${OTHER_ID}?`);
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'DELETE', `${API}/${OTHER_ID}`)).toHaveLength(2),
    );
    expect(getRequestBodies(fetchMock, 'DELETE', `${API}/${RESERVED_ID}`)).toHaveLength(1);
  });

  it('should queue the renewal of a purchase', async () => {
    // Arrange
    const fetchMock = mockReservedInstances([createReservedInstances()], {
      [`POST ${API}/${RESERVED_ID}/renew`]: {
        status: 201,
        body: { purchase: { reservedInstancesId: OTHER_ID } },
      },
    });
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);
    await selectRow(user);

    // Act
    const dialog = await openAction(user, 'Renew Reserved Instances');
    await user.click(within(dialog).getByRole('button', { name: 'Order all' }));

    // Assert
    expect(
      await screen.findByText('Successfully queued the renewal of your Reserved Instances'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API}/${RESERVED_ID}/renew`)).toHaveLength(1);
  });
});

describe('Purchase Reserved Instances', () => {
  async function searchOfferings(user: UserEvent): Promise<HTMLElement> {
    await user.click(await screen.findByRole('button', { name: 'Purchase Reserved Instances' }));
    const dialog = await screen.findByRole('dialog', { name: 'Purchase Reserved Instances' });
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /^Instance type/ })).toBeEnabled(),
    );
    await choose(user, dialog, 'Instance type', 'm3.medium');
    await user.click(within(dialog).getByRole('button', { name: 'Search' }));
    return dialog;
  }

  it('should ask for an instance type before it searches', async () => {
    // Arrange
    mockReservedInstances([createReservedInstances()]);
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);
    await user.click(await screen.findByRole('button', { name: 'Purchase Reserved Instances' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Search' }));

    // Assert
    expect(screen.getByText('Select an instance type.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View cart' })).toBeDisabled();
  });

  it('should order the cart now and keep what failed', async () => {
    // Arrange
    let orders = 0;
    const fetchMock = mockReservedInstances([createReservedInstances()], {
      [OFFERINGS_API]: {
        body: {
          offerings: [
            createOffering(),
            createOffering({ offeringId: 'rio-02', offeringType: 'No Upfront', fixedPrice: 0 }),
          ],
        },
      },
      [`POST ${API}`]: () => {
        orders += 1;
        return orders === 1
          ? { status: 201, body: { purchase: { reservedInstancesId: OTHER_ID } } }
          : { status: 400, body: errorBody('LimitExceeded', 'Too many Reserved Instances') };
      },
    });
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);
    const dialog = await searchOfferings(user);

    // Act
    const quantity = await within(dialog).findByRole('spinbutton', {
      name: 'Desired quantity, m3.medium, 1 year, All Upfront, standard',
    });
    await user.clear(quantity);
    await user.type(quantity, '2');
    await user.click(
      within(dialog).getByRole('button', { name: 'Add m3.medium, 1 year, All Upfront, standard' }),
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Add m3.medium, 1 year, No Upfront, standard' }),
    );
    expect(
      within(dialog).getByText('You currently have 2 items in your cart.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'View cart' }));
    expect(within(dialog).getAllByText('$200.00')).toHaveLength(2);
    expect(
      within(dialog).getByText(
        /^The emulator bills nothing\. A purchase cannot be removed until the emulator is reset\./,
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Order all' }));

    // Assert
    expect(
      await screen.findByText('Successfully ordered 2 Reserved Instances'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Too many Reserved Instances/)).toBeInTheDocument();
    expect(within(dialog).getByText('You currently have 1 item in your cart.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
      { offeringId: 'rio-01', instanceCount: 2 },
      { offeringId: 'rio-02', instanceCount: 1 },
    ]);
  });

  it('should queue a purchase for the chosen day', async () => {
    // Arrange
    const orderYear = new Date().getUTCFullYear() + 1;
    const fetchMock = mockReservedInstances([createReservedInstances()], {
      [OFFERINGS_API]: { body: { offerings: [createOffering()] } },
      [`POST ${API}`]: { status: 201, body: { purchase: { reservedInstancesId: OTHER_ID } } },
    });
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);
    const dialog = await searchOfferings(user);
    await user.click(await within(dialog).findByRole('button', { name: /^Add m3.medium/ }));
    await user.click(within(dialog).getByRole('button', { name: 'View cart' }));
    const orderOn = within(dialog).getByLabelText(/^Order on, /, { selector: 'input' });

    // Act
    fireEvent.change(orderOn, { target: { value: '2020/01/01' } });
    await user.click(within(dialog).getByRole('button', { name: 'Order all' }));
    expect(within(dialog).getByText('Choose a date after today.')).toBeInTheDocument();
    fireEvent.change(orderOn, { target: { value: `${orderYear}/03/01` } });
    await user.click(within(dialog).getByRole('button', { name: 'Order all' }));

    // Assert
    expect(await screen.findByText('Successfully ordered 1 Reserved Instance')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
      { offeringId: 'rio-01', instanceCount: 1, purchaseTime: `${orderYear}-03-01T00:00:00Z` },
    ]);
  });
});

describe('Modify Reserved Instances', () => {
  it('should split a purchase over a zone and the Region', async () => {
    // Arrange
    const fetchMock = mockReservedInstances([createReservedInstances()], {
      [`POST ${API}/modifications`]: {
        status: 201,
        body: { modification: { modificationId: 'rimod-1' } },
      },
    });
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);
    await selectRow(user);
    const dialog = await openAction(user, 'Modify Reserved Instances');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Submit modifications' }));
    expect(
      within(dialog).getByText('Change a scope, an Availability Zone or a count.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(within(dialog).getByText('The counts must add up to 3.')).toBeInTheDocument();
    const firstCount = within(dialog).getByRole('spinbutton', { name: 'Count of row 1' });
    await user.clear(firstCount);
    await user.type(firstCount, '2');
    await choose(user, dialog, 'Scope of row 2', 'Availability Zone');
    await choose(user, dialog, 'Availability Zone of row 2', 'us-east-1b');
    await user.click(within(dialog).getByRole('button', { name: 'Submit modifications' }));

    // Assert
    expect(
      await screen.findByText('Successfully submitted the modification of your Reserved Instances'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API}/modifications`)).toEqual([
      {
        reservedInstancesIds: [RESERVED_ID],
        targetConfigurations: [
          { scope: 'Region', instanceCount: 2 },
          { scope: 'Availability Zone', availabilityZone: 'us-east-1b', instanceCount: 1 },
        ],
      },
    ]);
  });
});

describe('Sell Reserved Instances', () => {
  const THREE_MONTHS_MS = 80 * 86_400_000;
  const almostOver = () =>
    createReservedInstances({ end: new Date(Date.now() + THREE_MONTHS_MS).toISOString() });

  it('should list with a price that falls every month, or a typed one', async () => {
    // Arrange
    const fetchMock = mockReservedInstances([almostOver()], {
      [`POST ${API}/listings`]: { status: 201, body: { listing: { listingId: LISTING_ID } } },
    });
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);
    await selectRow(user);
    const dialog = await openAction(user, 'Sell Reserved Instances');

    // Act
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Upfront price per instance (USD)' }),
      '30',
    );
    await user.click(
      within(dialog).getByRole('button', { name: /^Prices of the following months/ }),
    );
    const lastMonth = within(dialog).getByRole('textbox', {
      name: 'Upfront price with 1 months remaining',
    });
    expect(lastMonth).toHaveValue('10.00');
    await user.clear(lastMonth);
    await user.type(lastMonth, '5');
    await user.click(within(dialog).getByRole('button', { name: 'List Reserved Instances' }));

    // Assert
    expect(
      await screen.findByText('Successfully listed your Reserved Instances'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API}/listings`)).toEqual([
      {
        reservedInstancesId: RESERVED_ID,
        instanceCount: 3,
        priceSchedules: [
          { term: 3, price: 30 },
          { term: 2, price: 20 },
          { term: 1, price: 5 },
        ],
      },
    ]);
  });

  it('should cancel a listing from My Listings', async () => {
    // Arrange
    const fetchMock = mockReservedInstances([createReservedInstances()], {
      [`${API}/listings`]: { body: { listings: [createListing()] } },
      [`DELETE ${API}/listings/${LISTING_ID}`]: { status: 204 },
    });
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);
    await selectRow(user);
    await user.click(await screen.findByRole('tab', { name: 'My Listings' }));

    // Act
    const row = await screen.findByRole('row', { name: new RegExp(LISTING_ID) });
    expect(within(row).getByText('$80.00')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: `Cancel listing ${LISTING_ID}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Cancel listing' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel listing' }));

    // Assert
    expect(await screen.findByText('Successfully cancelled the listing')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${API}/listings/${LISTING_ID}`)).toHaveLength(1);
  });
});

describe('Exchange Reserved Instances', () => {
  const QUOTE = {
    isValidExchange: true,
    validationFailureReason: null,
    paymentDue: '974.98',
    currencyCode: 'USD',
    instanceCount: 3,
    expiresAt: '2031-01-01T00:00:00.000Z',
    currentValue: {
      hourlyPrice: '0.06',
      remainingUpfrontValue: '0.00',
      remainingTotalValue: '487.49',
    },
    newValue: {
      hourlyPrice: '0.00',
      remainingUpfrontValue: '974.98',
      remainingTotalValue: '974.98',
    },
  };

  async function reviewOffering(user: UserEvent): Promise<HTMLElement> {
    await selectRow(user);
    const dialog = await openAction(user, 'Exchange Reserved Instances');
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /^Instance type/ })).toBeEnabled(),
    );
    await choose(user, dialog, 'Instance type', 'm3.medium');
    await user.click(within(dialog).getByRole('button', { name: 'Find offering' }));
    await user.click(await within(dialog).findByRole('radio', { name: /^Select m3.medium/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Review' }));
    await screen.findByText('Payment due');
    return screen.getByRole('dialog', { name: 'Exchange Reserved Instances' });
  }

  function mockExchange(quote: typeof QUOTE | Record<string, unknown>) {
    return mockReservedInstances([createReservedInstances({ offeringClass: 'convertible' })], {
      [`${OFFERINGS_API}&offeringClass=convertible`]: {
        body: { offerings: [createOffering({ offeringClass: 'convertible' })] },
      },
      [`POST ${API}/exchange-quotes`]: { body: { quote } },
      [`POST ${API}/exchanges`]: { status: 201, body: { exchange: { exchangeId: 'x-1' } } },
    });
  }

  it('should show what the exchange costs before it is made', async () => {
    // Arrange
    const fetchMock = mockExchange(QUOTE);
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);

    // Act
    const dialog = await reviewOffering(user);
    expect(within(dialog).getByText('$487.49')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Exchange' }));

    // Assert
    expect(
      await screen.findByText('Successfully exchanged your Reserved Instances'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API}/exchanges`)).toEqual([
      { reservedInstancesIds: [RESERVED_ID], offeringId: 'rio-01' },
    ]);
  });

  it('should not offer an exchange that EC2 refuses', async () => {
    // Arrange
    mockExchange({
      ...QUOTE,
      isValidExchange: false,
      validationFailureReason: 'The target is worth less',
    });
    const user = userEvent.setup();
    renderApp(reservedInstancesPaths.list);

    // Act
    const dialog = await reviewOffering(user);

    // Assert
    expect(within(dialog).getByText('The target is worth less')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Exchange' })).toBeDisabled();
  });
});
