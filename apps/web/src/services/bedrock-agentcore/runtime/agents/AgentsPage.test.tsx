import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  createDefaultEndpoint,
  createEndpoint,
  createSummary,
  ENDPOINT_NAME,
  RUNTIME_ID,
  RUNTIME_NAME,
} from '../runtime-test-data';

const PAGE = '/bedrock-agentcore/agents';
const NO_HARNESSES = { [API.harnesses]: { body: { harnesses: [] } } };

describe('AgentsPage', () => {
  it('should show the three ways to build a first agent', async () => {
    // Arrange
    mockApi({ ...NO_HARNESSES, [API.runtimes]: { body: { agentRuntimes: [] } } });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText("You don't have any agents yet")).toBeVisible();
    expect(screen.getByText('Choose how you want to build your first agent.')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Bring your own code' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create runtime agent' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/agents/create',
    );
    expect(screen.getByRole('heading', { name: 'Customize a harness' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create harness agent' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/harnesses/create',
    );
    expect(screen.getByRole('link', { name: 'Create a gateway' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/gateways',
    );
    expect(screen.getByRole('heading', { name: 'Use a managed harness' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Quick create agent' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/harnesses/create',
    );
    expect(document.title).toBe('Agents | Amazon Bedrock AgentCore | us-east-1');
  });

  it('should list the agent runtimes with their status and version', async () => {
    // Arrange
    mockApi({
      ...NO_HARNESSES,
      [API.runtimes]: {
        body: {
          agentRuntimes: [
            createSummary(),
            createSummary({
              id: 'lc_other-abcdefghij',
              name: 'lc_other',
              status: 'CREATING',
              version: '1',
            }),
          ],
        },
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    const table = await screen.findByRole('table', { name: 'Agent runtimes' });
    expect(screen.getByRole('heading', { name: /Agent runtimes/ })).toHaveTextContent('(2)');
    expect(within(table).getByRole('link', { name: RUNTIME_NAME })).toHaveAttribute(
      'href',
      `/bedrock-agentcore/agents/${RUNTIME_ID}`,
    );
    expect(within(table).getByText('Ready')).toBeInTheDocument();
    expect(within(table).getByText('Creating')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete agent' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create runtime agent' })).toBeEnabled();
  });

  it('should delete the selected agent after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let deleted = false;
    const fetchMock = mockApi({
      ...NO_HARNESSES,
      [API.runtimes]: () => ({
        body: { agentRuntimes: deleted ? [] : [createSummary()] },
      }),
      [`DELETE ${API.runtime(RUNTIME_ID)}`]: async () => {
        deleted = true;
        await waitFor(() =>
          expect(screen.queryByRole('radio', { name: `Select ${RUNTIME_NAME}` })).toBeNull(),
        );
        return { status: 204 };
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${RUNTIME_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete agent' }));
    const dialog = await screen.findByRole('dialog', { name: `Delete ${RUNTIME_NAME}?` });

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    // The list is read again before the delete has answered, as polling can do
    await user.click(screen.getByRole('button', { name: 'Refresh agents' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} deleted.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.runtime(RUNTIME_ID))).toHaveLength(1);
    expect(await screen.findByText("You don't have any agents yet")).toBeVisible();
  });

  it('should offer to delete the endpoints first when the emulator refuses the delete', async () => {
    // Arrange
    const user = userEvent.setup();
    let endpointDeleted = false;
    const fetchMock = mockApi({
      ...NO_HARNESSES,
      [API.runtimes]: { body: { agentRuntimes: [createSummary()] } },
      [API.endpoints(RUNTIME_ID)]: {
        body: { endpoints: [createDefaultEndpoint(), createEndpoint()] },
      },
      [`DELETE ${API.endpoint(RUNTIME_ID, ENDPOINT_NAME)}`]: () => {
        endpointDeleted = true;
        return { status: 204 };
      },
      [`DELETE ${API.runtime(RUNTIME_ID)}`]: () =>
        endpointDeleted
          ? { status: 204 }
          : {
              status: 409,
              body: errorBody(
                'ConflictException',
                'This agent has endpoints that must be deleted before the agent can be removed.',
              ),
            },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${RUNTIME_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete agent' }));
    const dialog = await screen.findByRole('dialog', { name: `Delete ${RUNTIME_NAME}?` });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Act
    await user.click(
      await within(dialog).findByRole('button', { name: 'Delete endpoints and agent' }),
    );

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} deleted.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.runtime(RUNTIME_ID))).toHaveLength(2);
    expect(
      getRequestBodies(fetchMock, 'DELETE', API.endpoint(RUNTIME_ID, ENDPOINT_NAME)),
    ).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'DELETE', API.endpoint(RUNTIME_ID, 'DEFAULT'))).toHaveLength(
      0,
    );
  });

  it('should show the warning with the endpoint names before deleting them', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...NO_HARNESSES,
      [API.runtimes]: { body: { agentRuntimes: [createSummary()] } },
      [API.endpoints(RUNTIME_ID)]: {
        body: { endpoints: [createDefaultEndpoint(), createEndpoint()] },
      },
      [`DELETE ${API.runtime(RUNTIME_ID)}`]: {
        status: 409,
        body: errorBody('ConflictException', 'This agent has endpoints.'),
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${RUNTIME_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete agent' }));
    const dialog = await screen.findByRole('dialog', { name: `Delete ${RUNTIME_NAME}?` });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await within(dialog).findByText(
        'This agent has endpoints that must be deleted before the agent can be removed.',
      ),
    ).toBeVisible();
    expect(within(dialog).getByText(new RegExp(`Endpoints: ${ENDPOINT_NAME}\\.`))).toBeVisible();
  });
});
