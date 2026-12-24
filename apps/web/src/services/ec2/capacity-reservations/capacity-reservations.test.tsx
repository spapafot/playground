import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { createInstanceType, instanceTypesBody } from '../instances/instances-test-data';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import { capacityReservationPaths } from './capacity-reservations-paths';
import { createOffering, createReservation, RESERVATION_ID } from './reservations-test-data';

const API = '/api/ec2/capacity-reservations';
const DETAIL_API = `${API}/${RESERVATION_ID}`;
const OTHER_ID = 'cr-0000000000000000b';
const DAY_MS = 86_400_000;

const zonesBody = {
  availabilityZones: [
    { zoneName: 'us-east-1a', zoneId: 'use1-az1', state: 'available' },
    { zoneName: 'us-east-1b', zoneId: 'use1-az2', state: 'available' },
  ],
};

function dateInDays(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10).replaceAll('-', '/');
}

async function chooseAction(user: UserEvent, name: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(await screen.findByRole('menuitem', { name }));
}

async function openListAction(user: UserEvent, name: string): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: `Select ${RESERVATION_ID}` }));
  await chooseAction(user, name);
}

function typeInto(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), { target: { value } });
}

describe('Capacity Reservations', () => {
  describe('list', () => {
    it('should show the capacity, the type and the state of each reservation', async () => {
      // Arrange
      mockApi({
        [API]: {
          body: {
            capacityReservations: [
              createReservation({ availableInstanceCount: 3 }),
              createReservation({
                capacityReservationId: OTHER_ID,
                name: null,
                reservationType: 'capacity-block',
                state: 'scheduled',
              }),
            ],
          },
        },
      });

      // Act
      renderApp(capacityReservationPaths.list);

      // Assert
      const link = await screen.findByRole('link', { name: RESERVATION_ID });
      const row = within(link.closest('tr') as HTMLElement);
      expect(row.getByText('On-Demand')).toBeInTheDocument();
      expect(row.getByText('Active')).toBeInTheDocument();
      expect(row.getByText('Targeted')).toBeInTheDocument();
      const block = within(
        screen.getByRole('link', { name: OTHER_ID }).closest('tr') as HTMLElement,
      );
      expect(block.getByText('Capacity Block')).toBeInTheDocument();
      expect(block.getByText('Scheduled')).toBeInTheDocument();
    });

    it('should offer no change of a Capacity Block', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [API]: {
          body: {
            capacityReservations: [createReservation({ reservationType: 'capacity-block' })],
          },
        },
      });
      renderApp(capacityReservationPaths.list);

      // Act
      await user.click(await screen.findByRole('radio', { name: `Select ${RESERVATION_ID}` }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      for (const name of ['Edit', 'Cancel reservation']) {
        expect(await screen.findByRole('menuitem', { name })).toHaveAttribute(
          'aria-disabled',
          'true',
        );
      }
      expect(screen.getByRole('menuitem', { name: 'Manage tags' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });
  });

  describe('modify', () => {
    it('should send only the changed capacity', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API]: { body: { capacityReservations: [createReservation()] } },
        [`PATCH ${DETAIL_API}`]: { status: 204 },
      });
      renderApp(capacityReservationPaths.list);
      await openListAction(user, 'Edit');
      const dialog = within(await screen.findByRole('dialog'));
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();

      // Act
      typeInto('Total capacity', '6');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully modified Capacity Reservation ${RESERVATION_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', DETAIL_API)).toEqual([{ instanceCount: 6 }]);
    });

    it('should remove the end date', async () => {
      // Arrange
      const user = userEvent.setup();
      const endDate = new Date(Date.now() + DAY_MS).toISOString();
      const fetchMock = mockApi({
        [API]: {
          body: { capacityReservations: [createReservation({ endDate, endDateType: 'limited' })] },
        },
        [`PATCH ${DETAIL_API}`]: { status: 204 },
      });
      renderApp(capacityReservationPaths.list);
      await openListAction(user, 'Edit');
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('radio', { name: 'Manually' }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', DETAIL_API)).toEqual([{ endDate: null }]),
      );
    });

    it('should keep the capacity above what is used and the eligibility fixed', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [API]: {
          body: { capacityReservations: [createReservation({ availableInstanceCount: 1 })] },
        },
      });
      renderApp(capacityReservationPaths.list);
      await openListAction(user, 'Edit');
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      typeInto('Total capacity', '2');

      // Assert
      expect(dialog.getByText('Enter a whole number from 3 to 1004.')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
      expect(dialog.getByRole('radio', { name: 'Open' })).toBeDisabled();
    });

    it('should name the smallest capacity that one change of a large reservation allows', async () => {
      // Arrange
      const user = userEvent.setup();
      const large = createReservation({ totalInstanceCount: 1500, availableInstanceCount: 1500 });
      mockApi({ [API]: { body: { capacityReservations: [large] } } });
      renderApp(capacityReservationPaths.list);
      await openListAction(user, 'Edit');
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      typeInto('Total capacity', '499');

      // Assert
      expect(dialog.getByText('Enter a whole number from 500 to 2500.')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    });

    it('should stay open with the reason when the change fails', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [API]: { body: { capacityReservations: [createReservation()] } },
        [`PATCH ${DETAIL_API}`]: { status: 400, body: errorBody('IncorrectState', 'Not now.') },
      });
      renderApp(capacityReservationPaths.list);
      await openListAction(user, 'Edit');
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      typeInto('Total capacity', '6');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(await dialog.findByText('Not now.')).toBeInTheDocument();
    });
  });

  it('should split capacity into a new reservation with its tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API]: { body: { capacityReservations: [createReservation()] } },
      [`POST ${DETAIL_API}/split`]: {
        status: 201,
        body: { capacityReservation: { capacityReservationId: OTHER_ID } },
      },
    });
    renderApp(capacityReservationPaths.list);
    await openListAction(user, 'Split');
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    typeInto('Quantity to split', '4');
    await user.click(dialog.getByRole('button', { name: 'Split' }));
    expect(dialog.getByText('Enter a whole number from 1 to 3.')).toBeInTheDocument();
    typeInto('Quantity to split', '2');
    await user.click(dialog.getByRole('button', { name: 'Add new tag' }));
    await user.type(dialog.getByRole('textbox', { name: /Key/ }), 'team');
    await user.click(dialog.getByRole('button', { name: 'Split' }));

    // Assert
    expect(
      await screen.findByText(new RegExp(`into Capacity Reservation ${OTHER_ID}`)),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${DETAIL_API}/split`)).toEqual([
      { instanceCount: 2, tags: [{ key: 'team', value: '' }] },
    ]);
  });

  it('should move capacity only to a reservation with the same settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API]: {
        body: {
          capacityReservations: [
            createReservation(),
            createReservation({ capacityReservationId: OTHER_ID, name: 'batch' }),
            createReservation({
              capacityReservationId: 'cr-0c',
              name: 'other type',
              instanceType: 't3.small',
            }),
          ],
        },
      },
      [`POST ${DETAIL_API}/move`]: { status: 204 },
    });
    renderApp(capacityReservationPaths.list);
    await openListAction(user, 'Move');
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: /Destination Capacity Reservation/ }));
    expect(screen.queryByRole('option', { name: /other type/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /batch/ }));
    await user.click(dialog.getByRole('button', { name: 'Move' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${DETAIL_API}/move`)).toEqual([
        { destinationId: OTHER_ID, instanceCount: 1 },
      ]),
    );
  });

  it('should take interruptible capacity back with 0', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `${DETAIL_API}/interruptible-capacity`;
    const fetchMock = mockApi({
      [API]: {
        body: {
          capacityReservations: [
            createReservation({
              totalInstanceCount: 2,
              availableInstanceCount: 2,
              interruptibleAllocation: {
                capacityReservationId: OTHER_ID,
                instanceCount: 2,
                targetInstanceCount: 2,
                status: 'active',
              },
            }),
          ],
        },
      },
      [`PUT ${path}`]: { status: 204 },
    });
    renderApp(capacityReservationPaths.list);
    await openListAction(user, 'Manage interruptible capacity');
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();

    // Act
    typeInto('Interruptible instances', '5');
    expect(dialog.getByText('Enter a whole number from 0 to 4.')).toBeInTheDocument();
    typeInto('Interruptible instances', '0');
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([{ instanceCount: 0 }]),
    );
  });

  describe('cancel', () => {
    it('should report the cancellation although the row is already gone', async () => {
      // Arrange
      const user = userEvent.setup();
      let capacityReservations = [createReservation()];
      mockApi({
        [API]: () => ({ body: { capacityReservations } }),
        [`POST ${DETAIL_API}/cancel`]: changeSeenByListFirst(() => {
          capacityReservations = [];
        }),
      });
      renderApp(capacityReservationPaths.list);
      await openListAction(user, 'Cancel reservation');
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Cancel reservation' }));

      // Assert
      expect(
        await screen.findByText(`Successfully cancelled Capacity Reservation ${RESERVATION_ID}`),
      ).toBeInTheDocument();
    });

    it('should show the terms of a quote before it cancels inside a commitment', async () => {
      // Arrange
      const user = userEvent.setup();
      const commitmentEnd = new Date(Date.now() + 20 * DAY_MS).toISOString();
      const fetchMock = mockApi({
        [API]: {
          body: {
            capacityReservations: [
              createReservation({
                state: 'scheduled',
                commitment: { instanceCount: 4, endDate: commitmentEnd },
              }),
            ],
          },
        },
        [`POST ${DETAIL_API}/cancellation-quote`]: {
          status: 201,
          body: {
            quote: {
              quoteId: 'crcq-0d',
              expirationTime: commitmentEnd,
              committedInstanceCount: 4,
              chargeHours: 336,
              chargeEndDate: commitmentEnd,
            },
          },
        },
        [`POST ${DETAIL_API}/cancel`]: { status: 204 },
      });
      renderApp(capacityReservationPaths.list);
      await openListAction(user, 'Cancel reservation');
      const dialog = within(await screen.findByRole('dialog'));
      const confirm = dialog.getByRole('button', { name: 'Cancel reservation' });
      expect(confirm).toBeDisabled();

      // Act
      await user.click(dialog.getByRole('button', { name: 'Get cancellation quote' }));
      expect(await dialog.findByText('336')).toBeInTheDocument();
      await user.click(confirm);

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', `${DETAIL_API}/cancel`)).toEqual([
          { quoteId: 'crcq-0d' },
        ]),
      );
    });

    it('should show in the dialog why there is no quote', async () => {
      // Arrange
      const user = userEvent.setup();
      const message = 'The reservation has another quote.';
      const endDate = new Date(Date.now() + 20 * DAY_MS).toISOString();
      mockApi({
        [API]: {
          body: {
            capacityReservations: [
              createReservation({ state: 'scheduled', commitment: { instanceCount: 4, endDate } }),
            ],
          },
        },
        [`POST ${DETAIL_API}/cancellation-quote`]: {
          status: 400,
          body: errorBody('InvalidCapacityReservationState', message),
        },
      });
      renderApp(capacityReservationPaths.list);
      await openListAction(user, 'Cancel reservation');
      const dialog = within(await screen.findByRole('dialog', { name: 'Cancel reservation' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Get cancellation quote' }));

      // Assert
      await expectErrorInDialog('Cancel reservation', {
        header: 'Failed to create the cancellation quote',
        message,
      });
      expect(dialog.getByRole('button', { name: 'Get cancellation quote' })).toBeEnabled();
    });
  });

  describe('detail', () => {
    it('should show the use of the capacity and the instances', async () => {
      // Arrange
      mockApi({
        [DETAIL_API]: {
          body: {
            capacityReservation: {
              ...createReservation({ availableInstanceCount: 3 }),
              instances: [{ instanceId: 'i-0a', name: 'web', state: 'running', launchTime: null }],
            },
          },
        },
      });

      // Act
      renderApp(capacityReservationPaths.detail(RESERVATION_ID));

      // Assert
      expect(await screen.findByText('1 of 4 instances')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'i-0a' })).toHaveAttribute(
        'href',
        '/ec2/instances/i-0a',
      );
      expect(screen.getByText('us-east-1a (use1-az1)')).toBeInTheDocument();
    });

    it('should say so when the reservation does not exist', async () => {
      // Arrange
      mockApi({
        [DETAIL_API]: {
          status: 404,
          body: errorBody('InvalidCapacityReservationId.NotFound', 'It does not exist'),
        },
      });

      // Act
      renderApp(capacityReservationPaths.detail(RESERVATION_ID));

      // Assert
      expect(await screen.findByText('Capacity Reservation not found')).toBeInTheDocument();
    });
  });

  describe('create', () => {
    const routes = {
      [API]: { body: { capacityReservations: [] } },
      [`POST ${API}`]: {
        status: 201,
        body: { capacityReservation: { capacityReservationId: RESERVATION_ID } },
      },
      '/api/ec2/instance-types': {
        body: instanceTypesBody([
          createInstanceType('t3.micro', { availabilityZones: ['us-east-1b'] }),
        ]),
      },
      '/api/ec2/network/availability-zones': { body: zonesBody },
    };

    async function chooseTypeAndZone(user: UserEvent): Promise<void> {
      await user.click(await screen.findByRole('button', { name: /^Instance type/ }));
      await user.click(await screen.findByRole('option', { name: /t3\.micro/ }));
      await user.click(screen.getByRole('button', { name: /^Availability Zone/ }));
      expect(screen.queryByRole('option', { name: /us-east-1a/ })).not.toBeInTheDocument();
      await user.click(await screen.findByRole('option', { name: /us-east-1b/ }));
    }

    it('should reserve at once in a zone that offers the type', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes);
      renderApp(capacityReservationPaths.create);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create' }));
      expect(await screen.findByText('Select an instance type.')).toBeInTheDocument();
      await chooseTypeAndZone(user);
      typeInto('Total capacity', '2');
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(
        await screen.findByText(`Successfully created Capacity Reservation ${RESERVATION_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
        {
          instanceType: 't3.micro',
          platform: 'Linux/UNIX',
          availabilityZone: 'us-east-1b',
          tenancy: 'default',
          instanceCount: 2,
          instanceMatchCriteria: 'open',
          tags: [],
        },
      ]);
    });

    it('should commit and target a reservation with a future start', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes);
      renderApp(capacityReservationPaths.create);
      await chooseTypeAndZone(user);
      const starts = within(screen.getByRole('radiogroup', { name: /starts/ }));
      const startDay = dateInDays(20);

      // Act
      await user.click(starts.getByRole('radio', { name: 'At a specific time' }));
      typeInto('Start date and time: date', dateInDays(2));
      typeInto('Start date and time: time', '10:00:00');
      await user.click(screen.getByRole('button', { name: 'Create' }));
      expect(await screen.findByText('The start must be 5 to 120 days from now.')).toBeVisible();
      expect(screen.getByRole('radio', { name: 'Open' })).toBeDisabled();
      typeInto('Start date and time: date', startDay);
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
          expect.objectContaining({
            startDate: `${startDay.replaceAll('/', '-')}T10:00:00Z`,
            commitmentDays: 14,
            instanceMatchCriteria: 'targeted',
          }),
        ]),
      );
    });

    it('should keep the form open with the reason when the create fails', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...routes,
        [`POST ${API}`]: { status: 400, body: errorBody('LimitExceeded', 'No more capacity.') },
      });
      renderApp(capacityReservationPaths.create);
      await chooseTypeAndZone(user);

      // Act
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText('No more capacity.')).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Create Capacity Reservation', level: 1 }),
      ).toBeInTheDocument();
    });
  });

  describe('purchase a Capacity Block', () => {
    const OFFERINGS_API = `${API}/capacity-block-offerings?instanceType=p5.48xlarge&instanceCount=1&durationHours=48`;

    it('should find offerings and buy the chosen one after a typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API]: { body: { capacityReservations: [] } },
        [OFFERINGS_API]: { body: { offerings: [createOffering()] } },
        [`POST ${API}/capacity-blocks`]: {
          status: 201,
          body: { capacityReservation: { capacityReservationId: RESERVATION_ID } },
        },
        '/api/ec2/instance-types': {
          body: instanceTypesBody([
            createInstanceType('t3.micro'),
            createInstanceType('p5.48xlarge'),
          ]),
        },
      });
      renderApp(capacityReservationPaths.purchaseBlock);

      // Act
      await user.click(await screen.findByRole('button', { name: /^Instance type/ }));
      expect(screen.queryByRole('option', { name: /t3\.micro/ })).not.toBeInTheDocument();
      await user.click(await screen.findByRole('option', { name: /p5\.48xlarge/ }));
      typeInto('Duration (days)', '15');
      await user.click(screen.getByRole('button', { name: 'Find Capacity Blocks' }));
      expect(screen.getByText('Enter 1 to 14 days, or a multiple of 7 up to 182.')).toBeVisible();
      typeInto('Duration (days)', '2');
      await user.click(screen.getByRole('button', { name: 'Find Capacity Blocks' }));
      await user.click(await screen.findByRole('radio', { name: /us-east-1a/ }));
      await user.click(screen.getByRole('button', { name: 'Purchase Capacity Block' }));
      const dialog = within(await screen.findByRole('dialog'));
      expect(dialog.getByText(/You cannot change or cancel a Capacity Block/)).toBeInTheDocument();
      await user.type(dialog.getByRole('textbox'), 'confirm');
      await user.click(dialog.getByRole('button', { name: 'Purchase' }));

      // Assert
      expect(await screen.findByText(/Successfully purchased a Capacity Block/)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', `${API}/capacity-blocks`)).toEqual([
        { offeringId: 'cbo-1', platform: 'Linux/UNIX', tags: [] },
      ]);
    });
  });
});
