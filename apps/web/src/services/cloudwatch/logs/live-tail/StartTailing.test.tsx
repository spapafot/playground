import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import {
  createLogGroupDetail,
  createLogGroupSummary,
  createLogStream,
  LAMBDA_GROUP_NAME,
  LAMBDA_STREAM_NAME,
  logsApiUrls,
} from '../logs-test-data';

const LIVE_TAIL_PATH = '/cloudwatch/logs-insights/live-tail';

describe('Start tailing', () => {
  it('should link the log group page to live tail of the group', async () => {
    // Arrange
    mockApi({
      [logsApiUrls.logGroup(LAMBDA_GROUP_NAME)]: {
        body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME) },
      },
      [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: {
        body: { logStreams: [createLogStream(LAMBDA_STREAM_NAME)], nextToken: null },
      },
    });

    // Act
    renderApp(`/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`);

    // Assert
    expect(await screen.findByRole('link', { name: 'Start tailing' })).toHaveAttribute(
      'href',
      `${LIVE_TAIL_PATH}?logGroup=${encodeURIComponent(LAMBDA_GROUP_NAME)}`,
    );
  });

  it('should open live tail of the selected log groups from the list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [logsApiUrls.logGroups]: {
        body: { logGroups: [createLogGroupSummary(LAMBDA_GROUP_NAME)] },
      },
      [logsApiUrls.logGroup(LAMBDA_GROUP_NAME)]: {
        body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME) },
      },
    });
    renderApp('/cloudwatch/log-groups');
    const startTailing = await screen.findByRole('button', { name: 'Start tailing' });
    expect(startTailing).toBeDisabled();

    // Act
    await user.click(
      await screen.findByRole('checkbox', { name: `${LAMBDA_GROUP_NAME} is not selected` }),
    );
    await user.click(startTailing);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Live tail' })).toBeVisible();
    expect(await screen.findByText(LAMBDA_GROUP_NAME)).toBeInTheDocument();
  });
});
