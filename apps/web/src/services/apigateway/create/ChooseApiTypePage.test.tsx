import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';

const CREATE_API_PATH = '/apigateway/apis/create';

describe('ChooseApiTypePage', () => {
  it('should offer only the API types the emulator serves', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(CREATE_API_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Choose an API type' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'HTTP API' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'REST API' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'WebSocket API' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Import' })).not.toBeInTheDocument();
    expect(screen.getByText('Lambda, HTTP backends')).toBeInTheDocument();
  });

  it('should open the HTTP API wizard from the HTTP API card', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/lambda/functions': { body: { functions: [] } } });
    renderApp(CREATE_API_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Build HTTP API' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'API details' })).toBeInTheDocument();
  });

  it('should open the Create REST API form from the REST API card', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp(CREATE_API_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Build REST API' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /Create REST API/ }),
    ).toBeInTheDocument();
  });
});
