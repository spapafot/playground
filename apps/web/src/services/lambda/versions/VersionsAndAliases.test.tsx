import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createFunctionAlias,
  createFunctionDetail,
  createFunctionVersion,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';

const FUNCTION_NAME = 'orders-api';
const BASE_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const detail = createFunctionDetail(FUNCTION_NAME);
const weightedAlias = createFunctionAlias(FUNCTION_NAME, 'live', {
  functionVersion: '1',
  additionalVersionWeights: { '2': 10 },
  description: 'Production',
});

function versionRoutes() {
  return {
    ...functionPageRoutes(detail),
    [functionApiUrl(FUNCTION_NAME, '/versions')]: {
      body: {
        versions: [
          createFunctionVersion(FUNCTION_NAME, '1', { description: 'first' }),
          createFunctionVersion(FUNCTION_NAME, '2'),
        ],
      },
    },
    [functionApiUrl(FUNCTION_NAME, '/aliases')]: { body: { aliases: [weightedAlias] } },
  };
}

describe('VersionsTab', () => {
  it('should list versions newest first with the aliases that point at them', async () => {
    // Arrange
    mockApi(versionRoutes());

    // Act
    renderApp(`${BASE_PATH}?tab=versions`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Versions' });
    await within(table).findByText('first');
    const versionLinks = within(table)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(versionLinks).toEqual(['2', '1']);
    expect(within(table).getAllByText('live')).toHaveLength(2);
  });

  it('should show the emulator message when an alias still points at the version', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...versionRoutes(),
      [`DELETE ${functionApiUrl(FUNCTION_NAME, '/versions/1')}`]: {
        status: 409,
        body: errorBody(
          'ResourceConflictException',
          'Unable to delete version because the following aliases reference it: [live]',
        ),
      },
    });
    renderApp(`${BASE_PATH}?tab=versions`);
    await user.click(await screen.findByRole('radio', { name: 'Select version 1' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete version' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(/following aliases reference it/)).toBeVisible();
  });

  it('should delete the selected version after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    let versions = [
      createFunctionVersion(FUNCTION_NAME, '1'),
      createFunctionVersion(FUNCTION_NAME, '2'),
    ];
    mockApi({
      ...versionRoutes(),
      [functionApiUrl(FUNCTION_NAME, '/versions')]: () => ({ body: { versions } }),
      [`DELETE ${functionApiUrl(FUNCTION_NAME, '/versions/2')}`]: () => {
        versions = versions.slice(0, 1);
        return { status: 204 };
      },
    });
    renderApp(`${BASE_PATH}?tab=versions`);
    await user.click(await screen.findByRole('radio', { name: 'Select version 2' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete version' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Version 2 of function ${FUNCTION_NAME} deleted successfully.`),
    ).toBeVisible();
    expect(screen.queryByRole('radio', { name: 'Select version 2' })).not.toBeInTheDocument();
  });

  it('should show the empty state without versions', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/versions')]: { body: { versions: [] } },
      [functionApiUrl(FUNCTION_NAME, '/aliases')]: { body: { aliases: [] } },
    });

    // Act
    renderApp(`${BASE_PATH}?tab=versions`);

    // Assert
    expect(await screen.findByText('No versions')).toBeInTheDocument();
    expect(screen.getByText('This function does not have any published versions.')).toBeVisible();
  });
});

describe('AliasesTab', () => {
  it('should show the weighted versions of each alias', async () => {
    // Arrange
    mockApi(versionRoutes());

    // Act
    renderApp(`${BASE_PATH}?tab=aliases`);

    // Assert
    expect(await screen.findByRole('link', { name: 'live' })).toHaveAttribute(
      'href',
      `${BASE_PATH}/aliases/live`,
    );
    expect(screen.getByText('1: 90%, 2: 10%')).toBeInTheDocument();
    expect(screen.getByText('Production')).toBeInTheDocument();
  });

  it('should delete the selected alias and keep the success message', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      ...versionRoutes(),
      // The list answers without the alias once it is deleted, as the API does
      [functionApiUrl(FUNCTION_NAME, '/aliases')]: () => ({
        body: { aliases: isDeleted ? [] : [weightedAlias] },
      }),
      [`DELETE ${functionApiUrl(FUNCTION_NAME, '/aliases/live')}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(`${BASE_PATH}?tab=aliases`);
    await user.click(await screen.findByRole('radio', { name: 'Select live' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Alias live deleted successfully.')).toBeVisible();
    expect(await screen.findByText('No aliases')).toBeInTheDocument();
  });

  it('should show the empty state without aliases', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/aliases')]: { body: { aliases: [] } },
    });

    // Act
    renderApp(`${BASE_PATH}?tab=aliases`);

    // Assert
    expect(await screen.findByText('No aliases')).toBeInTheDocument();
  });
});

describe('EditAliasPage', () => {
  const ALIAS_URL = functionApiUrl(FUNCTION_NAME, '/aliases/live');

  it('should send only the new description, not the version and the weights', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...versionRoutes(),
      [ALIAS_URL]: { body: { alias: weightedAlias } },
      [`PATCH ${ALIAS_URL}`]: { body: { alias: weightedAlias } },
    });
    renderApp(`${BASE_PATH}/aliases/live/edit`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Description' }), ' alias');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated alias live.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', ALIAS_URL)).toEqual([
      { description: 'Production alias' },
    ]);
  });

  it('should send a removed additional version as null', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...versionRoutes(),
      [ALIAS_URL]: { body: { alias: weightedAlias } },
      [`PATCH ${ALIAS_URL}`]: { body: { alias: weightedAlias } },
    });
    renderApp(`${BASE_PATH}/aliases/live/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Additional version/ }));
    await user.click(await screen.findByRole('option', { name: 'None' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('Successfully updated alias live.');
    const { additionalVersionWeights } = weightedAlias;
    expect(getRequestBodies(fetchMock, 'PATCH', ALIAS_URL)).toEqual([
      { additionalVersion: null, loaded: { additionalVersionWeights } },
    ]);
  });
});

describe('AliasDetailPage', () => {
  it('should show the alias configuration and delete it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...versionRoutes(),
      [functionApiUrl(FUNCTION_NAME, '/aliases/live')]: { body: { alias: weightedAlias } },
      [`DELETE ${functionApiUrl(FUNCTION_NAME, '/aliases/live')}`]: { status: 204 },
    });
    renderApp(`${BASE_PATH}/aliases/live`);
    expect(await screen.findByText(weightedAlias.aliasArn)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1' })).toHaveAttribute(
      'href',
      `${BASE_PATH}/versions/1`,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Alias live deleted successfully.')).toBeVisible();
  });

  it('should show the not-found state for a missing alias', async () => {
    // Arrange
    mockApi({
      [functionApiUrl(FUNCTION_NAME, '/aliases/gone')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Cannot find alias'),
      },
    });

    // Act
    renderApp(`${BASE_PATH}/aliases/gone`);

    // Assert
    expect(await screen.findByText('Alias not found')).toBeInTheDocument();
  });
});
