import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { createLogGroupDetail, logsApiUrls } from '../logs-test-data';

const CREATE_PATH = '/cloudwatch/log-groups/create';
const GROUP_NAME = '/lc-logs/orders';

describe('CreateLogGroupPage', () => {
  it('should show the console fields with their defaults', async () => {
    mockApi({});

    renderApp(CREATE_PATH);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create log group' }),
    ).toBeVisible();
    expect(screen.getByPlaceholderText('Enter log group name')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retention setting/ })).toHaveTextContent(
      'Never expire',
    );
    expect(screen.getByRole('button', { name: /^Log class/ })).toHaveTextContent('Standard');
    expect(screen.getByRole('checkbox', { name: /Deletion protection/ })).not.toBeChecked();
    expect(screen.getByText('No tags are associated with this log group.')).toBeInTheDocument();
  });

  it('should create the group with the chosen settings and open its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${logsApiUrls.logGroups}`]: { status: 201, body: { name: GROUP_NAME } },
      [logsApiUrls.logGroup(GROUP_NAME)]: { body: { logGroup: createLogGroupDetail(GROUP_NAME) } },
      [logsApiUrls.logStreams(GROUP_NAME)]: { body: { logStreams: [], nextToken: null } },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.type(await screen.findByPlaceholderText('Enter log group name'), GROUP_NAME);
    await user.click(screen.getByRole('button', { name: /Retention setting/ }));
    await user.click(await screen.findByRole('option', { name: '1 month' }));
    await user.click(screen.getByRole('button', { name: /^Log class/ }));
    await user.click(await screen.findByRole('option', { name: 'Essentials' }));
    await user.click(screen.getByRole('checkbox', { name: /Deletion protection/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText(`Log group ${GROUP_NAME} created successfully.`),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: GROUP_NAME })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', logsApiUrls.logGroups)).toEqual([
      {
        name: GROUP_NAME,
        retentionInDays: 30,
        logGroupClass: 'INFREQUENT_ACCESS',
        deletionProtection: true,
      },
    ]);
  });

  it('should explain a missing name without calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Enter a log group name.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', logsApiUrls.logGroups)).toHaveLength(0);
  });

  it('should show a name that is taken under the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${logsApiUrls.logGroups}`]: {
        status: 409,
        body: errorBody('ResourceAlreadyExistsException', 'The specified log group already exists'),
      },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.type(await screen.findByPlaceholderText('Enter log group name'), GROUP_NAME);
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('The specified log group already exists')).toBeInTheDocument();
  });
});
