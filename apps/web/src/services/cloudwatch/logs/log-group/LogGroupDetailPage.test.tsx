import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { formatDateTime } from '../../../../utils/format';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import {
  createLogGroupDetail,
  createLogStream,
  LAMBDA_GROUP_NAME,
  LAMBDA_STREAM_NAME,
  logsApiUrls,
} from '../logs-test-data';
import type { LogGroupDetail } from '../logs-types';

const DETAIL_PATH = `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`;

const lambdaGroup = createLogGroupDetail(LAMBDA_GROUP_NAME, {
  retentionInDays: 14,
  storedBytes: 133_878,
  tags: { team: 'orders' },
});

function mockGroupApi(
  logGroup: LogGroupDetail = lambdaGroup,
  extraRoutes: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [`GET ${logsApiUrls.logGroup(logGroup.name)}`]: { body: { logGroup } },
    [logsApiUrls.logStreams(logGroup.name)]: {
      body: { logStreams: [createLogStream(LAMBDA_STREAM_NAME)], nextToken: null },
    },
    ...extraRoutes,
  });
}

describe('LogGroupDetailPage', () => {
  describe('when the log group exists', () => {
    it('should show the log group details under its decoded name', async () => {
      // Arrange
      mockGroupApi();

      // Act
      renderApp(DETAIL_PATH);

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: LAMBDA_GROUP_NAME }),
      ).toBeVisible();
      expect(await screen.findByText('130.74 KB')).toBeInTheDocument();
      expect(screen.getByText('2 weeks')).toBeInTheDocument();
      expect(screen.getByText(lambdaGroup.arn)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Copy ARN' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Log streams' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Tags' })).toBeInTheDocument();
    });

    it('should link "View in Logs Insights" to Log Analytics with this log group', async () => {
      // Arrange
      mockGroupApi();

      // Act
      renderApp(DETAIL_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'View in Logs Insights' })).toHaveAttribute(
        'href',
        `/cloudwatch/logs-insights?logGroup=${encodeURIComponent(LAMBDA_GROUP_NAME)}`,
      );
    });

    it('should link each stream to its events page with the names encoded', async () => {
      // Arrange
      mockGroupApi();

      // Act
      renderApp(DETAIL_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: LAMBDA_STREAM_NAME })).toHaveAttribute(
        'href',
        `${DETAIL_PATH}/streams/${encodeURIComponent(LAMBDA_STREAM_NAME)}`,
      );
      // The log group page's one date format, as its other dates use
      expect(screen.getByText(formatDateTime('2026-11-14T10:05:09.000Z'))).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /Log streams/ })).toHaveTextContent(
        '(1)',
      );
    });

    it('should load the next page of streams from "Load more."', async () => {
      // Arrange
      const user = userEvent.setup();
      mockGroupApi(lambdaGroup, {
        [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: {
          body: { logStreams: [createLogStream('first')], nextToken: 'page-2' },
        },
        [logsApiUrls.logStreams(LAMBDA_GROUP_NAME, { nextToken: 'page-2' })]: {
          body: { logStreams: [createLogStream('second')], nextToken: null },
        },
      });
      renderApp(DETAIL_PATH);
      expect(await screen.findByRole('link', { name: 'first' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /Log streams/ })).toHaveTextContent(
        '(1+)',
      );

      // Act
      await user.click(screen.getByRole('link', { name: 'Load more log streams' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'second' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Load more log streams' })).not.toBeInTheDocument();
    });

    it('should run a prefix search on the server when Enter is pressed and more streams exist', async () => {
      // Arrange
      const user = userEvent.setup();
      const prefixUrl = logsApiUrls.logStreams(LAMBDA_GROUP_NAME, { prefix: 'sec' });
      const fetchMock = mockGroupApi(lambdaGroup, {
        [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: {
          body: { logStreams: [createLogStream('first')], nextToken: 'page-2' },
        },
        [prefixUrl]: { body: { logStreams: [createLogStream('second')], nextToken: null } },
      });
      renderApp(DETAIL_PATH);
      await screen.findByRole('link', { name: 'first' });

      // Act
      await user.type(
        screen.getByRole('searchbox', { name: 'Filter log streams or try prefix search' }),
        'sec{Enter}',
      );

      // Assert
      expect(await screen.findByRole('link', { name: 'second' })).toBeInTheDocument();
      expect(fetchMock.mock.calls.some(([url]) => String(url) === prefixUrl)).toBe(true);
    });

    it('should create a log stream from the dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockGroupApi(lambdaGroup, {
        [`POST ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/streams`]: {
          status: 201,
          body: { name: 'manual' },
        },
      });
      renderApp(DETAIL_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create log stream' }));
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByRole('textbox', { name: 'Log stream name' }), 'manual');
      await user.click(within(dialog).getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText('Log stream manual created successfully.')).toBeVisible();
      expect(
        getRequestBodies(fetchMock, 'POST', `${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/streams`),
      ).toEqual([{ name: 'manual' }]);
    });

    it('should keep the typed stream name when the stream cannot be created', async () => {
      // Arrange
      const user = userEvent.setup();
      mockGroupApi(lambdaGroup, {
        [`POST ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/streams`]: {
          status: 500,
          body: errorBody('ServiceUnavailableException', 'Try again later.'),
        },
      });
      renderApp(DETAIL_PATH);
      await user.click(await screen.findByRole('button', { name: 'Create log stream' }));
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByRole('textbox', { name: 'Log stream name' }), 'manual');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Create' }));

      // Assert
      await expectErrorInDialog('Create log stream', {
        header: 'Failed to create log stream',
        message: 'Try again later.',
      });
      expect(within(dialog).getByRole('textbox', { name: 'Log stream name' })).toHaveValue(
        'manual',
      );
    });

    it('should delete the group and open the list without asking for the group again', async () => {
      // Arrange
      const user = userEvent.setup();
      const groupUrl = logsApiUrls.logGroup(LAMBDA_GROUP_NAME);
      const fetchMock = mockGroupApi(lambdaGroup, {
        [`DELETE ${groupUrl}`]: { status: 204 },
        [logsApiUrls.logGroups]: { body: { logGroups: [] } },
      });
      renderApp(DETAIL_PATH);
      await user.click(await screen.findByRole('button', { name: 'Actions' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Delete log group' }));

      // Act
      const dialog = screen.getByRole('dialog', { name: 'Delete log group' });
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText(`Log group ${LAMBDA_GROUP_NAME} deleted successfully.`),
      ).toBeVisible();
      expect(await screen.findByRole('heading', { name: /^Log groups/ })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'GET', groupUrl)).toHaveLength(1);
    });

    it('should delete the selected streams after confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const streamUrl = `${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/streams/${encodeURIComponent(
        LAMBDA_STREAM_NAME,
      )}`;
      mockGroupApi(lambdaGroup, {
        [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: () => ({
          body: {
            logStreams: isDeleted ? [] : [createLogStream(LAMBDA_STREAM_NAME)],
            nextToken: null,
          },
        }),
        [`DELETE ${streamUrl}`]: async () => {
          isDeleted = true;
          await waitFor(() =>
            expect(
              screen.queryByRole('checkbox', {
                name: (name) => name.startsWith(LAMBDA_STREAM_NAME),
              }),
            ).toBeNull(),
          );
          return { status: 204 };
        },
      });
      renderApp(DETAIL_PATH);
      await user.click(
        await screen.findByRole('checkbox', { name: `${LAMBDA_STREAM_NAME} is not selected` }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(LAMBDA_STREAM_NAME)).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
      // The list is read again before the delete has answered, as polling can do
      await user.click(screen.getByRole('button', { name: 'Refresh' }));

      // Assert
      expect(
        await screen.findByText(`Log stream ${LAMBDA_STREAM_NAME} deleted successfully.`),
      ).toBeVisible();
    });

    it('should not offer to edit the retention of a group of the Delivery log class', async () => {
      // Arrange
      const user = userEvent.setup();
      mockGroupApi({ ...lambdaGroup, logGroupClass: 'DELIVERY', retentionInDays: 2 });
      renderApp(DETAIL_PATH);
      expect(await screen.findByText('2 days')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      expect(screen.getByRole('menuitem', { name: /Edit retention setting/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should turn deletion protection on from the Actions menu', async () => {
      // Arrange
      const user = userEvent.setup();
      const protectionUrl = `${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/deletion-protection`;
      const fetchMock = mockGroupApi(lambdaGroup, { [`PUT ${protectionUrl}`]: { status: 204 } });
      renderApp(DETAIL_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Edit deletion protection' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('checkbox', { name: /Deletion protection/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(
          `Deletion protection turned on for log group ${LAMBDA_GROUP_NAME}.`,
        ),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', protectionUrl)).toEqual([{ enabled: true }]);
    });

    it('should send no deletion protection that was not changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const protectionUrl = `${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/deletion-protection`;
      const fetchMock = mockGroupApi();
      renderApp(DETAIL_PATH);
      await user.click(await screen.findByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Edit deletion protection' }));
      const dialog = await screen.findByRole('dialog');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(getRequestBodies(fetchMock, 'PUT', protectionUrl)).toEqual([]);
    });

    it('should show in the dialog why deletion protection could not be changed', async () => {
      // Arrange
      const user = userEvent.setup();
      mockGroupApi(lambdaGroup, {
        [`PUT ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/deletion-protection`]: {
          status: 400,
          body: errorBody('OperationAbortedException', 'Another change is running.'),
        },
      });
      renderApp(DETAIL_PATH);
      await user.click(await screen.findByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Edit deletion protection' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('checkbox', { name: /Deletion protection/ }));

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await expectErrorInDialog('Deletion protection', {
        header: 'Failed to update deletion protection',
        message: 'Another change is running.',
      });
    });

    it('should list the tags and replace them from Manage tags', async () => {
      // Arrange
      const user = userEvent.setup();
      const tagsUrl = `${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/tags`;
      const fetchMock = mockGroupApi(lambdaGroup, { [`PUT ${tagsUrl}`]: { status: 204 } });
      renderApp(DETAIL_PATH);
      await user.click(await screen.findByRole('tab', { name: 'Tags' }));
      expect(await screen.findByText('team')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Manage tags' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Tags for log group ${LAMBDA_GROUP_NAME} updated successfully.`),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', tagsUrl)).toEqual([
        { tags: {}, loaded: lambdaGroup.tags },
      ]);
    });
  });

  describe('when the log group does not exist', () => {
    it('should say so and link back to the list', async () => {
      mockApi({
        [logsApiUrls.logGroup(LAMBDA_GROUP_NAME)]: {
          status: 404,
          body: errorBody('ResourceNotFoundException', 'The specified log group does not exist.'),
        },
      });

      renderApp(DETAIL_PATH);

      expect(await screen.findByText('Log group not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to Log management' })).toHaveAttribute(
        'href',
        '/cloudwatch/log-groups',
      );
    });
  });
});
