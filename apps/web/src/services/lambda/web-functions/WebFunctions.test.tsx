import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  refuseOnceAsChanged,
  renderApp,
} from '../../../test/test-utils';
import { ACCOUNT_ID, roleArn } from '../lambda-test-data';
import type {
  WebEndpointDetail,
  WebFunctionDetail,
  WebFunctionSummary,
  WebRevisionDetail,
} from './web-functions-api';

const NAME = 'shop';
const LIST_URL = '/api/lambda/web-functions';
const FUNCTION_URL = `${LIST_URL}/${NAME}`;
const FIRST_REVISION = '00000000-0000-0000-0000-000000000001';
const SECOND_REVISION = '00000000-0000-0000-0000-000000000002';
const ENDPOINT_URL = 'https://127.0.0.1:10500';
const ARN = `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:web-function/${NAME}`;
const ROLE_ARN = roleArn('shop-role');

const summary: WebFunctionSummary = {
  name: NAME,
  arn: ARN,
  state: 'Active',
  stateReason: null,
  createdAt: '2026-12-18T10:00:00.000Z',
  updatedAt: '2026-12-18T10:05:00.000Z',
};
const endpoint: WebEndpointDetail = {
  name: 'live',
  description: null,
  url: ENDPOINT_URL,
  endpointType: 'HomeRegion',
  authType: 'ApplicationManaged',
  autoDeploymentMode: 'LatestRevision',
  revisionWeights: [{ revisionId: SECOND_REVISION, weight: 100 }],
  state: 'Active',
  stateReason: null,
  rateLimit: null,
  maxEnvironments: null,
};
const detail: WebFunctionDetail = {
  ...summary,
  revisions: [
    {
      revisionId: SECOND_REVISION,
      description: 'Checkout',
      state: 'Active',
      stateReason: null,
      createdAt: '2026-12-18T10:05:00.000Z',
    },
    {
      revisionId: FIRST_REVISION,
      description: null,
      state: 'Active',
      stateReason: null,
      createdAt: '2026-12-18T10:00:00.000Z',
    },
  ],
  endpoints: [endpoint],
};
const latestRevision: WebRevisionDetail = {
  ...detail.revisions[0]!,
  s3Bucket: 'code',
  s3Key: 'shop-v2.zip',
  runtime: 'nodejs22.x',
  executionRoleArn: ROLE_ARN,
  timeoutSeconds: 60,
  maxConcurrencyPerEnvironment: null,
  environment: { STAGE: 'dev' },
  networkConnectorArn: null,
  logGroup: '/aws/lambda/web/shop',
};
const SHARED_ROUTES = {
  '/api/iam/roles': { body: { roles: [{ roleName: 'shop-role', arn: ROLE_ARN }] } },
  '/api/lambda/network-connectors?serves=WebFunction': { body: { networkConnectors: [] } },
  '/api/lambda/s3-buckets': { body: { buckets: [] } },
  [`/api/lambda/resource-tags/${encodeURIComponent(ARN)}`]: { body: { tags: {} } },
};

describe('WebFunctionListPage', () => {
  it('should list the functions and delete the selected one', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [LIST_URL]: () => ({ body: { webFunctions: isDeleted ? [] : [summary] } }),
      [`DELETE ${FUNCTION_URL}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/lambda/web-functions');
    expect(await screen.findByRole('link', { name: NAME })).toHaveAttribute(
      'href',
      '/lambda/web-functions/shop',
    );

    // Act
    await user.click(screen.getByRole('radio', { name: `Select ${NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete Web Function' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`The Web Function ${NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByText('No Web Functions')).toBeVisible();
  });
});

describe('CreateWebFunctionPage', () => {
  it('should refuse an empty form and create the function with its first endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [`POST ${LIST_URL}`]: { status: 201, body: { webFunction: summary } },
      [FUNCTION_URL]: { body: { webFunction: detail } },
    });
    renderApp('/lambda/web-functions/create');
    const submit = await screen.findByRole('button', { name: 'Create Web Function' });

    // Act
    await user.click(submit);
    const nameError = await screen.findByText(
      'Enter up to 64 letters, numbers, hyphens and underscores.',
    );
    await user.type(screen.getByRole('textbox', { name: 'Function name' }), NAME);
    await user.type(screen.getByRole('textbox', { name: 'Code location' }), 's3://code/shop.zip');
    await user.click(screen.getByRole('radio', { name: /AWS IAM/ }));
    await user.click(submit);

    // Assert
    expect(nameError).not.toBeInTheDocument();
    expect(await screen.findByText(`The Web Function ${NAME} was created.`)).toBeVisible();
    expect(await screen.findByRole('heading', { name: NAME, level: 1 })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([
      {
        functionName: NAME,
        s3Bucket: 'code',
        s3Key: 'shop.zip',
        runtime: 'nodejs24.x',
        timeoutSeconds: 30,
        environment: {},
        executionRole: { type: 'create' },
        endpoint: { name: 'live', authType: 'IamAuth', autoDeploymentMode: 'LatestRevision' },
        tags: {},
      },
    ]);
  });
});

describe('WebFunctionDetailPage', () => {
  it('should show the endpoint URLs and how they split the traffic', async () => {
    // Arrange
    mockApi({ ...SHARED_ROUTES, [FUNCTION_URL]: { body: { webFunction: detail } } });

    // Act
    renderApp('/lambda/web-functions/shop');

    // Assert
    expect(await screen.findByRole('link', { name: ENDPOINT_URL })).toHaveAttribute(
      'href',
      ENDPOINT_URL,
    );
    expect(screen.getByText(`${SECOND_REVISION}: 100%`)).toBeVisible();
    expect(screen.getByText('Latest revision')).toBeVisible();
  });

  it('should list the revisions with links to their settings', async () => {
    // Arrange
    mockApi({ ...SHARED_ROUTES, [FUNCTION_URL]: { body: { webFunction: detail } } });

    // Act
    renderApp('/lambda/web-functions/shop?tab=revisions');

    // Assert
    expect(await screen.findByRole('link', { name: SECOND_REVISION })).toBeVisible();
    expect(screen.getByRole('link', { name: FIRST_REVISION })).toHaveAttribute(
      'href',
      `/lambda/web-functions/shop/revisions/${FIRST_REVISION}`,
    );
    expect(screen.getByText('Checkout')).toBeVisible();
  });

  it('should delete the function and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [LIST_URL]: { body: { webFunctions: [] } },
      [FUNCTION_URL]: () =>
        isDeleted
          ? { status: 404, body: { code: 'NOT_FOUND', message: 'Not found' } }
          : { body: { webFunction: detail } },
      [`DELETE ${FUNCTION_URL}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    // The Tags tab has no Delete button of its own
    renderApp('/lambda/web-functions/shop?tab=tags');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete Web Function' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`The Web Function ${NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByRole('heading', { name: /^Web Functions/, level: 1 })).toBeVisible();
    // The page is up until the list has loaded, and must not ask for what is gone
    expect(getRequestBodies(fetchMock, 'GET', FUNCTION_URL)).toHaveLength(1);
  });

  it('should save a resource-based policy that starts from an account statement', async () => {
    // Arrange
    const user = userEvent.setup();
    let savedPolicy: string | null = null;
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`${FUNCTION_URL}/policy`]: () => ({ body: { policy: savedPolicy } }),
      [`PUT ${FUNCTION_URL}/policy`]: ({ body }) => {
        savedPolicy = (body as { policy: string }).policy;
        return { status: 204 };
      },
    });
    renderApp('/lambda/web-functions/shop?tab=permissions');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add policy' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit resource-based policy' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`The resource-based policy of ${NAME} was saved.`),
    ).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', `${FUNCTION_URL}/policy`) as {
      policy: string;
    }[];
    expect(JSON.parse(body?.policy ?? '')).toMatchObject({
      Statement: [
        {
          Principal: { AWS: `arn:aws:iam::${ACCOUNT_ID}:root` },
          Action: 'lambda:InvokeWebFunction',
          Resource: ARN,
        },
      ],
    });
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeVisible();
  });

  it('should keep the typed policy when it changed elsewhere, then replace it', async () => {
    // Arrange
    const user = userEvent.setup();
    const [opened, changed, typed] = ['opened', 'changed', 'typed'].map((sid) =>
      JSON.stringify({ Statement: [{ Sid: sid }] }),
    ) as [string, string, string];
    let policy = opened;
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`${FUNCTION_URL}/policy`]: () => ({ body: { policy } }),
      [`PUT ${FUNCTION_URL}/policy`]: refuseOnceAsChanged(
        () => {
          policy = changed;
        },
        { status: 204 },
      ),
    });
    renderApp('/lambda/web-functions/shop?tab=permissions');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit resource-based policy' });
    const editor = within(dialog).getByLabelText('Policy document');
    fireEvent.change(editor, { target: { value: typed } });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await within(dialog).findByText(
        'The resource-based policy changed since you opened this page',
      ),
    ).toBeVisible();
    expect(within(dialog).getByLabelText('Policy document')).toHaveValue(typed);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`The resource-based policy of ${NAME} was saved.`);
    expect(getRequestBodies(fetchMock, 'PUT', `${FUNCTION_URL}/policy`)).toEqual([
      { policy: typed, loaded: opened },
      { policy: typed, loaded: changed },
    ]);
  });

  it('should show a refused policy in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`${FUNCTION_URL}/policy`]: { body: { policy: null } },
      [`PUT ${FUNCTION_URL}/policy`]: {
        status: 400,
        body: errorBody('ValidationException', 'The principal is not valid.'),
      },
    });
    renderApp('/lambda/web-functions/shop?tab=permissions');
    await user.click(await screen.findByRole('button', { name: 'Add policy' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await expectErrorInDialog('Edit resource-based policy', {
      header: 'Failed to save the policy',
      message: 'The principal is not valid.',
    });
  });
});

describe('Web Function endpoints and revisions', () => {
  it('should refuse weights that do not add up to 100 and create a split endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`POST ${FUNCTION_URL}/endpoints`]: { status: 201, body: { endpoint } },
    });
    renderApp('/lambda/web-functions/shop/endpoints/create');
    await user.type(await screen.findByRole('textbox', { name: 'Endpoint name' }), 'canary');
    await user.click(screen.getByRole('button', { name: 'Add revision' }));
    await user.click(screen.getByRole('button', { name: /Revision 2/ }));
    await user.click(await screen.findByRole('option', { name: FIRST_REVISION }));
    const weight = screen.getByRole('spinbutton', { name: 'Weight 1' });
    await user.clear(weight);
    await user.type(weight, '90');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));
    const weightError = await screen.findByText(
      'The weights must be whole numbers that add up to 100.',
    );
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Weight 2' }), {
      target: { value: '10' },
    });
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));

    // Assert
    expect(await screen.findByText('The endpoint canary was created.')).toBeVisible();
    expect(weightError).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${FUNCTION_URL}/endpoints`)).toEqual([
      {
        name: 'canary',
        authType: 'ApplicationManaged',
        autoDeploymentMode: 'Disabled',
        revisionWeights: [
          { revisionId: SECOND_REVISION, weight: 90 },
          { revisionId: FIRST_REVISION, weight: 10 },
        ],
      },
    ]);
  });

  it('should remove the limits that are cleared in Edit endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    const limited = { ...endpoint, rateLimit: 100, maxEnvironments: 3 };
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`${FUNCTION_URL}/endpoints/live`]: { body: { endpoint: limited } },
      [`PUT ${FUNCTION_URL}/endpoints/live`]: { status: 204 },
    });
    renderApp('/lambda/web-functions/shop/endpoints/live/edit');
    const maxEnvironments = await screen.findByRole('spinbutton', { name: 'Maximum environments' });

    // Act
    await user.click(screen.getByRole('button', { name: /Rate limit/ }));
    await user.click(await screen.findByRole('option', { name: 'No limit' }));
    await user.clear(maxEnvironments);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('The endpoint live was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${FUNCTION_URL}/endpoints/live`)).toEqual([
      { rateLimit: null, maxEnvironments: null },
    ]);
  });

  it('should send only the changed description of an endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`${FUNCTION_URL}/endpoints/live`]: { body: { endpoint } },
      [`PUT ${FUNCTION_URL}/endpoints/live`]: { status: 204 },
    });
    renderApp('/lambda/web-functions/shop/endpoints/live/edit');

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Description' }), 'Shop');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('The endpoint live was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${FUNCTION_URL}/endpoints/live`)).toEqual([
      { description: 'Shop' },
    ]);
  });

  it('should keep the typed weights when the traffic moved elsewhere, then save them', async () => {
    // Arrange
    const user = userEvent.setup();
    const split = [
      { revisionId: FIRST_REVISION, weight: 90 },
      { revisionId: SECOND_REVISION, weight: 10 },
    ];
    const moved = [{ revisionId: SECOND_REVISION, weight: 100 }];
    let revisionWeights = split;
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`${FUNCTION_URL}/endpoints/live`]: () => ({
        body: { endpoint: { ...endpoint, revisionWeights } },
      }),
      [`PUT ${FUNCTION_URL}/endpoints/live`]: refuseOnceAsChanged(
        () => {
          revisionWeights = moved;
        },
        { status: 204 },
      ),
    });
    renderApp('/lambda/web-functions/shop/endpoints/live/edit');
    const [first, second] = await screen.findAllByRole('spinbutton', { name: /Weight/ });
    fireEvent.change(first!, { target: { value: '80' } });
    fireEvent.change(second!, { target: { value: '20' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(new RegExp(`They are now 100% to ${SECOND_REVISION}\\.`)),
    ).toBeVisible();
    expect(first).toHaveValue(80);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('The endpoint live was updated.')).toBeVisible();
    const typed = [
      { revisionId: FIRST_REVISION, weight: 80 },
      { revisionId: SECOND_REVISION, weight: 20 },
    ];
    expect(getRequestBodies(fetchMock, 'PUT', `${FUNCTION_URL}/endpoints/live`)).toEqual([
      { revisionWeights: typed, loaded: { revisionWeights: split } },
      { revisionWeights: typed, loaded: { revisionWeights: moved } },
    ]);
  });

  it('should offer only the rate limits the service takes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`POST ${FUNCTION_URL}/endpoints`]: { status: 201, body: { endpoint } },
    });
    renderApp('/lambda/web-functions/shop/endpoints/create');
    await user.type(await screen.findByRole('textbox', { name: 'Endpoint name' }), 'canary');

    // Act
    await user.click(screen.getByRole('button', { name: /Rate limit/ }));
    const options = await screen.findAllByRole('option');
    const offered = ['No limit', '0', '100', '1,000', '10,000'].map((label) =>
      screen.queryByRole('option', { name: label }),
    );
    const between = screen.queryByRole('option', { name: '1,500' });
    await user.click(screen.getByRole('option', { name: '2,000' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Maximum environments' }), '1');
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));
    const environmentsError = await screen.findByText('Enter a whole number from 2 to 10000.');
    await user.type(screen.getByRole('spinbutton', { name: 'Maximum environments' }), '0');
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));

    // Assert
    expect(options).toHaveLength(21);
    expect(offered).not.toContain(null);
    expect(between).toBeNull();
    expect(await screen.findByText('The endpoint canary was created.')).toBeVisible();
    expect(environmentsError).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${FUNCTION_URL}/endpoints`)).toEqual([
      expect.objectContaining({ rateLimit: 2000, maxEnvironments: 10 }),
    ]);
  });

  it('should start a new revision from the settings of the latest one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`${FUNCTION_URL}/revisions/${SECOND_REVISION}`]: { body: { revision: latestRevision } },
      [`POST ${FUNCTION_URL}/revisions`]: { status: 201, body: { revision: latestRevision } },
    });
    renderApp('/lambda/web-functions/shop/revisions/create');
    const location = await screen.findByRole('textbox', { name: 'Code location' });

    // Act
    await user.clear(location);
    await user.type(location, 's3://code/shop-v3.zip');
    await user.click(screen.getByRole('button', { name: 'Create revision' }));

    // Assert
    expect(await screen.findByText(`A new revision of ${NAME} was created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${FUNCTION_URL}/revisions`)).toEqual([
      {
        s3Bucket: 'code',
        s3Key: 'shop-v3.zip',
        runtime: 'nodejs22.x',
        timeoutSeconds: 60,
        environment: { STAGE: 'dev' },
        executionRoleArn: ROLE_ARN,
        loaded: { latestRevisionId: SECOND_REVISION },
      },
    ]);
  });

  it('should keep the form when a newer revision exists, then create the revision', async () => {
    // Arrange
    const user = userEvent.setup();
    const thirdRevision = '00000000-0000-0000-0000-000000000003';
    let webFunction = detail;
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [FUNCTION_URL]: () => ({ body: { webFunction } }),
      [`${FUNCTION_URL}/revisions/${SECOND_REVISION}`]: { body: { revision: latestRevision } },
      [`POST ${FUNCTION_URL}/revisions`]: refuseOnceAsChanged(
        () => {
          const newest = { ...detail.revisions[0]!, revisionId: thirdRevision };
          webFunction = { ...detail, revisions: [newest, ...detail.revisions] };
        },
        { status: 201, body: { revision: latestRevision } },
      ),
    });
    renderApp('/lambda/web-functions/shop/revisions/create');
    await user.type(await screen.findByRole('textbox', { name: 'Description' }), 'Mine');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create revision' }));
    expect(
      await screen.findByText('The latest revision changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: thirdRevision })).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('Mine');
    await user.click(screen.getByRole('button', { name: 'Create revision' }));

    // Assert
    expect(await screen.findByText(`A new revision of ${NAME} was created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${FUNCTION_URL}/revisions`)).toMatchObject([
      { description: 'Mine', loaded: { latestRevisionId: SECOND_REVISION } },
      { description: 'Mine', loaded: { latestRevisionId: thirdRevision } },
    ]);
  });

  it('should send the latest version of the chosen network connector', async () => {
    // Arrange
    const user = userEvent.setup();
    const connectorArn = `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:network-connector:nc-0000000000000001`;
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      '/api/lambda/network-connectors?serves=WebFunction': {
        body: {
          networkConnectors: [
            {
              name: 'egress',
              arn: connectorArn,
              id: 'nc-0000000000000001',
              type: 'VPC_EGRESS',
              state: 'ACTIVE',
              latestVersion: 3,
              lastModified: null,
            },
          ],
        },
      },
      [FUNCTION_URL]: { body: { webFunction: detail } },
      [`${FUNCTION_URL}/revisions/${SECOND_REVISION}`]: { body: { revision: latestRevision } },
      [`POST ${FUNCTION_URL}/revisions`]: { status: 201, body: { revision: latestRevision } },
    });
    renderApp('/lambda/web-functions/shop/revisions/create');
    await screen.findByRole('textbox', { name: 'Code location' });

    // Act
    await user.click(screen.getByRole('button', { name: /Network connector/ }));
    await user.click(await screen.findByRole('option', { name: /egress/ }));
    await user.click(screen.getByRole('button', { name: 'Create revision' }));

    // Assert
    expect(await screen.findByText(`A new revision of ${NAME} was created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${FUNCTION_URL}/revisions`)).toEqual([
      expect.objectContaining({ networkConnectorArn: `${connectorArn}:3` }),
    ]);
  });
});
