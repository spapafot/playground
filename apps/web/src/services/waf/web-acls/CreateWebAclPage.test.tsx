import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import {
  protectedCandidate,
  restApiCandidate,
  webAclKey,
  webAclRoutes,
  webAclRow,
} from '../waf-test-data';

const CREATE_ROUTE = '/api/waf/web-acls';
const SUBMIT = { name: 'Create protection pack (web ACL)' };
const createRoutes = {
  ...webAclRoutes,
  '/api/waf/managed-rule-groups?scope=REGIONAL': {
    body: {
      managedRuleGroups: [
        {
          vendorName: 'AWS',
          name: 'AWSManagedRulesCommonRuleSet',
          description: 'Common rules',
          isVersioned: true,
          capacity: 700,
        },
      ],
    },
  },
  '/api/waf/resources?scope=REGIONAL': {
    body: { resources: [restApiCandidate, protectedCandidate] },
  },
};

async function openCreatePage() {
  renderApp(wafPaths.createWebAcl);
  await screen.findByRole('heading', { name: 'Create protection pack (web ACL)' });
}

describe('CreateWebAclPage', () => {
  it('should create a web ACL without rules and resources', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...createRoutes,
      [`POST ${CREATE_ROUTE}`]: { status: 201, body: { webAcl: webAclRow } },
    });
    await openCreatePage();

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    await user.click(screen.getByRole('button', SUBMIT));

    expect(await screen.findByText('Protection pack (web ACL) shop was created.')).toBeVisible();
    // Its panel opens next to the list
    expect(await screen.findByRole('link', { name: /Manage rules/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_ROUTE)).toEqual([
      {
        scope: webAclKey.scope,
        name: 'shop',
        description: null,
        defaultAction: { Allow: {} },
        cloudWatchMetrics: true,
        sampledRequests: true,
        metricName: 'shop',
        rules: [],
        resources: [],
      },
    ]);
  });

  it('should add managed groups and a resource, and say what else protects it now', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...createRoutes,
      [`POST ${CREATE_ROUTE}`]: { status: 201, body: { webAcl: webAclRow } },
    });
    await openCreatePage();

    await user.click(screen.getByRole('button', { name: 'Add resources' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add regional resources' }));
    const dialog = await screen.findByRole('dialog', { name: 'Select resources to protect' });
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select other-lb' }));
    expect(within(dialog).getByText(/other-lb is protected by old/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await user.click(
      await screen.findByRole('checkbox', { name: 'Select AWSManagedRulesCommonRuleSet' }),
    );
    expect(screen.getByText('1 selected, capacity 700 / 5000')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /CloudFront/ })).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    await user.click(screen.getByRole('button', SUBMIT));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', CREATE_ROUTE)).toEqual([
        expect.objectContaining({
          resources: [{ arn: protectedCandidate.arn, webAclArn: protectedCandidate.webAcl?.arn }],
          rules: [
            {
              Name: 'AWS-AWSManagedRulesCommonRuleSet',
              Statement: {
                ManagedRuleGroupStatement: {
                  VendorName: 'AWS',
                  Name: 'AWSManagedRulesCommonRuleSet',
                },
              },
              OverrideAction: { None: {} },
              VisibilityConfig: {
                SampledRequestsEnabled: true,
                CloudWatchMetricsEnabled: true,
                MetricName: 'AWS-AWSManagedRulesCommonRuleSet',
              },
            },
          ],
        }),
      ]),
    );
  });

  it('should not send a name that WAF refuses', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(createRoutes);
    await openCreatePage();

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'my shop');
    await user.click(screen.getByRole('button', SUBMIT));

    expect(await screen.findByText(/Enter 1-128 characters/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_ROUTE)).toEqual([]);
  });

  it('should show why WAF refused it and keep the input', async () => {
    const user = userEvent.setup();
    mockApi({
      ...createRoutes,
      [`POST ${CREATE_ROUTE}`]: {
        status: 409,
        body: errorBody('WAFDuplicateItemException', 'The name is taken'),
      },
    });
    await openCreatePage();

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    await user.click(screen.getByRole('button', SUBMIT));

    expect(await screen.findByText('The name is taken')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('shop');
  });
});
