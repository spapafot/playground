import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import { RULE_GROUP_ROUTE, ruleGroupDetail, ruleGroupKey, ruleGroupRoutes } from '../waf-test-data';

describe('the rule group list', () => {
  it('should open the panel of the chosen rule group and lead to its rules', async () => {
    const user = userEvent.setup();
    mockApi(ruleGroupRoutes);
    renderApp(wafPaths.ruleGroups);

    await user.click(await screen.findByRole('radio', { name: 'Select shared-rules' }));
    await user.click(await screen.findByRole('link', { name: 'Manage rules' }));

    expect(await screen.findByText('Manage rules for shared-rules')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'block-coffee' })).toBeInTheDocument();
  });

  it('should show why a rule group that is used stays', async () => {
    const user = userEvent.setup();
    mockApi({
      ...ruleGroupRoutes,
      [`DELETE ${RULE_GROUP_ROUTE}`]: {
        status: 409,
        body: errorBody('WAFAssociatedItemException', 'The group is used by a web ACL'),
      },
    });
    renderApp(wafPaths.ruleGroup(ruleGroupKey, 'details'));

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete shared-rules' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByText(/used by a web ACL/)).toBeInTheDocument();
  });
});

describe('creating a rule group', () => {
  it('should create it without rules and open the panel that adds them', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...ruleGroupRoutes,
      'POST /api/waf/rule-groups': { status: 201, body: { ruleGroup: ruleGroupDetail } },
    });
    renderApp(wafPaths.ruleGroups);

    await user.click(await screen.findByRole('button', { name: 'Create rule group' }));
    await user.type(
      await screen.findByRole('textbox', { name: 'Rule group name' }),
      'shared-rules',
    );
    const capacity = screen.getByRole('spinbutton', { name: 'Capacity' });
    fireEvent.change(capacity, { target: { value: '0' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a whole number from 1 to 5000.')).toBeInTheDocument();
    fireEvent.change(capacity, { target: { value: '100' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Manage rules for shared-rules')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/waf/rule-groups')).toEqual([
      {
        name: 'shared-rules',
        scope: 'REGIONAL',
        metricName: 'shared-rules',
        description: null,
        capacity: 100,
        rules: [],
      },
    ]);
  });

  it('should ask before the panel closes with what was typed', async () => {
    const user = userEvent.setup();
    mockApi(ruleGroupRoutes);
    renderApp(wafPaths.createRuleGroup);

    await user.type(await screen.findByRole('textbox', { name: 'Rule group name' }), 'shared');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog', { name: 'Leave page' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('textbox', { name: 'Rule group name' })).toHaveValue('shared');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    const secondDialog = await screen.findByRole('dialog', { name: 'Leave page' });
    await user.click(within(secondDialog).getByRole('button', { name: 'Leave' }));

    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Rule group name' })).not.toBeInTheDocument(),
    );
  });
});

describe('the details of a rule group', () => {
  it('should keep a description that was changed elsewhere', async () => {
    const user = userEvent.setup();
    let isChanged = false;
    const fetchMock = mockApi({
      ...ruleGroupRoutes,
      [`GET ${RULE_GROUP_ROUTE}`]: () => ({
        body: {
          ruleGroup: { ...ruleGroupDetail, ...(isChanged && { description: 'For all sites' }) },
        },
      }),
      [`PATCH ${RULE_GROUP_ROUTE}`]: () => {
        if (isChanged) return { status: 204 };
        isChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed') };
      },
    });
    renderApp(wafPaths.ruleGroup(ruleGroupKey, 'details'));

    const metricName = await screen.findByRole('textbox', { name: 'CloudWatch metric name' });
    fireEvent.change(metricName, { target: { value: 'shared' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('For all sites')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByText('The details of shared-rules were saved.');
    expect(getRequestBodies(fetchMock, 'PATCH', RULE_GROUP_ROUTE)).toEqual([
      {
        description: 'Rules for all shops',
        metricName: 'shared',
        loaded: { description: 'Rules for all shops', metricName: 'shared-rules' },
      },
      {
        description: 'For all sites',
        metricName: 'shared',
        loaded: { description: 'For all sites', metricName: 'shared-rules' },
      },
    ]);
  });
});
