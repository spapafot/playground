import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createFunctionAlias,
  createFunctionDetail,
  createFunctionVersion,
  functionApiUrl,
} from '../lambda-test-data';

const FUNCTION_NAME = 'my-function';
const CREATE_ALIAS_PATH = `/lambda/functions/${FUNCTION_NAME}/create/alias`;
const ALIASES_URL = functionApiUrl(FUNCTION_NAME, '/aliases');

function mockFunctionWithVersions(versions = ['1', '2']) {
  return mockApi({
    [functionApiUrl(FUNCTION_NAME)]: { body: { function: createFunctionDetail(FUNCTION_NAME) } },
    [functionApiUrl(FUNCTION_NAME, '/versions')]: {
      body: { versions: versions.map((version) => createFunctionVersion(FUNCTION_NAME, version)) },
    },
    [`POST ${ALIASES_URL}`]: {
      status: 201,
      body: { alias: createFunctionAlias(FUNCTION_NAME, 'live') },
    },
    [`${ALIASES_URL}/live`]: { body: { alias: createFunctionAlias(FUNCTION_NAME, 'live') } },
  });
}

async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  select: RegExp,
  option: string,
) {
  await user.click(screen.getByRole('button', { name: select }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('CreateAliasPage', () => {
  it('should send the alias name, version and description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFunctionWithVersions();
    renderApp(CREATE_ALIAS_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Create alias' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'live');
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'Production traffic');
    await chooseOption(user, /^Version/, '1');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'live' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ALIASES_URL)).toEqual([
      { name: 'live', functionVersion: '1', description: 'Production traffic' },
    ]);
  });

  it('should send the additional version and its weight for a weighted alias', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFunctionWithVersions();
    renderApp(CREATE_ALIAS_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Create alias' });
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'live');
    await chooseOption(user, /^Version/, '1');

    // Act
    await user.click(screen.getByRole('button', { name: /Weighted alias/ }));
    await chooseOption(user, /^Additional version/, '2');
    await user.type(screen.getByRole('spinbutton', { name: 'Weight' }), '10');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: 'live' });
    expect(getRequestBodies(fetchMock, 'POST', ALIASES_URL)).toEqual([
      { name: 'live', functionVersion: '1', additionalVersion: { version: '2', weight: 10 } },
    ]);
  });

  it('should refuse a name made only of digits', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFunctionWithVersions();
    renderApp(CREATE_ALIAS_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Create alias' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), '123');
    await chooseOption(user, /^Version/, '$LATEST');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/cannot be only digits/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ALIASES_URL)).toEqual([]);
  });

  it('should show the error flash when the alias already exists', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [functionApiUrl(FUNCTION_NAME)]: { body: { function: createFunctionDetail(FUNCTION_NAME) } },
      [functionApiUrl(FUNCTION_NAME, '/versions')]: { body: { versions: [] } },
      [`POST ${ALIASES_URL}`]: {
        status: 409,
        body: errorBody('ResourceConflictException', 'Alias already exists'),
      },
    });
    renderApp(CREATE_ALIAS_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Create alias' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'live');
    await chooseOption(user, /^Version/, '$LATEST');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Alias already exists')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Create alias' })).toBeInTheDocument();
  });

  it('should show the not-found state when the function does not exist', async () => {
    // Arrange
    mockApi({
      [functionApiUrl(FUNCTION_NAME)]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Function not found'),
      },
    });

    // Act
    renderApp(CREATE_ALIAS_PATH);

    // Assert
    expect(await screen.findByText('Function not found')).toBeInTheDocument();
  });
});
