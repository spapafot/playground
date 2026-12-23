import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  FILTER_ID,
  FILTERS_API,
  INTERFACES_API,
  mirrorFilter,
  mirrorSession,
  mirrorTarget,
  MONITOR_ID,
  networkInterface,
  SESSION_ID,
  SESSIONS_API,
  SOURCE_ID,
  TARGET_ID,
  TARGETS_API,
} from './traffic-mirror-test-data';

const SESSION_API = `${SESSIONS_API}/${SESSION_ID}`;
const LIST_PATH = '/vpc/traffic-mirror-sessions';
const DETAILS_PATH = `${LIST_PATH}/${SESSION_ID}`;
const PICKER_MOCKS = {
  [INTERFACES_API]: {
    body: { networkInterfaces: [networkInterface(SOURCE_ID), networkInterface(MONITOR_ID)] },
  },
  [TARGETS_API]: { body: { trafficMirrorTargets: [mirrorTarget()] } },
  [FILTERS_API]: { body: { trafficMirrorFilters: [mirrorFilter()] } },
  [SESSION_API]: { body: { trafficMirrorSession: mirrorSession() } },
};

describe('Traffic mirror sessions list', () => {
  it('should delete a session and keep the message', async () => {
    // Arrange
    const user = userEvent.setup();
    let sessions = [mirrorSession({ packetLength: null })];
    mockApi({
      [SESSIONS_API]: () => ({ body: { trafficMirrorSessions: sessions } }),
      [`DELETE ${SESSION_API}`]: () => {
        sessions = [];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    expect(await screen.findByRole('cell', { name: 'Entire packet' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: `Select ${SESSION_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete traffic mirror session' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No traffic mirror sessions')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${SESSION_ID}.*deleted`))).toBeInTheDocument();
  });
});

describe('Create traffic mirror session', () => {
  it('should offer no mirror target as the source, and create the session', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...PICKER_MOCKS,
      [`POST ${SESSIONS_API}`]: { status: 201, body: { trafficMirrorSession: mirrorSession() } },
    });
    renderApp(`${LIST_PATH}/create`);
    const createButton = await screen.findByRole('button', {
      name: 'Create traffic mirror session',
    });

    // Act
    await user.click(createButton);
    for (const message of [
      'Select a network interface.',
      'Select a traffic mirror target.',
      'Select a traffic mirror filter.',
    ]) {
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: /^Mirror target/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(TARGET_ID) }));
    await user.click(screen.getByRole('button', { name: /^Mirror source/ }));
    expect(await screen.findByRole('option', { name: new RegExp(MONITOR_ID) })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('option', { name: new RegExp(SOURCE_ID) }));
    await user.click(screen.getByRole('button', { name: /^Filter/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(FILTER_ID) }));
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: SESSION_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SESSIONS_API)).toEqual([
      {
        networkInterfaceId: SOURCE_ID,
        trafficMirrorTargetId: TARGET_ID,
        trafficMirrorFilterId: FILTER_ID,
        sessionNumber: 1,
        virtualNetworkId: null,
        packetLength: null,
        description: null,
        tags: [],
      },
    ]);
  });
});

describe('Modify session', () => {
  it('should send every setting and return to the session', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...PICKER_MOCKS, [`PUT ${SESSION_API}`]: { status: 204 } });
    renderApp(`${DETAILS_PATH}/modify`);

    // Act
    const packetLength = await screen.findByRole('textbox', { name: /^Packet length/ });
    expect(packetLength).toHaveValue('100');
    await user.clear(packetLength);
    const sessionNumber = screen.getByRole('textbox', { name: 'Session number' });
    await user.clear(sessionNumber);
    await user.type(sessionNumber, '3');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Traffic mirror session ${SESSION_ID} was modified.`),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: SESSION_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SESSION_API)).toEqual([
      {
        trafficMirrorTargetId: TARGET_ID,
        trafficMirrorFilterId: FILTER_ID,
        sessionNumber: 3,
        virtualNetworkId: 7,
        packetLength: null,
        description: null,
      },
    ]);
  });

  it('should show the not-found state for a session that is gone', async () => {
    // Arrange
    mockApi({
      [SESSION_API]: {
        status: 404,
        body: errorBody('InvalidTrafficMirrorSessionId.NotFound', 'Not found'),
      },
    });

    // Act
    renderApp(`${DETAILS_PATH}/modify`);

    // Assert
    expect(await screen.findByText(/Traffic mirror session not found/)).toBeInTheDocument();
  });
});
