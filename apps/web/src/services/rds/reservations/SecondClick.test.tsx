import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { openSelect } from '../groups/groups-test-data';
import {
  CAPACITY_ID,
  createCapacityReservation,
  createOffering,
  createReservedInstance,
  OFFERING_ID,
} from './reservations-test-data';

const LIST_API = '/api/rds/reserved-instances';
const CAPACITY_API = '/api/rds/capacity-reservations';

// The next page is loaded after the answer, and the old one stays on the screen until then
const nextPage = vi.hoisted(() => {
  let load = (): void => undefined;
  const isLoaded = new Promise<void>((resolve) => {
    load = resolve;
  });
  return { isLoaded, load };
});
vi.mock('./ReservedInstancesPage', async (importOriginal) => {
  await nextPage.isLoaded;
  return importOriginal();
});
vi.mock('./CapacityReservationDetailsPage', async (importOriginal) => {
  await nextPage.isLoaded;
  return importOriginal();
});

afterAll(() => nextPage.load());

describe('a second click after the answer, while the next page loads', () => {
  it('should not create a capacity reservation again', async () => {
    // Arrange
    const user = userEvent.setup();
    const reservation = createCapacityReservation();
    const fetchMock = mockApi({
      '/api/rds/orderable-instance-classes?engine=postgres': {
        body: {
          instanceClasses: [{ instanceClass: 'db.m5.large', availabilityZones: ['us-east-1b'] }],
        },
      },
      [`${CAPACITY_API}/${CAPACITY_ID}`]: { body: { capacityReservation: reservation } },
      [`POST ${CAPACITY_API}`]: { status: 201, body: { capacityReservation: reservation } },
    });
    renderApp('/rds/capacity-reservations/create');
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'orders-capacity');
    await user.click(await (await openSelect(user, /DB instance class/)).findByText('db.m5.large'));
    await user.click(
      (await openSelect(user, /Availability Zones/)).getByRole('option', { name: 'us-east-1b' }),
    );
    await user.keyboard('{Escape}');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create capacity reservation' }));
    await screen.findByText('Successfully created orders-capacity.');
    await user.click(screen.getByRole('button', { name: 'Create capacity reservation' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', CAPACITY_API)).toHaveLength(1);
  });

  it('should buy a reserved instance without an ID once', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/rds/reserved-offerings/products': { body: { products: ['postgresql'] } },
      '/api/rds/reserved-offerings?product=postgresql': { body: { offerings: [createOffering()] } },
      [LIST_API]: { body: { reservedInstances: [createReservedInstance()] } },
      [`POST ${LIST_API}`]: { status: 201, body: { reservedInstance: createReservedInstance() } },
    });
    renderApp('/rds/reserved-instances/purchase');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Product description/ })).toBeEnabled(),
    );
    await user.click(
      await (await openSelect(user, /Product description/)).findByText('postgresql'),
    );
    await user.click(await (await openSelect(user, /DB instance class/)).findByText('db.t3.micro'));
    await user.click(screen.getByRole('button', { name: 'Review purchase' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Review purchase' }));
    await user.click(dialog.getByRole('checkbox', { name: /I acknowledge/ }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Purchase' }));
    await screen.findByText('Successfully purchased orders-reserved.');
    await user.click(dialog.getByRole('button', { name: 'Purchase' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([
      { offeringId: OFFERING_ID, instanceCount: 1, tags: [] },
    ]);
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('dialog', { name: 'Review purchase' })).toBeInTheDocument();
    nextPage.load();
    expect(await screen.findByRole('link', { name: 'orders-reserved' })).toBeInTheDocument();
  });
});
