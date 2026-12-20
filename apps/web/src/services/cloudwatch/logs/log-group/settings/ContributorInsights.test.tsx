import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../../../test/test-utils';
import {
  createLogGroupDetail,
  createLogGroupSummary,
  LAMBDA_GROUP_NAME,
  logsApiUrls,
} from '../../logs-test-data';
import type { ContributorInsightsRule } from './log-settings-types';
import { createSettingsDetail, logSettingsApiUrls as urls } from './log-settings-test-data';

const GROUP_PATH = `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`;
const OTHER_GROUP = '/aws/lambda/billing';
const RULE_URL = '/api/cloudwatch/contributor-insights-rules/top-users';
const NOW = Date.parse('2026-12-19T10:00:00.000Z');
const HOUR_MS = 3_600_000;
const PERIOD_SECONDS = 300;

function createRule(overrides: Partial<ContributorInsightsRule> = {}): ContributorInsightsRule {
  return {
    name: 'top-users',
    logGroupNames: [LAMBDA_GROUP_NAME],
    logFormat: 'JSON',
    keys: ['$.user'],
    aggregateOn: 'Count',
    valueField: null,
    filters: [{ match: '$.status', operator: 'In', values: ['500'] }],
    enabled: false,
    definition: '{}',
    ...overrides,
  };
}

function mockGroup(extra: Record<string, MockApiResponse> = {}) {
  return mockApi({
    [`GET ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: {
      body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME) },
    },
    [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: { body: { logStreams: [], nextToken: null } },
    [urls.settings(LAMBDA_GROUP_NAME)]: {
      body: { settings: createSettingsDetail(LAMBDA_GROUP_NAME) },
    },
    [`GET ${urls.groupRules(LAMBDA_GROUP_NAME)}`]: { body: { rules: [createRule()] } },
    [logsApiUrls.logGroups]: {
      body: {
        logGroups: [createLogGroupSummary(LAMBDA_GROUP_NAME), createLogGroupSummary(OTHER_GROUP)],
      },
    },
    ...extra,
  });
}

async function chooseRule(user: ReturnType<typeof userEvent.setup>, action: string) {
  renderApp(`${GROUP_PATH}?tab=contributor-insights`);
  await user.click(await screen.findByRole('radio', { name: /top-users/ }));
  await user.click(screen.getByRole('button', { name: action }));
}

describe('Contributor Insights rules', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should edit a rule onto a second log group and keep its name and state', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`PUT ${RULE_URL}`]: { body: { rule: createRule({ logGroupNames: [LAMBDA_GROUP_NAME] }) } },
    });

    // Act
    await chooseRule(user, 'Edit');
    const dialog = await screen.findByRole('dialog', { name: 'Edit rule top-users' });
    expect(within(dialog).getByRole('textbox', { name: 'Rule name' })).toBeDisabled();
    expect(within(dialog).queryByText('Create rule in enabled state')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Log groups/ }));
    await user.click(await screen.findByRole('option', { name: OTHER_GROUP }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Contributor Insights rule top-users was saved.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', RULE_URL)).toEqual([
      {
        logGroupNames: [LAMBDA_GROUP_NAME, OTHER_GROUP],
        logFormat: 'JSON',
        keys: ['$.user'],
        aggregateOn: 'Count',
        filters: [{ match: '$.status', operator: 'In', values: ['500'] }],
        enabled: false,
      },
    ]);
  });

  it('should graph the top contributors over the last hour', async () => {
    // Arrange
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const user = userEvent.setup();
    mockGroup({
      [`${RULE_URL}/report?startTime=${NOW - HOUR_MS}&endTime=${NOW}&period=${PERIOD_SECONDS}`]: {
        body: {
          report: {
            keyLabels: ['$.user'],
            aggregateValue: 3,
            uniqueContributors: 1,
            contributors: [
              {
                keys: ['ana'],
                value: 3,
                points: [
                  { timestamp: '2026-12-19T09:40:00.000Z', value: 1 },
                  { timestamp: '2026-12-19T09:45:00.000Z', value: 2 },
                ],
              },
            ],
          },
        },
      },
    });

    // Act
    await chooseRule(user, 'View contributors');

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Top contributors of top-users' });
    expect(
      await within(dialog).findByText('Last hour: 1 unique contributors, total 3.'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText('No data available.')).not.toBeInTheDocument();
    expect(within(dialog).getAllByText('ana').length).toBeGreaterThan(1);
  });

  it('should say the rule found no contributors without naming a time range', async () => {
    // Arrange
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const user = userEvent.setup();
    mockGroup({
      [`${RULE_URL}/report?startTime=${NOW - HOUR_MS}&endTime=${NOW}&period=${PERIOD_SECONDS}`]: {
        body: {
          report: {
            keyLabels: ['$.user'],
            aggregateValue: 0,
            uniqueContributors: 0,
            contributors: [],
          },
        },
      },
    });

    // Act
    await chooseRule(user, 'View contributors');

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Top contributors of top-users' });
    expect(
      await within(dialog).findByText('The rule found no contributors in the last hour.'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/dashboard time range/)).not.toBeInTheDocument();
  });
});
