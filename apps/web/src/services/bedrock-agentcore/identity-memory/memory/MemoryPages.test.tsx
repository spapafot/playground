import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { API, createMemory, MEMORY_ID, SEMANTIC_NAMESPACE } from '../identity-memory-test-data';

const PAGE = '/bedrock-agentcore/memory';

describe('Memory', () => {
  describe('MemoryPage', () => {
    it('should show the empty state and the console header', async () => {
      // Arrange
      mockApi({ [API.memories]: { body: { memories: [] } } });

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByText('No memories found')).toBeVisible();
      expect(screen.getAllByRole('button', { name: 'Create memory' })).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(screen.getByPlaceholderText('Find resources')).toBeVisible();
      expect(document.title).toBe('Memory | Amazon Bedrock AgentCore | us-east-1');
    });

    it('should list each memory with its strategies and event expiration', async () => {
      // Arrange
      mockApi({ [API.memories]: { body: { memories: [createMemory()] } } });

      // Act
      renderApp(PAGE);

      // Assert
      const link = await screen.findByRole('link', { name: MEMORY_ID });
      expect(link).toHaveAttribute('href', `${PAGE}/${MEMORY_ID}`);
      const row = within(screen.getByRole('row', { name: new RegExp(MEMORY_ID) }));
      expect(row.getByText('Active')).toBeInTheDocument();
      expect(row.getByText('Semantic, User preferences')).toBeInTheDocument();
      expect(row.getByText('30')).toBeInTheDocument();
      expect(row.getByText('Team memory')).toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'Events created' })).toBeNull();
    });

    it('should turn the actions on when the memory selected while it changed is active', async () => {
      // Arrange
      const user = userEvent.setup();
      let status = 'CREATING';
      mockApi({ [API.memories]: () => ({ body: { memories: [createMemory({ status })] } }) });
      renderApp(PAGE);
      await user.click(await screen.findByRole('radio', { name: `Select ${MEMORY_ID}` }));
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();

      // Act
      status = 'ACTIVE';
      await user.click(screen.getByRole('button', { name: 'Refresh memories' }));

      // Assert
      await waitFor(() => expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled());
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
    });

    it('should delete the selected memory after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [`GET ${API.memories}`]: () => ({ body: { memories: isDeleted ? [] : [createMemory()] } }),
        [`DELETE ${API.memory(MEMORY_ID)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(PAGE);
      await user.click(await screen.findByRole('radio', { name: `Select ${MEMORY_ID}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete lc_memory?' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Memory lc_memory deleted.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', API.memory(MEMORY_ID))).toHaveLength(1);
    });
  });

  describe('CreateMemoryPage', () => {
    it('should create a memory with a strategy and its default namespace', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`POST ${API.memories}`]: {
          status: 201,
          body: { memory: createMemory({ status: 'CREATING' }) },
        },
        [API.memory(MEMORY_ID)]: { body: { memory: createMemory() } },
      });
      renderApp(`${PAGE}/create`);

      // Act
      await user.type(await screen.findByPlaceholderText('Enter a memory name'), 'lc_memory');
      await user.type(screen.getByPlaceholderText('Enter a description'), 'Team memory');
      const expiry = screen.getByRole('spinbutton', { name: 'Event expiration in days' });
      fireEvent.change(expiry, { target: { value: '30' } });
      await user.click(screen.getByRole('button', { name: 'Add strategy' }));
      await user.click(screen.getByRole('button', { name: 'Create memory' }));

      // Assert
      expect(await screen.findByText('Memory lc_memory is being created.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.memories)).toEqual([
        {
          name: 'lc_memory',
          description: 'Team memory',
          eventExpiryDays: 30,
          strategies: [
            { type: 'SEMANTIC', name: 'SemanticMemory', namespaces: [SEMANTIC_NAMESPACE] },
          ],
        },
      ]);
    });

    it('should refuse a hyphen in the name and an expiry out of range', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({});
      renderApp(`${PAGE}/create`);

      // Act
      await user.type(await screen.findByPlaceholderText('Enter a memory name'), 'lc-memory');
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Event expiration in days' }), {
        target: { value: '400' },
      });
      await user.click(screen.getByRole('button', { name: 'Create memory' }));

      // Assert
      expect(
        screen.getAllByText('Start with a letter. Up to 48 letters, numbers and underscores (_).')
          .length,
      ).toBeGreaterThan(1);
      expect(screen.getAllByText('Between 7 and 365 days.').length).toBeGreaterThan(1);
      expect(getRequestBodies(fetchMock, 'POST', API.memories)).toHaveLength(0);
    });
  });

  describe('MemoryDetailsPage', () => {
    it('should show the memory and its strategies', async () => {
      // Arrange
      mockApi({ [API.memory(MEMORY_ID)]: { body: { memory: createMemory() } } });

      // Act
      renderApp(`${PAGE}/${MEMORY_ID}`);

      // Assert
      expect(await screen.findByRole('heading', { name: 'lc_memory', level: 1 })).toBeVisible();
      const table = within(screen.getByRole('table', { name: 'Long-term memory strategies' }));
      expect(table.getByText('SemanticMemory')).toBeVisible();
      expect(table.getByText('User preferences')).toBeVisible();
      await waitFor(() =>
        expect(document.title).toBe(`${MEMORY_ID} | Amazon Bedrock AgentCore | us-east-1`),
      );
    });

    it('should show the not found state for a missing memory', async () => {
      // Arrange
      mockApi({});

      // Act
      renderApp(`${PAGE}/lc_missing-abcdefghij`);

      // Assert
      expect(await screen.findByText('Memory not found')).toBeVisible();
    });
  });

  describe('EditMemoryPage', () => {
    it('should send the added, modified and removed strategies in one update', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${API.memory(MEMORY_ID)}`]: { body: { memory: createMemory() } },
        [`PATCH ${API.memory(MEMORY_ID)}`]: {
          body: { memory: createMemory({ status: 'UPDATING' }) },
        },
      });
      renderApp(`${PAGE}/${MEMORY_ID}/edit`);
      const [semanticNamespace] = await screen.findAllByRole('textbox', { name: 'Namespace' });

      // Act
      fireEvent.change(semanticNamespace as HTMLElement, { target: { value: '/facts/{actorId}' } });
      const [, removePreferences] = screen.getAllByRole('button', { name: 'Remove' });
      await user.click(removePreferences as HTMLElement);
      await user.click(screen.getByRole('button', { name: 'Add strategy' }));
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Event expiration in days' }), {
        target: { value: '60' },
      });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Memory lc_memory is being updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.memory(MEMORY_ID))).toEqual([
        {
          eventExpiryDays: 60,
          addStrategies: [
            { type: 'SEMANTIC', name: 'SemanticMemory2', namespaces: [SEMANTIC_NAMESPACE] },
          ],
          modifyStrategies: [
            {
              id: 'Semantic-bghfccas0a',
              namespaces: ['/facts/{actorId}'],
              loaded: { description: null, namespaces: [SEMANTIC_NAMESPACE] },
            },
          ],
          deleteStrategyIds: ['UserPref-nm8w4odqoi'],
        },
      ]);
    });

    it('should refuse to remove the description, which the emulator cannot clear', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({ [API.memory(MEMORY_ID)]: { body: { memory: createMemory() } } });
      renderApp(`${PAGE}/${MEMORY_ID}/edit`);

      // Act
      await user.clear(await screen.findByPlaceholderText('Enter a description'));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(screen.getByText('A description can be changed but not removed.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.memory(MEMORY_ID))).toHaveLength(0);
    });

    it('should send nothing when nothing was changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({ [API.memory(MEMORY_ID)]: { body: { memory: createMemory() } } });
      renderApp(`${PAGE}/${MEMORY_ID}/edit`);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByRole('heading', { name: 'Memory details' })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.memory(MEMORY_ID))).toHaveLength(0);
    });

    it('should name the strategies that the form cannot change', async () => {
      // Arrange
      const [semantic] = createMemory().strategies;
      const strategies = [{ ...semantic!, name: 'EpisodesOfTheTeam', type: 'EPISODIC' }];
      mockApi({ [API.memory(MEMORY_ID)]: { body: { memory: createMemory({ strategies }) } } });

      // Act
      renderApp(`${PAGE}/${MEMORY_ID}/edit`);

      // Assert
      expect(await screen.findByText(/EpisodesOfTheTeam. Saving keeps them/)).toBeVisible();
    });

    it('should add a changed strategy again after it was deleted elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const before = createMemory();
      const after = createMemory({ strategies: before.strategies.slice(1) });
      const fetchMock = mockApi(
        changedElsewhere({
          read: `GET ${API.memory(MEMORY_ID)}`,
          save: `PATCH ${API.memory(MEMORY_ID)}`,
          before: { memory: before },
          after: { memory: after },
          saved: { status: 200, body: { memory: after } },
        }),
      );
      renderApp(`${PAGE}/${MEMORY_ID}/edit`);
      const [namespace] = await screen.findAllByRole('textbox', { name: 'Namespace' });
      fireEvent.change(namespace as HTMLElement, { target: { value: '/facts/{actorId}' } });
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Event expiration in days' }), {
        target: { value: '60' },
      });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText('The memory changed since you opened this page'),
      ).toBeVisible();
      const name = before.strategies[0]?.name ?? '';
      expect(screen.getByText(new RegExp(`It now has: no strategy ${name}\\.`))).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Memory lc_memory is being updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.memory(MEMORY_ID)).at(-1)).toMatchObject({
        eventExpiryDays: 60,
        addStrategies: [{ type: 'SEMANTIC', name, namespaces: ['/facts/{actorId}'] }],
      });
    });
  });
});
