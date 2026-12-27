import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { createRestApiDetail } from '../apigateway-test-data';

const restApi = createRestApiDetail({ description: 'Pet store' });
const PAGE_PATH = `/apigateway/apis/rest/${restApi.id}/settings`;
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;

describe('RestApiSettingsPage', () => {
  it('should show the API details with API settings active in the side navigation', async () => {
    // Arrange
    mockApi({
      [API_PATH]: { body: { restApi } },
      [`${API_PATH}/tags`]: { body: { tags: {} } },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'pets-api' })).toBeVisible();
    const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    expect(await sideNavigation.findByRole('link', { name: 'API settings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText('API endpoint type').parentElement).toHaveTextContent('Regional');
    expect(screen.getByText('API status').parentElement).toHaveTextContent('Available');
    expect(screen.getByText('API key source').parentElement).toHaveTextContent('Header');
    expect(await screen.findByText('This API has no tags.')).toBeInTheDocument();
    expect(document.title).toBe(
      `API settings | ${restApi.name} (${restApi.id}) | API Gateway | us-east-1`,
    );
  });

  it('should add a tag through Manage tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API_PATH]: { body: { restApi } },
      [`${API_PATH}/tags`]: { body: { tags: { env: 'dev' } } },
      [`PUT ${API_PATH}/tags`]: { status: 204 },
    });
    renderApp(PAGE_PATH);
    expect(await screen.findByText('env')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    const keyInputs = within(dialog).getAllByPlaceholderText('Enter key');
    await user.type(keyInputs[1]!, 'team');
    await user.type(within(dialog).getAllByPlaceholderText('Enter value')[1]!, 'core');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the tags of ${restApi.name}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/tags`)).toEqual([
      { tags: { env: 'dev', team: 'core' }, loaded: { env: 'dev' } },
    ]);
  });

  it('should show the emulator error when the tags cannot be saved', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [API_PATH]: { body: { restApi } },
      [`${API_PATH}/tags`]: { body: { tags: {} } },
      [`PUT ${API_PATH}/tags`]: {
        status: 400,
        body: errorBody('BadRequestException', 'Invalid tag key'),
      },
    });
    renderApp(PAGE_PATH);
    expect(await screen.findByText('This API has no tags.')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    await user.type(within(dialog).getByPlaceholderText('Enter key'), 'team');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await expectErrorInDialog('Manage tags', {
      header: 'Failed to update tags',
      message: 'Invalid tag key',
    });
  });
});
