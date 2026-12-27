import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import { createLogGroupSummary, LAMBDA_GROUP_NAME, logsApiUrls } from '../logs-test-data';

const LIST_PATH = '/cloudwatch/log-groups';

const lambdaGroup = createLogGroupSummary(LAMBDA_GROUP_NAME);
const ordersGroup = createLogGroupSummary('/lc-logs/Orders', {
  retentionInDays: 7,
  logGroupClass: 'INFREQUENT_ACCESS',
  deletionProtection: true,
  metricFilterCount: 2,
});

function getRowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${name}`);
  }
  return row;
}

/** Turns on columns the table hides by default, as a user does in Preferences. */
async function showColumns(user: ReturnType<typeof userEvent.setup>, labels: string[]) {
  await user.click(screen.getByRole('button', { name: 'Preferences' }));
  const dialog = await screen.findByRole('dialog', { name: 'Preferences' });
  for (const label of labels) {
    await user.click(within(dialog).getByRole('checkbox', { name: label }));
  }
  await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));
}

describe('LogGroupListPage', () => {
  describe('when the emulator has log groups', () => {
    it('should list each group with its class, protection, retention and metric filters', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [logsApiUrls.logGroups]: { body: { logGroups: [lambdaGroup, ordersGroup] } } });
      renderApp(LIST_PATH);
      expect(await screen.findByRole('link', { name: LAMBDA_GROUP_NAME })).toHaveAttribute(
        'href',
        '/cloudwatch/log-groups/%2Faws%2Flambda%2Fmy-fn',
      );

      // Act
      await showColumns(user, ['Deletion protection']);

      // Assert
      const lambdaRow = within(getRowOf(LAMBDA_GROUP_NAME));
      expect(lambdaRow.getByText('Standard')).toBeInTheDocument();
      expect(lambdaRow.getByText('Off')).toBeInTheDocument();
      expect(lambdaRow.getByRole('link', { name: /retention setting/ })).toHaveTextContent(
        'Never expire',
      );
      const ordersRow = within(getRowOf('/lc-logs/Orders'));
      expect(ordersRow.getByText('Essentials')).toBeInTheDocument();
      expect(ordersRow.getByText('On')).toBeInTheDocument();
      expect(ordersRow.getByText('1 week')).toBeInTheDocument();
      expect(ordersRow.getByText('2')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /Log groups/ })).toHaveTextContent(
        '(2)',
      );
      expect(screen.getByText('By default, we only load up to 10,000 log groups.')).toBeVisible();
    });

    it('should match the filter case-sensitively only while "Exact match" is checked', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [logsApiUrls.logGroups]: { body: { logGroups: [lambdaGroup, ordersGroup] } } });
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: LAMBDA_GROUP_NAME });

      // Act
      await user.type(
        screen.getByRole('searchbox', { name: 'Filter log groups or try pattern search' }),
        'orders',
      );

      // Assert
      expect(await screen.findByText('No matches')).toBeInTheDocument();
      await user.click(screen.getByRole('checkbox', { name: 'Exact match' }));
      expect(await screen.findByRole('link', { name: '/lc-logs/Orders' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: LAMBDA_GROUP_NAME })).not.toBeInTheDocument();
    });
  });

  describe('when there are no log groups', () => {
    it('should show the empty state with a create button', async () => {
      mockApi({ [logsApiUrls.logGroups]: { body: { logGroups: [] } } });

      renderApp(LIST_PATH);

      expect(await screen.findByText('No log groups')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Create log group' })).toHaveLength(2);
    });
  });

  describe('when the log groups cannot be loaded', () => {
    it('should show the error and load again on Retry', async () => {
      // Arrange
      const user = userEvent.setup();
      let calls = 0;
      mockApi({
        [logsApiUrls.logGroups]: () => {
          calls += 1;
          return calls === 1
            ? { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Cannot reach the emulator') }
            : { body: { logGroups: [lambdaGroup] } };
        },
      });
      renderApp(LIST_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Retry' }));

      // Assert
      expect(await screen.findByRole('link', { name: LAMBDA_GROUP_NAME })).toBeInTheDocument();
    });
  });

  describe('when the selected groups are viewed in Logs Insights', () => {
    it('should open Log Analytics with the selected groups in its log group filter', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [logsApiUrls.logGroups]: { body: { logGroups: [lambdaGroup, ordersGroup] } } });
      renderApp(LIST_PATH);
      const viewButton = await screen.findByRole('button', { name: 'View in Logs Insights' });
      expect(viewButton).toBeDisabled();
      await user.click(
        await screen.findByRole('checkbox', { name: `${LAMBDA_GROUP_NAME} is not selected` }),
      );
      await user.click(screen.getByRole('checkbox', { name: '/lc-logs/Orders is not selected' }));

      // Act
      await user.click(viewButton);

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'Log Analytics' })).toBeVisible();
      expect(screen.getByText(LAMBDA_GROUP_NAME)).toBeInTheDocument();
      expect(screen.getByText('/lc-logs/Orders')).toBeInTheDocument();
    });
  });

  describe('when a log group is deleted', () => {
    it('should confirm in the dialog, delete the selected group and report it', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [logsApiUrls.logGroups]: () => ({ body: { logGroups: isDeleted ? [] : [lambdaGroup] } }),
        [`DELETE ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: async () => {
          isDeleted = true;
          await waitFor(() =>
            expect(
              screen.queryByRole('checkbox', {
                name: (name) => name.startsWith(LAMBDA_GROUP_NAME),
              }),
            ).toBeNull(),
          );
          return { status: 204 };
        },
      });
      renderApp(LIST_PATH);
      await user.click(
        await screen.findByRole('checkbox', { name: `${LAMBDA_GROUP_NAME} is not selected` }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Delete log group(s)' }));
      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText('Are you sure you want to delete the following log group(s)?'),
      ).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
      // The list is read again before the delete has answered, as polling can do
      await user.click(screen.getByRole('button', { name: 'Refresh' }));

      // Assert
      expect(
        await screen.findByText(`Log group ${LAMBDA_GROUP_NAME} deleted successfully.`),
      ).toBeInTheDocument();
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url) === logsApiUrls.logGroup(LAMBDA_GROUP_NAME) &&
            (init as RequestInit | undefined)?.method === 'DELETE',
        ),
      ).toBe(true);
    });

    it('should show the emulator message when deletion protection refuses the delete', async () => {
      // Arrange
      const user = userEvent.setup();
      const message =
        'LogGroup has delete protection enabled. Disable delete protection before attempting ' +
        'to delete the resource.';
      mockApi({
        [logsApiUrls.logGroups]: { body: { logGroups: [ordersGroup] } },
        [`DELETE ${logsApiUrls.logGroup(ordersGroup.name)}`]: {
          status: 400,
          body: errorBody('InvalidParameterException', message),
        },
      });
      renderApp(LIST_PATH);
      await user.click(
        await screen.findByRole('checkbox', { name: `${ordersGroup.name} is not selected` }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Delete log group(s)' }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
      );

      // Assert
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.getByText(`Failed to delete log group ${ordersGroup.name}`)).toBeVisible();
    });
  });

  describe('when the retention of a group is edited', () => {
    it('should open the dialog from the Retention cell and save the chosen period', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [logsApiUrls.logGroups]: { body: { logGroups: [lambdaGroup] } },
        [`PUT ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/retention`]: { status: 204 },
      });
      renderApp(LIST_PATH);

      // Act
      await user.click(
        await screen.findByRole('link', {
          name: `Edit retention setting of ${LAMBDA_GROUP_NAME}`,
        }),
      );
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Expire events after:')).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: /Never expire/ }));
      await user.click(await screen.findByRole('option', { name: '2 weeks' }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(
          `Retention setting for log group ${LAMBDA_GROUP_NAME} updated successfully.`,
        ),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'PUT', `${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/retention`),
      ).toEqual([{ retentionInDays: 14 }]);
    });

    it('should offer no other period for a group of the Delivery log class', async () => {
      // Arrange
      const user = userEvent.setup();
      const deliveryGroup = createLogGroupSummary('/lc-logs/delivery', {
        logGroupClass: 'DELIVERY',
        retentionInDays: 2,
      });
      mockApi({ [logsApiUrls.logGroups]: { body: { logGroups: [lambdaGroup, deliveryGroup] } } });
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: deliveryGroup.name });

      // Act
      await user.click(screen.getByRole('checkbox', { name: /delivery is not selected/ }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      const row = within(getRowOf(deliveryGroup.name));
      expect(row.getByText('2 days')).toBeInTheDocument();
      expect(row.queryByRole('link', { name: /retention setting/ })).not.toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: /Edit retention setting/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should close without a request when the period stays the same', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [logsApiUrls.logGroups]: { body: { logGroups: [ordersGroup] } },
      });
      renderApp(LIST_PATH);
      await user.click(
        await screen.findByRole('link', { name: `Edit retention setting of ${ordersGroup.name}` }),
      );
      const dialog = await screen.findByRole('dialog');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(
        getRequestBodies(fetchMock, 'PUT', `${logsApiUrls.logGroup(ordersGroup.name)}/retention`),
      ).toEqual([]);
    });

    it('should keep the dialog open with the reason when the change is refused', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [logsApiUrls.logGroups]: { body: { logGroups: [lambdaGroup] } },
        [`PUT ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}/retention`]: {
          status: 400,
          body: errorBody('InvalidParameterException', 'The period is not allowed.'),
        },
      });
      renderApp(LIST_PATH);
      await user.click(
        await screen.findByRole('link', {
          name: `Edit retention setting of ${LAMBDA_GROUP_NAME}`,
        }),
      );
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: /Never expire/ }));
      await user.click(await screen.findByRole('option', { name: '2 weeks' }));

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await expectErrorInDialog('Retention setting', {
        header: `Failed to update the retention of ${LAMBDA_GROUP_NAME}`,
        message: 'The period is not allowed.',
      });
    });
  });
});
