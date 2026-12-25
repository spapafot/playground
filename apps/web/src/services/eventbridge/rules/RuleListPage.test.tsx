import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventBusSummary,
  createRuleSummary,
  EVENTBRIDGE_API_PATH,
  eventBusApiPath,
  ruleApiPath,
} from '../eventbridge-test-data';
import type { RuleSummary } from '../eventbridge-types';

const RULES_PATH = '/eventbridge/rules';
const BUSES_API_PATH = `${EVENTBRIDGE_API_PATH}/buses`;
const DEFAULT_RULES_API_PATH = `${eventBusApiPath('default')}/rules`;
const ORDERS_RULES_API_PATH = `${eventBusApiPath('orders')}/rules`;

const eventBuses = [createEventBusSummary(), createEventBusSummary({ name: 'orders' })];
const patternRule = createRuleSummary({ name: 'order-created', description: 'New orders' });
const scheduleRule = createRuleSummary({
  name: 'nightly-report',
  type: 'Scheduled',
  scheduleExpression: 'rate(1 day)',
  eventPattern: null,
});
const disabledRule = createRuleSummary({ name: 'order-shipped', state: 'DISABLED' });

function mockRulesApi(rules: RuleSummary[], extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [BUSES_API_PATH]: { body: { eventBuses } },
    [DEFAULT_RULES_API_PATH]: { body: { rules } },
    ...extraRoutes,
  });
}

function getRowOf(ruleName: string): HTMLElement {
  const row = screen.getByRole('link', { name: ruleName }).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${ruleName}`);
  }
  return row;
}

async function selectRules(user: UserEvent, ruleNames: string[]): Promise<void> {
  for (const ruleName of ruleNames) {
    await user.click(await screen.findByRole('checkbox', { name: `Select ${ruleName}` }));
  }
}

describe('RuleListPage', () => {
  describe('when the bus has rules', () => {
    it('should render each rule with its status label and type', async () => {
      // Arrange
      mockRulesApi([patternRule, scheduleRule, disabledRule]);

      // Act
      renderApp(RULES_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'order-created' })).toBeInTheDocument();
      const patternRow = within(getRowOf('order-created'));
      expect(patternRow.getByText('Enabled')).toBeInTheDocument();
      expect(patternRow.getByText('Standard')).toBeInTheDocument();
      expect(patternRow.getByText('New orders')).toBeInTheDocument();
      expect(
        within(getRowOf('nightly-report')).getByText('Scheduled Standard'),
      ).toBeInTheDocument();
      expect(within(getRowOf('order-shipped')).getByText('Disabled')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /Rules/ })).toHaveTextContent('(3)');
    });

    it('should list the rules of the bus named in the query', async () => {
      // Arrange
      const ordersRule = createRuleSummary({ name: 'orders-only', eventBusName: 'orders' });
      const fetchMock = mockRulesApi([], {
        [ORDERS_RULES_API_PATH]: { body: { rules: [ordersRule] } },
      });

      // Act
      renderApp(`${RULES_PATH}?bus=orders`);

      // Assert
      expect(await screen.findByRole('link', { name: 'orders-only' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'GET', DEFAULT_RULES_API_PATH)).toHaveLength(0);
    });

    it('should load the rules of another bus when it is chosen in the bus selector', async () => {
      // Arrange
      const user = userEvent.setup();
      const ordersRule = createRuleSummary({ name: 'orders-only', eventBusName: 'orders' });
      const fetchMock = mockRulesApi([patternRule], {
        [ORDERS_RULES_API_PATH]: { body: { rules: [ordersRule] } },
      });
      renderApp(RULES_PATH);
      await screen.findByRole('link', { name: 'order-created' });

      // Act
      await user.click(screen.getByRole('button', { name: /^Event bus default/ }));
      await user.click(await screen.findByRole('option', { name: 'orders' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'orders-only' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'order-created' })).not.toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'GET', ORDERS_RULES_API_PATH)).toHaveLength(1);
    });

    it('should show only disabled rules when the Disabled status is chosen', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRulesApi([patternRule, disabledRule]);
      renderApp(RULES_PATH);
      await screen.findByRole('link', { name: 'order-created' });

      // Act
      await user.click(screen.getByRole('button', { name: /Any status/ }));
      await user.click(await screen.findByRole('option', { name: 'Disabled' }));

      // Assert
      expect(screen.getByRole('link', { name: 'order-shipped' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'order-created' })).not.toBeInTheDocument();
    });
  });

  describe('actions', () => {
    it('should keep the row actions disabled until a rule is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRulesApi([patternRule, disabledRule]);
      renderApp(RULES_PATH);
      const deleteButton = await screen.findByRole('button', { name: 'Delete' });
      expect(deleteButton).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();

      // Act
      await selectRules(user, ['order-created']);

      // Assert
      expect(deleteButton).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled();
    });

    it('should offer Disable when every selected rule is enabled', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRulesApi([patternRule, scheduleRule]);
      renderApp(RULES_PATH);

      // Act
      await selectRules(user, ['order-created', 'nightly-report']);

      // Assert
      expect(screen.getByRole('button', { name: 'Disable' })).toBeEnabled();
    });

    it('should offer Enable when a selected rule is disabled', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRulesApi([patternRule, disabledRule]);
      renderApp(RULES_PATH);

      // Act
      await selectRules(user, ['order-created', 'order-shipped']);

      // Assert
      expect(screen.getByRole('button', { name: 'Enable' })).toBeEnabled();
    });

    it('should disable every selected rule and report it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockRulesApi([patternRule, scheduleRule], {
        [`POST ${ruleApiPath('default', 'order-created')}/disable`]: { status: 204 },
        [`POST ${ruleApiPath('default', 'nightly-report')}/disable`]: { status: 204 },
      });
      renderApp(RULES_PATH);
      await selectRules(user, ['order-created', 'nightly-report']);

      // Act
      await user.click(screen.getByRole('button', { name: 'Disable' }));

      // Assert
      expect(await screen.findByText('2 rules were disabled.')).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'POST', `${ruleApiPath('default', 'order-created')}/disable`),
      ).toHaveLength(1);
      expect(
        getRequestBodies(fetchMock, 'POST', `${ruleApiPath('default', 'nightly-report')}/disable`),
      ).toHaveLength(1);
    });

    it('should offer the opposite change once the selected rule was disabled', async () => {
      // Arrange
      const user = userEvent.setup();
      let rule = patternRule;
      mockApi({
        [BUSES_API_PATH]: { body: { eventBuses } },
        [DEFAULT_RULES_API_PATH]: () => ({ body: { rules: [rule] } }),
        [`POST ${ruleApiPath('default', 'order-created')}/disable`]: () => {
          rule = { ...patternRule, state: 'DISABLED' };
          return { status: 204 };
        },
      });
      renderApp(RULES_PATH);
      await selectRules(user, ['order-created']);

      // Act
      await user.click(screen.getByRole('button', { name: 'Disable' }));

      // Assert
      expect(await screen.findByRole('button', { name: 'Enable' })).toBeEnabled();
    });

    it('should enable a single disabled rule and name it in the flash', async () => {
      // Arrange
      const user = userEvent.setup();
      const enablePath = `${ruleApiPath('default', 'order-shipped')}/enable`;
      const fetchMock = mockRulesApi([disabledRule], { [`POST ${enablePath}`]: { status: 204 } });
      renderApp(RULES_PATH);
      await selectRules(user, ['order-shipped']);

      // Act
      await user.click(screen.getByRole('button', { name: 'Enable' }));

      // Assert
      expect(await screen.findByText('Rule order-shipped was enabled.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', enablePath)).toHaveLength(1);
    });

    it('should disable Edit when two rules are selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRulesApi([patternRule, disabledRule]);
      renderApp(RULES_PATH);

      // Act
      await selectRules(user, ['order-created', 'order-shipped']);

      // Assert
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    });

    it('should delete the selected rules after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockRulesApi([patternRule, disabledRule], {
        [`DELETE ${ruleApiPath('default', 'order-created')}`]: { status: 204 },
        [`DELETE ${ruleApiPath('default', 'order-shipped')}`]: { status: 204 },
      });
      renderApp(RULES_PATH);
      await selectRules(user, ['order-created', 'order-shipped']);
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete 2 rules' }));

      // Act
      await user.type(dialog.getByPlaceholderText('delete'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('2 rules were deleted.')).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'DELETE', ruleApiPath('default', 'order-created')),
      ).toHaveLength(1);
      expect(
        getRequestBodies(fetchMock, 'DELETE', ruleApiPath('default', 'order-shipped')),
      ).toHaveLength(1);
    });

    it('should report the rules that failed to delete while deleting the others', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRulesApi([patternRule, disabledRule], {
        [`DELETE ${ruleApiPath('default', 'order-created')}`]: { status: 204 },
        [`DELETE ${ruleApiPath('default', 'order-shipped')}`]: {
          status: 400,
          body: errorBody('ValidationException', 'Rule is managed by another service.'),
        },
      });
      renderApp(RULES_PATH);
      await selectRules(user, ['order-created', 'order-shipped']);
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete 2 rules' }));

      // Act
      await user.type(dialog.getByPlaceholderText('delete'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Rule order-created was deleted.')).toBeInTheDocument();
      expect(screen.getByText('Failed to delete 1 rule')).toBeInTheDocument();
      expect(
        screen.getByText('order-shipped: Rule is managed by another service.'),
      ).toBeInTheDocument();
    });

    it('should open the rule wizard for the current bus', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRulesApi([patternRule]);
      renderApp(RULES_PATH);
      await screen.findByRole('link', { name: 'order-created' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Create rule' }));

      // Assert
      await waitFor(() => expect(document.title).toMatch(/^Create rule \|/));
    });
  });

  describe('when the bus has no rules', () => {
    it('should show the empty state', async () => {
      // Arrange
      mockRulesApi([]);

      // Act
      renderApp(RULES_PATH);

      // Assert
      expect(await screen.findByText('No rules')).toBeInTheDocument();
      expect(screen.getByText('There are no rules on this event bus.')).toBeInTheDocument();
    });
  });

  describe('when the bus does not exist', () => {
    it('should show the not found state', async () => {
      // Arrange
      mockApi({
        [BUSES_API_PATH]: { body: { eventBuses } },
        [`${eventBusApiPath('gone')}/rules`]: {
          status: 404,
          body: errorBody('ResourceNotFoundException', 'Event bus gone does not exist.'),
        },
      });

      // Act
      renderApp(`${RULES_PATH}?bus=gone`);

      // Assert
      expect(await screen.findByText('Event bus not found')).toBeInTheDocument();
      expect(screen.getByText(/Event bus gone doesn't exist\./)).toBeInTheDocument();
    });
  });

  describe('when the rules fail to load', () => {
    it('should show the error with a retry button', async () => {
      // Arrange
      mockApi({
        [BUSES_API_PATH]: { body: { eventBuses } },
        [DEFAULT_RULES_API_PATH]: {
          status: 500,
          body: errorBody('InternalError', 'Something broke.'),
        },
      });

      // Act
      renderApp(RULES_PATH);

      // Assert
      expect(await screen.findByText('Failed to load rules')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
  });
});

describe('ScheduledRulesPage', () => {
  it('should list only the scheduled rules of the default bus', async () => {
    mockRulesApi([patternRule, scheduleRule]);

    renderApp('/eventbridge/scheduled-rules');

    expect(await screen.findByRole('link', { name: 'nightly-report' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'order-created' })).not.toBeInTheDocument();
  });

  it('should open Create rule with the schedule type chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockRulesApi([scheduleRule]);
    renderApp('/eventbridge/scheduled-rules');
    await screen.findByRole('link', { name: 'nightly-report' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByRole('radio', { name: /Schedule/ })).toBeChecked();
  });
});
