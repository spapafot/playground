import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../../../test/test-utils';
import { createLogGroupDetail, LAMBDA_GROUP_NAME, logsApiUrls } from '../../logs-test-data';
import { createSettingsDetail, logSettingsApiUrls as urls } from './log-settings-test-data';

const GROUP_PATH = `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`;
const TRANSFORMER_URL = urls.transformer(LAMBDA_GROUP_NAME);

function mockGroup(extra: Record<string, MockApiResponse> = {}) {
  return mockApi({
    [`GET ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: {
      body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME) },
    },
    [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: { body: { logStreams: [], nextToken: null } },
    [urls.settings(LAMBDA_GROUP_NAME)]: {
      body: { settings: createSettingsDetail(LAMBDA_GROUP_NAME) },
    },
    ...extra,
  });
}

describe('transformer form', () => {
  it('should build a transformer from processor forms', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`GET ${TRANSFORMER_URL}`]: { body: { transformer: null } },
      [`PUT ${TRANSFORMER_URL}`]: { status: 204 },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=transformer`);
    await user.click(await screen.findByRole('button', { name: 'Create transformer' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add processor' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getByText('Enter Key.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Key 1 of processor 2' }), 'env');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Value 1 of processor 2' }),
      'prod',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`The transformer of ${LAMBDA_GROUP_NAME} was saved.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TRANSFORMER_URL)).toEqual([
      {
        processors: [{ parseJSON: {} }, { addKeys: { entries: [{ key: 'env', value: 'prod' }] } }],
        loaded: null,
      },
    ]);
  });

  it('should name every entry column, so Cloudscape does not warn and checkboxes have a name', async () => {
    // Arrange
    const user = userEvent.setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockGroup({ [`GET ${TRANSFORMER_URL}`]: { body: { transformer: null } } });

    // Act
    renderApp(`${GROUP_PATH}?tab=transformer`);
    await user.click(await screen.findByRole('button', { name: 'Create transformer' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add processor' }));

    // Assert
    expect(within(dialog).getByRole('checkbox', { name: /Overwrite if exists/ })).not.toBeChecked();
    const cloudscapeWarnings = warn.mock.calls.filter(([message]) =>
      String(message).includes('[AwsUi]'),
    );
    expect(cloudscapeWarnings).toEqual([]);
    warn.mockRestore();
  });

  it('should open a transformer the form cannot show as JSON', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({
      [`GET ${TRANSFORMER_URL}`]: {
        body: {
          transformer: {
            processors: [{ parseVPC: {} }],
            creationTime: null,
            lastModifiedTime: null,
          },
        },
      },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=transformer`);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');

    // Assert
    expect(within(dialog).getByLabelText('Processors')).toHaveValue(
      JSON.stringify([{ parseVPC: {} }], null, 2),
    );
    expect(within(dialog).getByText(/Edit other processors as JSON/)).toBeInTheDocument();
  });

  it('should clear a failed test when the processors change', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The event is not valid JSON.';
    mockGroup({
      [`GET ${TRANSFORMER_URL}`]: { body: { transformer: null } },
      'POST /api/cloudwatch/transformers/test': {
        status: 400,
        body: errorBody('InvalidParameterException', message),
      },
    });
    renderApp(`${GROUP_PATH}?tab=transformer`);
    await user.click(await screen.findByRole('button', { name: 'Create transformer' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Test log event messages'), 'plain text');
    await user.click(within(dialog).getByRole('button', { name: 'Test transformer' }));
    expect(await within(dialog).findByText(message)).toBeInTheDocument();

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add processor' }));

    // Assert
    expect(within(dialog).queryByText(message)).not.toBeInTheDocument();
  });
});
