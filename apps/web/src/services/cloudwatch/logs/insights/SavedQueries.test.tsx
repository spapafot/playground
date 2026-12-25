import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { createLogGroupSummary, LAMBDA_GROUP_NAME, logsApiUrls } from '../logs-test-data';
import { DEFAULT_QUERY } from './insights-model';
import { type SavedQuery, savedQueriesUrl, savedQueryUrl } from './saved-queries-api';

const PAGE_PATH = '/cloudwatch/logs-insights';
const SAVED_ID = '00000000-0000-4000-8000-000000000002';

const savedQuery: SavedQuery = {
  id: SAVED_ID,
  name: 'team/errors',
  queryString: 'fields @timestamp, @message\n| filter @message like /ERROR/',
  logGroupNames: [LAMBDA_GROUP_NAME],
  lastModified: '2026-12-18T10:00:00.000Z',
};

function pageRoutes(extraRoutes = {}) {
  return {
    [logsApiUrls.logGroups]: { body: { logGroups: [createLogGroupSummary(LAMBDA_GROUP_NAME)] } },
    [savedQueriesUrl]: { body: { queryDefinitions: [savedQuery] } },
    ...extraRoutes,
  };
}

async function openSaveDialog(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText(/Welcome to Log Analytics/);
  await user.click(screen.getByRole('button', { name: 'Save' }));
  return within(await screen.findByRole('dialog', { name: 'Save query' }));
}

async function openSavedQuery(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await screen.findByText(/Welcome to Log Analytics/);
  await user.click(screen.getByRole('button', { name: 'Saved queries' }));
  const list = within(await screen.findByRole('dialog', { name: 'Saved queries' }));
  await user.click(await list.findByRole('radio', { name: 'team/errors' }));
  await user.click(list.getByRole('button', { name: 'Open in editor' }));
}

describe('Saved queries', () => {
  it('should save the query in a folder with the log group filter', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes({
        [`POST ${savedQueriesUrl}`]: { status: 201, body: { queryDefinition: savedQuery } },
      }),
    );
    renderApp(`${PAGE_PATH}?logGroup=${encodeURIComponent(LAMBDA_GROUP_NAME)}`);
    const dialog = await openSaveDialog(user);

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Query name' }), 'errors');
    await user.type(dialog.getByRole('textbox', { name: /Folder/ }), ' team / ');
    await user.click(dialog.getByRole('button', { name: 'Save query' }));

    // Assert
    expect(await screen.findByText('Query team/errors was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', savedQueriesUrl)).toEqual([
      { name: 'team/errors', queryString: DEFAULT_QUERY, logGroupNames: [LAMBDA_GROUP_NAME] },
    ]);
    expect(screen.getByRole('button', { name: 'team/errors' })).toBeInTheDocument();
  });

  it('should show a taken name on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'A saved query named errors already exists.';
    mockApi(
      pageRoutes({
        [`POST ${savedQueriesUrl}`]: {
          status: 409,
          body: errorBody('ResourceAlreadyExistsException', message),
        },
      }),
    );
    renderApp(PAGE_PATH);
    const dialog = await openSaveDialog(user);

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Query name' }), 'errors');
    await user.click(dialog.getByRole('button', { name: 'Save query' }));

    // Assert
    expect(await dialog.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Save query' })).toBeInTheDocument();
  });

  it('should refuse a name with a slash before sending', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    const dialog = await openSaveDialog(user);

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Query name' }), 'team/errors');
    await user.click(dialog.getByRole('button', { name: 'Save query' }));

    // Assert
    expect(dialog.getByText('Enter the folder in the Folder field.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', savedQueriesUrl)).toEqual([]);
  });

  it('should open a saved query in the tab and update it on the next save', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes({ [`PUT ${savedQueryUrl(SAVED_ID)}`]: { status: 204 } }));
    renderApp(PAGE_PATH);
    await openSavedQuery(user);

    // Act
    fireEvent.change(screen.getByLabelText('Query'), { target: { value: 'fields @message' } });
    const dialog = await openSaveDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Save query' }));

    // Assert
    await screen.findByText('Query team/errors was saved.');
    expect(screen.getByRole('button', { name: 'team/errors' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', savedQueryUrl(SAVED_ID))).toEqual([
      {
        name: 'team/errors',
        queryString: 'fields @message',
        logGroupNames: [LAMBDA_GROUP_NAME],
        loaded: {
          name: 'team/errors',
          queryString: savedQuery.queryString,
          logGroupNames: [LAMBDA_GROUP_NAME],
        },
      },
    ]);
  });

  it('should show a change made elsewhere and save over it on purpose', async () => {
    // Arrange: somebody else changed the text, the name and the log groups
    const user = userEvent.setup();
    const changed = {
      ...savedQuery,
      name: 'team/failures',
      queryString: 'fields @logStream',
      logGroupNames: [],
    };
    const fetchMock = mockApi(
      pageRoutes(
        changedElsewhere({
          read: savedQueriesUrl,
          save: `PUT ${savedQueryUrl(SAVED_ID)}`,
          before: { queryDefinitions: [savedQuery] },
          after: { queryDefinitions: [changed] },
        }),
      ),
    );
    renderApp(PAGE_PATH);
    await openSavedQuery(user);
    fireEvent.change(screen.getByLabelText('Query'), { target: { value: 'fields @message' } });
    const dialog = await openSaveDialog(user);

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save query' }));
    expect(await dialog.findByText('The query changed since you opened this page')).toBeVisible();
    expect(dialog.getByRole('textbox', { name: 'Query name' })).toHaveValue('failures');
    await user.click(dialog.getByRole('button', { name: 'Save query' }));

    // Assert
    await screen.findByText('Query team/failures was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', savedQueryUrl(SAVED_ID))[1]).toEqual({
      name: 'team/failures',
      queryString: 'fields @message',
      logGroupNames: [],
      loaded: { name: 'team/failures', queryString: 'fields @logStream', logGroupNames: [] },
    });
  });

  it('should send nothing when the opened query did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes({ [`PUT ${savedQueryUrl(SAVED_ID)}`]: { status: 204 } }));
    renderApp(PAGE_PATH);
    await openSavedQuery(user);

    // Act
    const dialog = await openSaveDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Save query' }));

    // Assert
    expect(screen.queryByRole('dialog', { name: 'Save query' })).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', savedQueryUrl(SAVED_ID))).toEqual([]);
  });

  it('should show a refused save in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      pageRoutes({
        [`PUT ${savedQueryUrl(SAVED_ID)}`]: {
          status: 404,
          body: errorBody('NOT_FOUND', 'The saved query does not exist.'),
        },
      }),
    );
    renderApp(PAGE_PATH);
    await openSavedQuery(user);
    fireEvent.change(screen.getByLabelText('Query'), { target: { value: 'fields @message' } });

    // Act
    const dialog = await openSaveDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Save query' }));

    // Assert
    expect(await dialog.findByRole('alert')).toHaveTextContent('The saved query does not exist.');
  });

  it('should delete a saved query after typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes({ [`DELETE ${savedQueryUrl(SAVED_ID)}`]: { status: 204 } }),
    );
    renderApp(PAGE_PATH);
    await screen.findByText(/Welcome to Log Analytics/);
    await user.click(screen.getByRole('button', { name: 'Saved queries' }));
    const list = within(await screen.findByRole('dialog', { name: 'Saved queries' }));
    await user.click(await list.findByRole('radio', { name: 'team/errors' }));

    // Act
    await user.click(list.getByRole('button', { name: 'Delete' }));
    const confirm = within(await screen.findByRole('dialog', { name: 'Delete saved query' }));
    await user.type(confirm.getByRole('textbox'), 'delete');
    await user.click(confirm.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Saved query team/errors was deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', savedQueryUrl(SAVED_ID))).toHaveLength(1);
  });
});
