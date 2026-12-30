import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import type { ResourceCandidate } from '../waf-types';
import {
  distributionCandidate,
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
        {
          vendorName: 'AWS',
          name: 'AWSManagedRulesKnownBadInputsRuleSet',
          description: 'Bad inputs',
          isVersioned: true,
          capacity: 200,
        },
        {
          vendorName: 'AWS',
          name: 'AWSManagedRulesPHPRuleSet',
          description: 'PHP rules',
          isVersioned: true,
          capacity: 100,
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
    await user.click(await screen.findByRole('checkbox', { name: 'Select Core rule set' }));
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

  it('should say how managed groups behave here that act differently than one expects', async () => {
    mockApi(createRoutes);

    await openCreatePage();

    const rowOf = async (name: string) =>
      (await screen.findByRole('checkbox', { name: `Select ${name}` })).closest('tr');
    expect(await rowOf('Known bad inputs')).toHaveTextContent(
      /blocks every request whose Host header is localhost or 127\.0\.0\.1/,
    );
    expect(await rowOf('PHP application')).toHaveTextContent(/didn't match typical attacks/);
    expect(await rowOf('Core rule set')).not.toHaveTextContent(/emulator|localhost/);
  });

  it('should create a global web ACL that protects a distribution', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...createRoutes,
      '/api/waf/resources?scope=CLOUDFRONT': { body: { resources: [distributionCandidate] } },
      '/api/waf/managed-rule-groups?scope=CLOUDFRONT': { body: { managedRuleGroups: [] } },
      [`POST ${CREATE_ROUTE}`]: { status: 201, body: { webAcl: webAclRow } },
    });
    await openCreatePage();

    await user.click(screen.getByRole('button', { name: 'Add resources' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Add CloudFront or Amplify resources' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Select resources to protect' });
    await user.click(
      await within(dialog).findByRole('checkbox', { name: `Select ${distributionCandidate.name}` }),
    );
    expect(within(dialog).getByText('Amazon CloudFront distribution')).toBeInTheDocument();
    expect(within(dialog).getByText(/is protected by old\./)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('radio', { name: /^CloudFront \(Global\)/ })).toBeChecked();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    await user.click(screen.getByRole('button', SUBMIT));

    await screen.findByText('Protection pack (web ACL) shop was created.');
    expect(getRequestBodies(fetchMock, 'POST', CREATE_ROUTE)).toMatchObject([
      {
        scope: 'CLOUDFRONT',
        resources: [
          { arn: distributionCandidate.arn, webAclArn: distributionCandidate.webAcl?.arn },
        ],
      },
    ]);
  });

  it('should keep the scope and the chosen groups when no resource is added', async () => {
    const user = userEvent.setup();
    mockApi({
      ...createRoutes,
      '/api/waf/resources?scope=CLOUDFRONT': { body: { resources: [] } },
    });
    await openCreatePage();
    await user.click(await screen.findByRole('checkbox', { name: 'Select Core rule set' }));

    await user.click(screen.getByRole('button', { name: 'Add resources' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Add CloudFront or Amplify resources' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Select resources to protect' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('radio', { name: /^Regional/ })).toBeChecked();
    expect(screen.getByText('1 selected, capacity 700 / 5000')).toBeInTheDocument();
  });

  it('should show an error of the default action also when its section was closed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(createRoutes);
    await openCreatePage();
    const section = screen.getByRole('button', { name: /^Customize protection pack/ });
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    await user.click(section);
    await user.click(screen.getByRole('checkbox', { name: 'Enable' }));
    await user.click(screen.getByRole('button', { name: 'Add header' }));
    await user.type(screen.getByRole('textbox', { name: 'Header name 1' }), 'two words');
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', SUBMIT));

    expect(section).toHaveAttribute('aria-expanded', 'true');
    expect(getRequestBodies(fetchMock, 'POST', CREATE_ROUTE)).toEqual([]);

    const header = screen.getByRole('textbox', { name: 'Header name 1' });
    await user.clear(header);
    await user.type(header, 'reason');

    expect(section).toHaveAttribute('aria-expanded', 'true');
  });

  it('should refuse the name that WAF uses for metrics of its own', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(createRoutes);
    await openCreatePage();

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'ALL');
    await user.click(screen.getByRole('button', SUBMIT));

    expect(
      await screen.findByText(/AWS WAF uses this name for metrics of its own/),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_ROUTE)).toEqual([]);
  });

  it('should take a metric name with a dot and a colon', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...createRoutes,
      [`POST ${CREATE_ROUTE}`]: { status: 201, body: { webAcl: webAclRow } },
    });
    await openCreatePage();

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    await user.click(screen.getByRole('button', { name: /^Customize protection pack/ }));
    const metricName = screen.getByRole('textbox', { name: 'CloudWatch metric name' });
    await user.clear(metricName);
    await user.type(metricName, 'shop.eu:web');
    await user.click(screen.getByRole('button', SUBMIT));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', CREATE_ROUTE)).toEqual([
        expect.objectContaining({ name: 'shop', metricName: 'shop.eu:web' }),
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

  it('should remove a resource that was selected before a refused create', async () => {
    const user = userEvent.setup();
    let stored: ResourceCandidate['webAcl'] = null;
    mockApi({
      ...createRoutes,
      '/api/waf/resources?scope=REGIONAL': () => ({
        body: { resources: [{ ...restApiCandidate, webAcl: stored }] },
      }),
      [`POST ${CREATE_ROUTE}`]: {
        status: 409,
        body: errorBody('ChangedSinceOpened', 'It has another web ACL.'),
      },
    });
    await openCreatePage();
    await user.click(screen.getByRole('button', { name: 'Add resources' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add regional resources' }));
    const dialog = await screen.findByRole('dialog', { name: 'Select resources to protect' });
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select orders - dev' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    await user.click(await screen.findByRole('checkbox', { name: 'Select orders - dev' }));
    stored = protectedCandidate.webAcl;
    await user.click(screen.getByRole('button', SUBMIT));
    await screen.findByText(/takes the place of the other/);

    await user.click(screen.getByRole('button', { name: 'Remove' }));

    expect(await screen.findByText('No resources to display')).toBeInTheDocument();
    expect(screen.queryByText(/takes the place of the other/)).not.toBeInTheDocument();
  });

  it.each([
    ['', false],
    [', also after another look at the list', true],
  ])('should replace a web ACL only after it was on the page%s', async (_case, looksAgain) => {
    const user = userEvent.setup();
    const { webAcl } = protectedCandidate;
    let stored: ResourceCandidate['webAcl'] = null;
    const fetchMock = mockApi({
      ...createRoutes,
      '/api/waf/resources?scope=REGIONAL': () => ({
        body: { resources: [{ ...restApiCandidate, webAcl: stored }] },
      }),
      [`POST ${CREATE_ROUTE}`]: ({ body }) => {
        const [resource] = (body as { resources: { webAclArn: string | null }[] }).resources;
        return resource?.webAclArn === stored?.arn
          ? { status: 201, body: { webAcl: webAclRow } }
          : { status: 409, body: errorBody('ChangedSinceOpened', 'It has another web ACL.') };
      },
    });
    const openDialog = async () => {
      await user.click(screen.getByRole('button', { name: 'Add resources' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Add regional resources' }));
      return screen.findByRole('dialog', { name: 'Select resources to protect' });
    };
    await openCreatePage();
    const dialog = await openDialog();
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select orders - dev' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    expect(screen.queryByText(/takes the place of the other/)).not.toBeInTheDocument();
    stored = webAcl;
    if (looksAgain) {
      const again = await openDialog();
      expect(await within(again).findByText('No resources')).toBeInTheDocument();
      await user.click(within(again).getByRole('button', { name: 'Cancel' }));
    }

    await user.click(screen.getByRole('button', SUBMIT));
    expect(await screen.findByText('It has another web ACL.')).toBeInTheDocument();
    expect(
      await screen.findByText(
        /^orders - dev is protected by old\. .+ takes the place of the other/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: webAcl?.name })).toBeInTheDocument();
    await user.click(screen.getByRole('button', SUBMIT));

    expect(await screen.findByText('Protection pack (web ACL) shop was created.')).toBeVisible();
    const sent = getRequestBodies(fetchMock, 'POST', CREATE_ROUTE) as { resources: unknown }[];
    expect(sent.map(({ resources }) => resources)).toEqual([
      [{ arn: restApiCandidate.arn, webAclArn: null }],
      [{ arn: restApiCandidate.arn, webAclArn: webAcl?.arn }],
    ]);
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
