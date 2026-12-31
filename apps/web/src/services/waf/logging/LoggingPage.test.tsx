import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import { WEB_ACL_ROUTE, webAclDetail, webAclKey, webAclRoutes } from '../waf-test-data';
import type { Logging, LoggingState } from '../waf-types';
import { toLoggingDraft, toLoggingEdit } from './logging-draft';
import { reapplyVisibility, toVisibilityDraft, toVisibilityEdit } from './visibility-draft';

const LOGGING_ROUTE = `${WEB_ACL_ROUTE}/logging`;
const LOG_GROUP = 'arn:aws:logs:us-east-1:000000000000:log-group:aws-waf-logs-shop';

const logging: Logging = {
  destinationArn: LOG_GROUP,
  redactedFields: [
    { SingleHeader: { Name: 'cookie' } },
    { UriPath: {} },
    { FutureField: { Name: 'x' } },
  ],
  filter: {
    DefaultBehavior: 'DROP',
    FutureSetting: true,
    Filters: [
      {
        Behavior: 'KEEP',
        Requirement: 'MEETS_ANY',
        Conditions: [
          { ActionCondition: { Action: 'BLOCK' } },
          { LabelNameCondition: { LabelName: 'shop:risky' } },
          { FutureCondition: { On: true } },
        ],
      },
    ],
  },
};

const logGroup = {
  name: 'aws-waf-logs-shop',
  arn: `${LOG_GROUP}:*`,
  creationTime: null,
  retentionInDays: null,
  storedBytes: 0,
  metricFilterCount: 0,
  logGroupClass: 'STANDARD',
  kmsKeyId: null,
  deletionProtection: false,
};

function mockLogging(state: LoggingState, routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...webAclRoutes,
    [`GET ${LOGGING_ROUTE}`]: { body: state },
    '/api/cloudwatch/log-groups': { body: { logGroups: [logGroup] } },
    ...routes,
  });
}

describe('the draft of a logging configuration', () => {
  it('should send only what the user changed, and keep what the form does not know', () => {
    const opened = toLoggingDraft({ logging });

    const edit = toLoggingEdit({ logging }, opened, {
      ...opened,
      redactsMethod: true,
      defaultBehavior: 'KEEP',
    });

    expect(edit.settings).toEqual({
      redactedFields: [{ Method: {} }, ...reorderedFields()],
      filter: { ...logging.filter, DefaultBehavior: 'KEEP' },
    });
    expect(edit.loaded).toEqual(logging);
  });

  function reorderedFields() {
    const [cookie, uriPath, future] = logging.redactedFields;
    return [uriPath, cookie, future];
  }
});

describe('the draft of samples and metrics', () => {
  it('should keep a change made elsewhere to another setting of the same rule', () => {
    const opened = toVisibilityDraft(webAclDetail);
    const change = (name: string, changes: object) => ({
      ...opened,
      [name]: { ...opened[name]!, ...changes },
    });
    const elsewhere = change('block-coffee', { cloudWatchMetrics: false });
    const edited = change('block-coffee', { metricName: 'blocked' });

    const values = reapplyVisibility(opened, edited, elsewhere);

    expect(toVisibilityEdit(elsewhere, values).settings).toEqual({
      ruleVisibility: { 'block-coffee': { metricName: 'blocked' } },
    });
  });
});

describe('the logging page', () => {
  it('should turn logging on in a panel that closes after the save', async () => {
    const user = userEvent.setup();
    const fetchMock = mockLogging({ logging: null }, { [`PUT ${LOGGING_ROUTE}`]: { status: 204 } });
    renderApp(wafPaths.logging(webAclKey));

    await user.click(await screen.findByRole('button', { name: 'Enable' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Logging destination' }));
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Choose a log group.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Amazon CloudWatch Logs log group/ }));
    await user.click(await screen.findByRole('option', { name: 'aws-waf-logs-shop' }));
    await user.click(screen.getByRole('checkbox', { name: 'Query string' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', LOGGING_ROUTE)).toEqual([
        {
          settings: {
            destinationArn: LOG_GROUP,
            redactedFields: [{ QueryString: {} }],
            filter: null,
          },
          loaded: null,
        },
      ]),
    );
    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: 'Query string' })).not.toBeInTheDocument(),
    );
  });

  it('should let the user choose a stream as soon as it is active, and say why another failed', async () => {
    const user = userEvent.setup();
    const stream = (name: string, status: string) => ({ name, arn: `arn:${name}`, status });
    const failed = stream('aws-waf-logs-failed', 'CREATING_FAILED');
    let reads = 0;
    mockLogging(
      { logging: null },
      {
        '/api/waf/firehose-destinations': () => {
          reads += 1;
          const status = reads === 1 ? 'CREATING' : 'ACTIVE';
          return { body: { firehoseDestinations: [failed, stream('aws-waf-logs-new', status)] } };
        },
      },
    );
    renderApp(`${wafPaths.logging(webAclKey)}?panel=destination`);

    await user.click(await screen.findByRole('button', { name: /Logging destination type/ }));
    await user.click(await screen.findByRole('option', { name: /Data Firehose/ }));
    expect(screen.getByRole('link', { name: /^Create new/ })).toHaveAttribute(
      'href',
      '/firehose/streams/create',
    );
    await user.click(await screen.findByRole('button', { name: /Amazon Data Firehose stream/ }));

    const option = await screen.findByRole('option', { name: /aws-waf-logs-new/ });
    expect(option).toHaveTextContent('Not active yet');
    expect(option).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: /aws-waf-logs-failed/ })).toHaveTextContent(
      'Not active: its creation failed',
    );
    await waitFor(
      () =>
        expect(screen.getByRole('option', { name: /aws-waf-logs-new/ })).not.toHaveAttribute(
          'aria-disabled',
          'true',
        ),
      { timeout: 4000 },
    );
  });

  it('should show where the logs go and turn them off after a question', async () => {
    const user = userEvent.setup();
    const fetchMock = mockLogging({ logging }, { [`DELETE ${LOGGING_ROUTE}`]: { status: 204 } });
    renderApp(wafPaths.logging(webAclKey));

    expect(await screen.findByRole('link', { name: 'aws-waf-logs-shop' })).toBeInTheDocument();
    expect(screen.getByText('URI path, Header cookie')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Logging destination' }));
    const dialog = await screen.findByRole('dialog', { name: 'Disable logging' });
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        LOGGING_ROUTE,
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );
  });

  it('should save the metric name of one rule only', async () => {
    const user = userEvent.setup();
    const fetchMock = mockLogging(
      { logging: null },
      { [`PATCH ${WEB_ACL_ROUTE}`]: { status: 204 } },
    );
    renderApp(`${wafPaths.logging(webAclKey)}?panel=metrics`);

    const rule = await screen.findByRole('group', { name: 'block-coffee' });
    const metricName = within(rule).getByRole('textbox', { name: 'Metric name' });
    await user.clear(metricName);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await within(rule).findByText(/Enter 1-255 characters/)).toBeInTheDocument();
    await user.type(metricName, 'blocked');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', WEB_ACL_ROUTE)).toEqual([
        {
          settings: { ruleVisibility: { 'block-coffee': { metricName: 'blocked' } } },
          loaded: {
            ruleVisibility: {
              'block-coffee': {
                sampledRequests: true,
                cloudWatchMetrics: true,
                metricName: 'block-coffee',
              },
            },
          },
        },
      ]),
    );
  });

  it('should keep the input when the logging was changed elsewhere, and name what differs', async () => {
    const user = userEvent.setup();
    let stored: LoggingState = { logging };
    mockLogging(stored, {
      [`GET ${LOGGING_ROUTE}`]: () => ({ body: stored }),
      [`PUT ${LOGGING_ROUTE}`]: () => {
        stored = { logging: { ...logging, filter: null } };
        return { status: 409, body: errorBody('ChangedSinceOpened', 'Changed.') };
      },
    });
    renderApp(`${wafPaths.logging(webAclKey)}?panel=destination`);

    await user.click(await screen.findByRole('checkbox', { name: 'HTTP method' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByText('Filter 1')).not.toBeInTheDocument());
    expect(screen.getByRole('checkbox', { name: 'HTTP method' })).toBeChecked();
  });
});
