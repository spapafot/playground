import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  API,
  createDefaultEndpoint,
  createRuntime,
  RUNTIME_ARN,
  RUNTIME_ID,
  RUNTIME_NAME,
} from '../runtime/runtime-test-data';

const TAGS = '/api/bedrock-agentcore/tags';
const READ_TAGS = `${TAGS}?${new URLSearchParams({ arn: RUNTIME_ARN }).toString()}`;

function mockAgentWithTags(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [API.runtime(RUNTIME_ID)]: { body: { agentRuntime: createRuntime() } },
    [API.versions(RUNTIME_ID)]: { body: { versions: [] } },
    [API.endpoints(RUNTIME_ID)]: { body: { endpoints: [createDefaultEndpoint()] } },
    [READ_TAGS]: { body: { tags: { team: 'support', 'aws:origin': 'stack' } } },
    [`PUT ${TAGS}`]: { status: 204 },
    ...routes,
  });
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  renderApp(`/bedrock-agentcore/agents/${RUNTIME_ID}`);
  expect(await screen.findByRole('heading', { level: 1, name: RUNTIME_NAME })).toBeVisible();
  await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
  return screen.findByRole('dialog', { name: 'Manage tags' });
}

describe('ResourceTags', () => {
  it('should save the edited tags with those that the dialog was opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAgentWithTags();
    const dialog = await openDialog(user);
    expect(within(dialog).getByText('Tags of AWS services')).toBeVisible();

    // Act
    fireEvent.change(within(dialog).getByDisplayValue('support'), { target: { value: 'sales' } });
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Tags updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS)).toEqual([
      {
        arn: RUNTIME_ARN,
        tags: { team: 'sales' },
        loaded: { team: 'support', 'aws:origin': 'stack' },
      },
    ]);
  });

  it('should close without a request when nothing was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAgentWithTags();
    const dialog = await openDialog(user);

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(screen.queryByRole('dialog', { name: 'Manage tags' })).toBeNull();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS)).toHaveLength(0);
  });

  it('should keep the dialog and its tags open when the save is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    mockAgentWithTags({
      [`PUT ${TAGS}`]: { status: 400, body: errorBody('ValidationException', 'Too many tags') },
    });
    const dialog = await openDialog(user);

    // Act
    fireEvent.change(within(dialog).getByDisplayValue('support'), { target: { value: 'sales' } });
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await within(dialog).findByText('Failed to update tags')).toBeVisible();
    expect(within(dialog).getByDisplayValue('sales')).toBeVisible();
  });
});
