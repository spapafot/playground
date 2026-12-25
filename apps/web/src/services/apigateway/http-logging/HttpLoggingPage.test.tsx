import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createHttpApiDetail, createHttpStage } from '../apigateway-test-data';
import type { HttpStage } from '../apigateway-types';
import { ACCESS_LOG_FORMATS, logGroupArn } from './access-log-model';

const api = createHttpApiDetail();
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
const ACCESS_LOG_API_PATH = `${API_PATH}/stages/%24default/access-log`;
const PAGE = `/apigateway/apis/http/${api.id}/logging`;
const LOG_GROUP = 'orders-access';
const loggedStage = createHttpStage({
  accessLog: { destinationArn: logGroupArn(LOG_GROUP), format: '$context.requestId' },
});

function mockLoggingApi(stages: HttpStage[]) {
  return mockApi({
    [API_PATH]: { body: { api } },
    [`${API_PATH}/stages`]: { body: { stages } },
    [`PUT ${ACCESS_LOG_API_PATH}`]: { body: { stage: loggedStage } },
    [`DELETE ${ACCESS_LOG_API_PATH}`]: { body: { stage: createHttpStage() } },
    '/api/cloudwatch/log-groups': { body: { logGroups: [{ name: LOG_GROUP }] } },
  });
}

describe('HttpLoggingPage', () => {
  it('should show the access log destination as a link to its log group', async () => {
    // Arrange
    mockLoggingApi([loggedStage]);

    // Act
    renderApp(PAGE);

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Logging for $default stage' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: LOG_GROUP })).toHaveAttribute(
      'href',
      `/cloudwatch/log-groups/${LOG_GROUP}`,
    );
    expect(screen.getByText('On')).toBeInTheDocument();
  });

  it('should turn on access logging with a log group name and the JSON format', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockLoggingApi([createHttpStage()]);
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Edit access logging' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Turn on/ }));
    await user.type(dialog.getByRole('combobox', { name: /Log destination/ }), LOG_GROUP);
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the access logging of stage $default.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ACCESS_LOG_API_PATH)).toEqual([
      { destinationArn: logGroupArn(LOG_GROUP), format: ACCESS_LOG_FORMATS.JSON, loaded: null },
    ]);
  });

  it('should keep the typed settings after a change made elsewhere, then save over it', async () => {
    // Arrange
    const user = userEvent.setup();
    const elsewhere = { destinationArn: logGroupArn('elsewhere'), format: '$context.requestId' };
    const fetchMock = mockApi({
      [API_PATH]: { body: { api } },
      ...changedElsewhere({
        read: `${API_PATH}/stages`,
        save: `PUT ${ACCESS_LOG_API_PATH}`,
        before: { stages: [loggedStage] },
        after: { stages: [{ ...loggedStage, accessLog: elsewhere }] },
        saved: { body: { stage: loggedStage } },
      }),
      '/api/cloudwatch/log-groups': { body: { logGroups: [{ name: LOG_GROUP }] } },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Edit access logging' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit access logging' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Use the CSV format' }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(
      await dialog.findByText(
        /It now writes to .*:elsewhere.*, with the format \$context\.requestId\./,
      ),
    ).toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: 'Log format' })).toHaveValue(ACCESS_LOG_FORMATS.CSV);
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the access logging of stage $default.'),
    ).toBeInTheDocument();
    const saved = { destinationArn: logGroupArn(LOG_GROUP), format: ACCESS_LOG_FORMATS.CSV };
    expect(getRequestBodies(fetchMock, 'PUT', ACCESS_LOG_API_PATH)).toEqual([
      { ...saved, loaded: loggedStage.accessLog },
      { ...saved, loaded: elsewhere },
    ]);
  });

  it('should refuse a format without the request ID', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockLoggingApi([loggedStage]);
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Edit access logging' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    fireEvent.change(dialog.getByRole('textbox', { name: /Log format/ }), {
      target: { value: '$context.status' },
    });
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await dialog.findByText(
        'The format must include $context.requestId or $context.extendedRequestId.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ACCESS_LOG_API_PATH)).toHaveLength(0);
  });

  it('should stop access logging when it is turned off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockLoggingApi([loggedStage]);
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Edit access logging' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Turn on/ }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('Successfully updated the access logging of stage $default.');
    expect(getRequestBodies(fetchMock, 'DELETE', ACCESS_LOG_API_PATH)).toHaveLength(1);
  });

  it('should say when the chosen stage does not exist', async () => {
    // Arrange
    mockLoggingApi([loggedStage]);

    // Act
    renderApp(`${PAGE}?stage=missing`);

    // Assert
    expect(await screen.findByText('Stage not found')).toBeInTheDocument();
  });
});
