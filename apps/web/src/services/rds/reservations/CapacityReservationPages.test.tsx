import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { openSelect } from '../groups/groups-test-data';
import type { OrderableInstanceClass } from '../rds-types';
import { CAPACITY_ID, createCapacityReservation } from './reservations-test-data';
import type { CapacityReservation } from './reservations-types';

const LIST_API = '/api/rds/capacity-reservations';
const DETAILS_API = `${LIST_API}/${CAPACITY_ID}`;
const DETAILS_PAGE = `/rds/capacity-reservations/${CAPACITY_ID}`;

function detailsRoutes(overrides: Partial<CapacityReservation> = {}) {
  return {
    [DETAILS_API]: { body: { capacityReservation: createCapacityReservation(overrides) } },
  };
}

function instanceClass(name: string): OrderableInstanceClass {
  return {
    instanceClass: name,
    storageTypes: ['gp3'],
    minStorage: 20,
    maxStorage: 1000,
    multiAZCapable: true,
    readReplicaCapable: true,
    supportsStorageEncryption: true,
    supportsStorageAutoscaling: true,
    supportsPerformanceInsights: true,
    supportsIamDatabaseAuthentication: true,
    availabilityZones: ['us-east-1a', 'us-east-1b'],
  };
}

async function openAction(user: ReturnType<typeof userEvent.setup>, action: string) {
  await user.click(await screen.findByRole('button', { name: 'Actions' }));
  await user.click(await screen.findByRole('menuitem', { name: action }));
  return within(await screen.findByRole('dialog'));
}

describe('Capacity reservations', () => {
  describe('list', () => {
    it('should show ended reservations only when asked', async () => {
      const user = userEvent.setup();
      mockApi({
        [LIST_API]: {
          body: {
            capacityReservations: [
              createCapacityReservation(),
              createCapacityReservation({ id: 'dbcr-2', name: 'old-one', state: 'cancelled' }),
            ],
          },
        },
      });
      renderApp('/rds/capacity-reservations');

      expect(await screen.findByText('orders-capacity')).toBeInTheDocument();
      expect(screen.queryByText('old-one')).not.toBeInTheDocument();
      await user.click(screen.getByRole('checkbox', { name: /Cancelled\/Expired/ }));

      expect(screen.getByText('old-one')).toBeInTheDocument();
    });

    it.each(['cancelled', 'pending', 'scheduled'])(
      'should not change a %s reservation',
      async (state) => {
        const user = userEvent.setup();
        mockApi(detailsRoutes({ state }));
        renderApp(DETAILS_PAGE);

        await user.click(await screen.findByRole('button', { name: 'Actions' }));

        for (const action of ['Modify', 'Cancel reservation']) {
          expect(await screen.findByRole('menuitem', { name: action })).toHaveAttribute(
            'aria-disabled',
            'true',
          );
        }
      },
    );
  });

  describe('create', () => {
    it('should create a reservation in the chosen zones', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        '/api/rds/orderable-instance-classes?engine=postgres': {
          body: {
            instanceClasses: ['db.serverless', 'db.m5.large', 'db.m5.xlarge', 'db.t3.micro'].map(
              instanceClass,
            ),
          },
        },
        '/api/rds/orderable-instance-classes?engine=aurora-postgresql': {
          body: { instanceClasses: [instanceClass('db.r7g.large')] },
        },
        [LIST_API]: {
          body: {
            capacityReservations: [
              createCapacityReservation({ name: 'capacity-reservation-1', state: 'cancelled' }),
            ],
          },
        },
        [`POST ${LIST_API}`]: {
          status: 201,
          body: { capacityReservation: createCapacityReservation() },
        },
        ...detailsRoutes(),
      });
      renderApp('/rds/capacity-reservations/create');

      // Act
      const name = await screen.findByRole('textbox', { name: 'DB capacity reservation name' });
      await waitFor(() => expect(name).toHaveValue('capacity-reservation-2'));
      await user.clear(name);
      await user.type(name, 'orders-capacity');
      await user.click(screen.getByRole('radio', { name: 'PostgreSQL' }));
      await user.click(await screen.findByRole('radio', { name: /^Standard classes/ }));
      const classes = await openSelect(user, /^DB instance class db\./);
      expect(classes.queryByText('db.serverless')).not.toBeInTheDocument();
      expect(classes.queryByText('db.t3.micro')).not.toBeInTheDocument();
      await user.click(await classes.findByRole('option', { name: /db\.m5\.large/ }));
      const zones = await openSelect(user, /Availability Zones/);
      await user.click(zones.getByText('us-east-1b'));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: 'Create capacity reservation' }));

      // Assert
      expect(await screen.findByText('Successfully created orders-capacity.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([
        {
          name: 'orders-capacity',
          engine: 'postgres',
          instanceClass: 'db.m5.large',
          capacityPerZone: 1,
          availabilityZones: ['us-east-1b'],
          tags: [],
        },
      ]);
    });
  });

  describe('modify', () => {
    function modifyRoutes(overrides: Partial<CapacityReservation> = {}) {
      return {
        ...detailsRoutes(overrides),
        [`PATCH ${DETAILS_API}`]: { body: { capacityReservation: createCapacityReservation() } },
      };
    }

    it('should send only the capacity when only the capacity changed', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi(modifyRoutes({ endDate: '2020-01-01T00:00:00.000Z' }));
      renderApp(DETAILS_PAGE);
      const dialog = await openAction(user, 'Modify');

      const capacity = dialog.getByRole('spinbutton', { name: 'Reserved capacity per AZ' });
      await user.clear(capacity);
      await user.type(capacity, '5');
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // The stored end date is in the past, and it is not the user's to correct
      expect(await screen.findByText('Successfully modified orders-capacity.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', DETAILS_API)).toEqual([{ capacityPerZone: 5 }]);
    });

    it('should take the end date away', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi(modifyRoutes({ endDate: '2099-01-01T00:00:00.000Z' }));
      renderApp(DETAILS_PAGE);
      const dialog = await openAction(user, 'Modify');

      await user.click(dialog.getByRole('radio', { name: /No end time/ }));
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', DETAILS_API)).toEqual([{ endDate: null }]),
      );
    });

    it('should send nothing without a change', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi(modifyRoutes());
      renderApp(DETAILS_PAGE);
      const dialog = await openAction(user, 'Modify');

      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(getRequestBodies(fetchMock, 'PATCH', DETAILS_API)).toEqual([]);
    });

    it('should show a refused change inside the dialog', async () => {
      const user = userEvent.setup();
      mockApi({
        ...detailsRoutes(),
        [`PATCH ${DETAILS_API}`]: {
          status: 409,
          body: errorBody(
            'InvalidDBCapacityReservationStateFault',
            'The reservation is in cancelled state.',
          ),
        },
      });
      renderApp(DETAILS_PAGE);
      const dialog = await openAction(user, 'Modify');

      const capacity = dialog.getByRole('spinbutton', { name: 'Reserved capacity per AZ' });
      await user.clear(capacity);
      await user.type(capacity, '5');
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      expect(await dialog.findByText(/is in cancelled state/)).toBeInTheDocument();
    });
  });

  it('should cancel a reservation', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...detailsRoutes(),
      [`POST ${DETAILS_API}/cancel`]: { status: 204 },
    });
    renderApp(DETAILS_PAGE);
    const dialog = await openAction(user, 'Cancel reservation');

    await user.click(dialog.getByRole('button', { name: 'Cancel reservation' }));

    expect(await screen.findByText('Successfully cancelled orders-capacity.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${DETAILS_API}/cancel`)).toHaveLength(1);
  });
});
