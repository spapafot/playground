import { screen, waitFor } from '@testing-library/react';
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
      '/api/rds/orderable-instance-classes?engine=aurora-postgresql': {
        body: { instanceClasses: [] },
      },
      [CAPACITY_API]: { body: { capacityReservations: [] } },
      [`${CAPACITY_API}/${CAPACITY_ID}`]: { body: { capacityReservation: reservation } },
      [`POST ${CAPACITY_API}`]: { status: 201, body: { capacityReservation: reservation } },
    });
    renderApp('/rds/capacity-reservations/create');
    await user.click(await screen.findByRole('radio', { name: 'PostgreSQL' }));
    expect(await screen.findByText('db.m5.large')).toBeInTheDocument();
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
    await screen.findByRole('heading', { level: 1, name: 'Reserve DB instance' });
    await user.click(screen.getByRole('radio', { name: 'Single-AZ DB instance' }));
    for (const [field, option] of [
      [/Engine Type/, 'postgresql'],
      [/DB instance class/, 'db.t3.micro'],
      [/^Term/, '1 year'],
      [/Offering type/, 'No Upfront'],
    ] as const) {
      await waitFor(() => expect(screen.getByRole('button', { name: field })).toBeEnabled());
      await user.click(
        await (await openSelect(user, field)).findByRole('option', { name: option }),
      );
    }
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('checkbox', { name: /I acknowledge/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Purchase' }));
    await screen.findByText('Successfully purchased orders-reserved.');
    await user.click(screen.getByRole('button', { name: 'Purchase' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([
      { offeringId: OFFERING_ID, instanceCount: 1 },
    ]);
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Review and purchase' }),
    ).toBeInTheDocument();
    nextPage.load();
    expect(await screen.findByRole('link', { name: 'orders-reserved' })).toBeInTheDocument();
  });
});
