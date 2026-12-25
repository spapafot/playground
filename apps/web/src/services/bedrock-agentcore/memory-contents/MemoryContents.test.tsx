import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createMemory, MEMORY_ID } from '../identity-memory/identity-memory-test-data';
import type { MemoryEvent, MemoryRecord } from './memory-contents-types';

const PAGE = `/bedrock-agentcore/memory/${MEMORY_ID}`;
const API = `/api/bedrock-agentcore/memories/${MEMORY_ID}`;
const EVENT_ID = '0000001798193539345#368575a9';
const RECORD_ID = 'mem-000001a2';
const RECORD_PATH = `${API}/records/${RECORD_ID}`;
const ALL_RECORDS = `${API}/records?namespacePath=%2F`;
const CREATED_AT = '2026-12-20T10:00:00.000Z';
const MEMORY_ROUTE = { [API]: { body: { memory: createMemory() } } };

const EVENT: MemoryEvent = {
  id: EVENT_ID,
  actorId: 'user-1',
  sessionId: 's1',
  createdAt: CREATED_AT,
  parts: [
    { role: 'USER', text: 'I like tea' },
    { role: null, text: '{"step":1}' },
  ],
};
const EVENT_ROUTES = {
  ...MEMORY_ROUTE,
  [`${API}/actors`]: { body: { actors: [{ id: 'user-1' }, { id: 'user-2' }] } },
  [`${API}/sessions?actorId=user-1`]: {
    body: { sessions: [{ id: 's1', createdAt: CREATED_AT }] },
  },
  [`${API}/events?actorId=user-1&sessionId=s1`]: { body: { events: [EVENT] } },
};

function record(overrides: Partial<MemoryRecord> = {}): MemoryRecord {
  return {
    id: RECORD_ID,
    text: 'Likes tea',
    namespaces: ['/users/1/'],
    strategyId: 'Semantic-bghfccas0a',
    score: null,
    createdAt: CREATED_AT,
    ...overrides,
  };
}
const RECORD_ROUTES = {
  ...MEMORY_ROUTE,
  [ALL_RECORDS]: { body: { records: [record()] } },
  [RECORD_PATH]: { body: { record: record() } },
};

describe('memory contents', () => {
  describe('events', () => {
    it('should show the events of the first session of the first actor', async () => {
      mockApi(EVENT_ROUTES);
      renderApp(`${PAGE}?tab=events`);
      const row = await screen.findByRole('row', { name: new RegExp(EVENT_ID) });
      expect(row).toHaveTextContent('User: I like tea');
      expect(row).toHaveTextContent('Data: {"step":1}');
      expect(screen.getByRole('button', { name: /^Actor user-1/ })).toBeVisible();
      expect(screen.getByRole('button', { name: /^Session s1/ })).toBeVisible();
    });

    it('should say that a memory has no events', async () => {
      mockApi({ ...MEMORY_ROUTE, [`${API}/actors`]: { body: { actors: [] } } });
      renderApp(`${PAGE}?tab=events`);
      expect(await screen.findByText('No events')).toBeVisible();
    });

    it('should add an event to a new session and show that session', async () => {
      // Arrange
      const user = userEvent.setup();
      const created = { ...EVENT, id: 'new-event', sessionId: 's2' };
      let isCreated = false;
      const sessions = () => [
        { id: 's1', createdAt: CREATED_AT },
        ...(isCreated ? [{ id: 's2', createdAt: CREATED_AT }] : []),
      ];
      const fetchMock = mockApi({
        ...EVENT_ROUTES,
        [`${API}/sessions?actorId=user-1`]: () => ({ body: { sessions: sessions() } }),
        [`${API}/events?actorId=user-1&sessionId=s2`]: { body: { events: [created] } },
        [`POST ${API}/events`]: () => {
          isCreated = true;
          return { status: 201, body: { event: created } };
        },
      });
      renderApp(`${PAGE}?tab=events`);
      await screen.findByRole('row', { name: new RegExp(EVENT_ID) });

      // Act
      await user.click(screen.getByRole('button', { name: 'Create event' }));
      const dialog = screen.getByRole('dialog', { name: 'Create event' });
      expect(within(dialog).getByRole('textbox', { name: /^Actor ID/ })).toHaveValue('user-1');
      await user.clear(within(dialog).getByRole('textbox', { name: /^Session ID/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Create event' }));
      expect(within(dialog).getByText('Enter a message.')).toBeVisible();
      await user.type(within(dialog).getByRole('textbox', { name: /^Message/ }), 'Hello');
      await user.click(within(dialog).getByRole('button', { name: 'Create event' }));

      // Assert
      expect(await screen.findByText('Event new-event was created.')).toBeVisible();
      expect(await screen.findByRole('button', { name: /^Session s2/ })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', `${API}/events`)).toEqual([
        { actorId: 'user-1', role: 'USER', text: 'Hello' },
      ]);
    });

    it('should delete an event of the session', async () => {
      const user = userEvent.setup();
      const path = `${API}/events/${encodeURIComponent(EVENT_ID)}?actorId=user-1&sessionId=s1`;
      const fetchMock = mockApi({ ...EVENT_ROUTES, [`DELETE ${path}`]: { status: 204 } });
      renderApp(`${PAGE}?tab=events`);
      await user.click(await screen.findByRole('radio', { name: `Select ${EVENT_ID}` }));
      const [, tableDelete] = screen.getAllByRole('button', { name: 'Delete' });
      await user.click(tableDelete as HTMLElement);
      const dialog = await screen.findByRole('dialog', { name: 'Delete event' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
      expect(await screen.findByText(`Event ${EVENT_ID} was deleted.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', path)).toHaveLength(1);
    });
  });

  describe('records', () => {
    it('should list the records and rank them by a search query', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...RECORD_ROUTES,
        [`${API}/records?namespacePath=%2Fusers&query=tea`]: {
          body: { records: [record({ score: 0.5 })] },
        },
      });
      renderApp(`${PAGE}?tab=records`);
      const row = await screen.findByRole('row', { name: /Likes tea/ });
      expect(row).toHaveTextContent('/users/1/');
      expect(row).toHaveTextContent('SemanticMemory');
      expect(screen.queryByRole('columnheader', { name: 'Score' })).toBeNull();

      // Act
      const path = screen.getByRole('textbox', { name: /^Namespace path/ });
      fireEvent.change(path, { target: { value: '/users' } });
      await user.type(screen.getByRole('textbox', { name: /^Search query/ }), 'tea');
      await user.click(screen.getByRole('button', { name: 'Search' }));

      // Assert
      expect(await screen.findByText('0.50')).toBeVisible();
    });

    it('should create a record without a strategy', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...RECORD_ROUTES,
        [`POST ${API}/records`]: { status: 201, body: { record: record() } },
      });
      renderApp(`${PAGE}?tab=records`);
      await user.click(await screen.findByRole('button', { name: 'Create memory record' }));
      const dialog = screen.getByRole('dialog', { name: 'Create memory record' });
      const save = within(dialog).getByRole('button', { name: 'Create memory record' });
      await user.click(save);
      expect(within(dialog).getByText('Enter a namespace.')).toBeVisible();
      await user.type(within(dialog).getByRole('textbox', { name: /^Content/ }), 'Likes tea');
      await user.type(within(dialog).getByRole('textbox', { name: /^Namespace/ }), '/users/1/');
      await user.click(save);
      expect(await screen.findByText(`Memory record ${RECORD_ID} was created.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', `${API}/records`)).toEqual([
        { text: 'Likes tea', namespace: '/users/1/' },
      ]);
    });

    it('should show in the dialog why a record was refused', async () => {
      const user = userEvent.setup();
      mockApi({
        ...RECORD_ROUTES,
        [`POST ${API}/records`]: {
          status: 404,
          body: errorBody('MemoryRecordRefused', 'The strategy does not exist.'),
        },
      });
      renderApp(`${PAGE}?tab=records`);
      await user.click(await screen.findByRole('button', { name: 'Create memory record' }));
      const dialog = screen.getByRole('dialog', { name: 'Create memory record' });
      await user.type(within(dialog).getByRole('textbox', { name: /^Content/ }), 'Likes tea');
      await user.type(within(dialog).getByRole('textbox', { name: /^Namespace/ }), '/');
      await user.click(within(dialog).getByRole('button', { name: 'Create memory record' }));
      expect(await within(dialog).findByText('The strategy does not exist.')).toBeVisible();
    });

    it('should keep the typed text when the record changed elsewhere and save it then', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...RECORD_ROUTES,
        ...changedElsewhere({
          read: RECORD_PATH,
          save: `PATCH ${RECORD_PATH}`,
          before: { record: record() },
          after: { record: record({ text: 'Likes water' }) },
          saved: { status: 200, body: { record: record() } },
        }),
      });
      renderApp(`${PAGE}?tab=records`);
      await user.click(await screen.findByRole('radio', { name: `Select ${RECORD_ID}` }));
      const [, tableEdit] = screen.getAllByRole('button', { name: 'Edit' });
      await user.click(tableEdit as HTMLElement);
      const content = await screen.findByRole('textbox', { name: 'Content' });
      const dialog = screen.getByRole('dialog', { name: 'Edit memory record' });

      // Act
      fireEvent.change(content, { target: { value: 'Likes coffee' } });
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      expect(await within(dialog).findByText(/current content: Likes water/)).toBeVisible();
      expect(content).toHaveValue('Likes coffee');
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Memory record ${RECORD_ID} was updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', RECORD_PATH)).toEqual([
        { text: 'Likes coffee', loaded: { text: 'Likes tea' } },
        { text: 'Likes coffee', loaded: { text: 'Likes water' } },
      ]);
    });

    it('should not read the records again when the memory is deleted', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...RECORD_ROUTES,
        [`DELETE ${API}`]: { status: 204 },
        '/api/bedrock-agentcore/memories': { body: { memories: [] } },
      });
      renderApp(`${PAGE}?tab=records`);
      await screen.findByRole('row', { name: /Likes tea/ });
      const [pageDelete] = screen.getAllByRole('button', { name: 'Delete' });

      // Act
      await user.click(pageDelete as HTMLElement);
      const dialog = await screen.findByRole('dialog', { name: 'Delete lc_memory?' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('No memories found')).toBeVisible();
      const reads = fetchMock.mock.calls.filter(([url]) => String(url).includes('/records'));
      expect(reads).toHaveLength(1);
    });
  });
});
