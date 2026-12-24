import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import type { SpotRequest } from './spot-request-types';
import { spotRequestPaths } from './spot-requests-paths';
import {
  createFleetRequest,
  createInstanceRequest,
  FLEET_ID,
  FLEET_INSTANCE_ID,
  INSTANCE_REQUEST_ID,
} from './spot-requests-test-data';

const API = '/api/ec2/spot-requests';
const CANCEL_API = `${API}/cancel`;
const CAPACITY_API = `${API}/fleets/${FLEET_ID}/target-capacity`;

function mockRequests(requests: SpotRequest[], overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [API]: { body: { spotRequests: requests } },
    ...Object.fromEntries(
      requests.map((request) => [
        `${API}/${request.requestId}`,
        { body: { spotRequest: request } },
      ]),
    ),
    [`${API}/fleets/${FLEET_ID}/instances`]: {
      body: {
        instances: [
          {
            instanceId: FLEET_INSTANCE_ID,
            instanceType: 'm5.large',
            spotRequestId: INSTANCE_REQUEST_ID,
            health: 'healthy',
          },
        ],
      },
    },
    [`${API}/fleets/${FLEET_ID}/history`]: {
      body: {
        events: [
          {
            timestamp: '2026-12-02T10:00:05.000Z',
            eventType: 'instanceChange',
            eventSubType: 'launched',
            description: '{"instanceType":"m5.large"}',
            instanceId: FLEET_INSTANCE_ID,
          },
          {
            timestamp: '2026-12-02T10:00:00.000Z',
            eventType: 'fleetRequestChange',
            eventSubType: 'submitted',
            description: null,
            instanceId: null,
          },
        ],
      },
    },
    ...overrides,
  });
}

async function openAction(user: UserEvent, name: string, requestId = FLEET_ID): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: `Select ${requestId}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(await screen.findByRole('menuitem', { name }));
}

describe('Spot Requests', () => {
  describe('list', () => {
    it('should show the newest request first with its capacity or its instance', async () => {
      // Arrange
      mockRequests([createInstanceRequest(), createFleetRequest({}, { fulfilledCapacity: 1 })]);

      // Act
      renderApp(spotRequestPaths.list);

      // Assert
      await screen.findByRole('link', { name: FLEET_ID });
      const [, fleetRow, instanceRow] = screen.getAllByRole('row');
      expect(within(fleetRow!).getByText('fleet')).toBeInTheDocument();
      expect(within(fleetRow!).getByText('1 of 2')).toBeInTheDocument();
      expect(within(instanceRow!).getByText('instance')).toBeInTheDocument();
      expect(within(instanceRow!).getByRole('link', { name: FLEET_INSTANCE_ID })).toHaveAttribute(
        'href',
        `/ec2/instances/${FLEET_INSTANCE_ID}`,
      );
    });

    it('should offer to create the first request', async () => {
      const user = userEvent.setup();
      mockRequests([]);

      renderApp(spotRequestPaths.list);

      expect(
        await screen.findByText('You currently have no Spot Fleet requests in this Region.'),
      ).toBeInTheDocument();
      await user.click(screen.getAllByRole('button', { name: 'Create Spot Fleet request' })[0]!);
      expect(
        await screen.findByRole('heading', { level: 1, name: /Create Spot Fleet request/ }),
      ).toBeInTheDocument();
    });

    it('should not offer a new capacity for a request that has a fixed one', async () => {
      const user = userEvent.setup();
      mockRequests([createFleetRequest({ persistence: 'request' })]);
      renderApp(spotRequestPaths.list);

      await user.click(await screen.findByRole('radio', { name: `Select ${FLEET_ID}` }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      expect(
        await screen.findByRole('menuitem', { name: /Modify target capacity/ }),
      ).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('menuitem', { name: 'Cancel request' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });
  });

  describe('Modify target capacity', () => {
    it('should send the new capacity and what happens to the excess instances', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockRequests([createFleetRequest()], {
        [`PUT ${CAPACITY_API}`]: { status: 204 },
      });
      renderApp(spotRequestPaths.list);
      await openAction(user, 'Modify target capacity');
      const dialog = await screen.findByRole('dialog', { name: 'Modify target capacity' });
      const capacity = await within(dialog).findByRole('spinbutton', {
        name: 'New target capacity',
      });
      expect(capacity).toHaveValue(2);

      // Act
      await user.clear(capacity);
      await user.type(capacity, '1');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Terminate instances' }));
      await user.click(within(dialog).getByRole('button', { name: 'Submit' }));

      // Assert
      expect(
        await screen.findByText(`Successfully modified the target capacity of ${FLEET_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', CAPACITY_API)).toEqual([
        { targetCapacity: 1, terminateExcess: false },
      ]);
    });

    it('should show the settings that the fleet has when the dialog opens', async () => {
      // Arrange: the list is older than a change of the excess capacity setting
      const user = userEvent.setup();
      const current = createFleetRequest(
        {},
        { targetCapacity: 3, fulfilledCapacity: 3, excessCapacityTermination: 'noTermination' },
      );
      const fetchMock = mockRequests([createFleetRequest()], {
        [`${API}/${FLEET_ID}`]: { body: { spotRequest: current } },
        [`PUT ${CAPACITY_API}`]: { status: 204 },
      });
      renderApp(spotRequestPaths.list);

      // Act
      await openAction(user, 'Modify target capacity');
      const dialog = await screen.findByRole('dialog', { name: 'Modify target capacity' });
      const capacity = await within(dialog).findByRole('spinbutton', {
        name: 'New target capacity',
      });
      expect(capacity).toHaveValue(3);
      expect(
        within(dialog).getByRole('checkbox', { name: 'Terminate instances' }),
      ).not.toBeChecked();
      await user.clear(capacity);
      await user.type(capacity, '1');
      await user.click(within(dialog).getByRole('button', { name: 'Submit' }));

      // Assert
      await screen.findByText(`Successfully modified the target capacity of ${FLEET_ID}`);
      expect(getRequestBodies(fetchMock, 'PUT', CAPACITY_API)).toEqual([{ targetCapacity: 1 }]);
    });

    it('should send only the capacity when the excess capacity setting stays', async () => {
      // Arrange
      const user = userEvent.setup();
      const request = createFleetRequest();
      const fetchMock = mockRequests(
        [
          {
            ...request,
            fleet: request.fleet && {
              ...request.fleet,
              excessCapacityTermination: 'noTermination',
            },
          },
        ],
        { [`PUT ${CAPACITY_API}`]: { status: 204 } },
      );
      renderApp(spotRequestPaths.list);
      await openAction(user, 'Modify target capacity');
      const dialog = await screen.findByRole('dialog', { name: 'Modify target capacity' });
      const capacity = await within(dialog).findByRole('spinbutton', {
        name: 'New target capacity',
      });

      // Act
      await user.clear(capacity);
      await user.type(capacity, '1');
      await user.click(within(dialog).getByRole('button', { name: 'Submit' }));

      // Assert
      await screen.findByText(`Successfully modified the target capacity of ${FLEET_ID}`);
      expect(getRequestBodies(fetchMock, 'PUT', CAPACITY_API)).toEqual([{ targetCapacity: 1 }]);
    });

    it('should offer an unchanged capacity only to fill a fleet below its target', async () => {
      // Arrange
      const user = userEvent.setup();
      const filled = createFleetRequest();
      const requests = [filled];
      const fetchMock = mockRequests(requests, {
        [API]: () => ({ body: { spotRequests: requests } }),
        [`${API}/${FLEET_ID}`]: () => ({ body: { spotRequest: requests[0] } }),
        [`PUT ${CAPACITY_API}`]: { status: 204 },
      });
      const { unmount } = renderApp(spotRequestPaths.list);
      await openAction(user, 'Modify target capacity');
      const unchanged = await screen.findByRole('dialog', { name: 'Modify target capacity' });
      await within(unchanged).findByRole('spinbutton', { name: 'New target capacity' });
      expect(within(unchanged).getByRole('button', { name: 'Submit' })).toBeDisabled();
      unmount();

      // Act
      requests[0] = createFleetRequest({}, { fulfilledCapacity: 1 });
      renderApp(spotRequestPaths.list);
      await openAction(user, 'Modify target capacity');
      const dialog = await screen.findByRole('dialog', { name: 'Modify target capacity' });
      await within(dialog).findByRole('spinbutton', { name: 'New target capacity' });
      await user.click(within(dialog).getByRole('button', { name: 'Submit' }));

      // Assert
      await screen.findByText(`Successfully modified the target capacity of ${FLEET_ID}`);
      expect(getRequestBodies(fetchMock, 'PUT', CAPACITY_API)).toEqual([{ targetCapacity: 2 }]);
    });

    it('should not send a capacity that is not a whole number', async () => {
      const user = userEvent.setup();
      mockRequests([createFleetRequest()]);
      renderApp(spotRequestPaths.list);
      await openAction(user, 'Modify target capacity');
      const dialog = await screen.findByRole('dialog', { name: 'Modify target capacity' });

      await user.clear(
        await within(dialog).findByRole('spinbutton', { name: 'New target capacity' }),
      );

      expect(within(dialog).getByRole('button', { name: 'Submit' })).toBeDisabled();
    });
  });

  describe('Cancel request', () => {
    it('should keep the message when the list learns of it first', async () => {
      // Arrange
      const user = userEvent.setup();
      const requests = [createFleetRequest()];
      const fetchMock = mockRequests(requests, {
        [API]: () => ({ body: { spotRequests: requests } }),
        [`POST ${CANCEL_API}`]: changeSeenByListFirst(() => requests.pop()),
      });
      renderApp(spotRequestPaths.list);
      await openAction(user, 'Cancel request');
      const dialog = await screen.findByRole('dialog', { name: 'Cancel Spot request' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

      // Assert
      expect(
        await screen.findByText(`Successfully cancelled the Spot request ${FLEET_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CANCEL_API)).toEqual([
        { requestIds: [FLEET_ID], terminateInstances: true },
      ]);
    });

    it('should show why a request could not be cancelled', async () => {
      const user = userEvent.setup();
      mockRequests([createInstanceRequest()], {
        [`POST ${CANCEL_API}`]: {
          status: 400,
          body: errorBody('InvalidState', 'The request is already closed.'),
        },
      });
      renderApp(spotRequestPaths.list);
      await openAction(user, 'Cancel request', INSTANCE_REQUEST_ID);
      const dialog = await screen.findByRole('dialog', { name: 'Cancel Spot request' });

      await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

      expect(await within(dialog).findByText('The request is already closed.')).toBeInTheDocument();
    });
  });

  describe('details', () => {
    it('should show the settings, the instances and the history of a fleet', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRequests([createFleetRequest()]);

      // Act and assert
      renderApp(spotRequestPaths.detail(FLEET_ID));
      expect(await screen.findByText('Price capacity optimized')).toBeInTheDocument();
      expect(screen.queryByText('The fleet is below its target capacity')).not.toBeInTheDocument();

      await user.click(screen.getByRole('tab', { name: 'Instances' }));
      expect(await screen.findByRole('link', { name: FLEET_INSTANCE_ID })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: INSTANCE_REQUEST_ID })).toBeInTheDocument();

      await user.click(screen.getByRole('tab', { name: 'History' }));
      const launched = await screen.findByText('launched');
      const submitted = screen.getByText('submitted');
      expect(launched.compareDocumentPosition(submitted)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('should load the instances again when the fleet settles', async () => {
      // Arrange: the fleet is filled, but its instances were asked for a moment before
      const user = userEvent.setup();
      let isFilled = false;
      mockRequests([], {
        [`${API}/${FLEET_ID}`]: () => ({
          body: {
            spotRequest: isFilled
              ? createFleetRequest()
              : createFleetRequest({ state: 'submitted' }, { fulfilledCapacity: 0 }),
          },
        }),
        [`${API}/fleets/${FLEET_ID}/instances`]: () => ({
          body: {
            instances: isFilled
              ? [
                  {
                    instanceId: FLEET_INSTANCE_ID,
                    instanceType: 'm5.large',
                    spotRequestId: null,
                    health: 'healthy',
                  },
                ]
              : [],
          },
        }),
      });
      renderApp(spotRequestPaths.detail(FLEET_ID));
      await user.click(await screen.findByRole('tab', { name: 'Instances' }));
      expect(await screen.findByText('No instances')).toBeInTheDocument();

      // Act
      isFilled = true;

      // Assert
      expect(
        await screen.findByRole('link', { name: FLEET_INSTANCE_ID }, { timeout: 5000 }),
      ).toBeInTheDocument();
    });

    it('should say how to fill a fleet that lost instances', async () => {
      mockRequests([createFleetRequest({}, { fulfilledCapacity: 1 })]);

      renderApp(spotRequestPaths.detail(FLEET_ID));

      expect(await screen.findByText('The fleet is below its target capacity')).toBeInTheDocument();
    });

    it('should show an instance request without the tabs of a fleet', async () => {
      mockRequests([createInstanceRequest()]);

      renderApp(spotRequestPaths.detail(INSTANCE_REQUEST_ID));

      expect(await screen.findByText('Your spot request is fulfilled.')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Tags' })).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'History' })).not.toBeInTheDocument();
    });

    it('should say when the request does not exist', async () => {
      mockRequests([], {
        [`${API}/${FLEET_ID}`]: { status: 404, body: errorBody('NotFound', 'No such request.') },
      });

      renderApp(spotRequestPaths.detail(FLEET_ID));

      expect(await screen.findByText('Spot request not found')).toBeInTheDocument();
    });
  });

  it('should tell the reason when the list cannot be loaded', async () => {
    mockRequests([], { [API]: { status: 500, body: errorBody('InternalError', 'It broke.') } });

    renderApp(spotRequestPaths.list);

    await waitFor(() => expect(screen.getByText(/It broke\./)).toBeInTheDocument());
  });
});
