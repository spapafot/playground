import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ACCOUNT_ID, createFunctionDetail, functionPageRoutes } from '../lambda-test-data';

const CREATE_API = '/api/lambda/functions';
const FUNCTION_NAME = 'orders-api';
const ARN_PREFIX = `arn:aws:lambda:us-east-1:${ACCOUNT_ID}`;
const SIGNING_ARN = `${ARN_PREFIX}:code-signing-config:csc-1`;
const PROVIDER_ARN = `${ARN_PREFIX}:capacity-provider:fleet`;
const KEY_ARN = `arn:aws:kms:us-east-1:${ACCOUNT_ID}:key/1234`;
const detail = createFunctionDetail(FUNCTION_NAME);

const ROUTES = {
  [`POST ${CREATE_API}`]: { status: 201, body: { function: detail } },
  ...functionPageRoutes(detail),
  '/api/lambda/code-signing-configs': {
    body: {
      codeSigningConfigs: [
        {
          id: 'csc-1',
          arn: SIGNING_ARN,
          description: 'Release builds',
          signingProfileVersionArns: [],
          untrustedArtifactPolicy: 'Warn',
          lastModified: null,
        },
      ],
    },
  },
  '/api/lambda/capacity-providers': {
    body: {
      capacityProviders: [
        { name: 'fleet', arn: PROVIDER_ARN, state: 'Active', architecture: 'x86_64' },
        { name: 'arm-fleet', arn: `${PROVIDER_ARN}-2`, state: 'Active', architecture: 'arm64' },
      ],
    },
  },
  '/api/lambda/blueprints': {
    body: {
      blueprints: [
        {
          id: 'process-sqs-messages',
          name: 'Process messages in an SQS queue',
          description: 'Logs the messages of a queue.',
          triggerSource: 'sqs',
          node: 'export const handler = 1;',
          python: 'def lambda_handler(): pass',
        },
      ],
    },
  },
};

async function openForm(user: UserEvent) {
  const fetchMock = mockApi(ROUTES);
  renderApp('/lambda/functions/create');
  await user.type(await screen.findByPlaceholderText('myFunctionName'), FUNCTION_NAME);
  return fetchMock;
}

async function turnOn(user: UserEvent, setting: string) {
  await user.click(screen.getByRole('checkbox', { name: setting }));
}

async function chooseRuntime(user: UserEvent, runtime: string) {
  await user.click(screen.getByRole('button', { name: /^Runtime/ }));
  await user.click(await screen.findByRole('option', { name: runtime }));
}

async function submit(user: UserEvent) {
  const buttons = screen.getAllByRole('button', { name: 'Create Event Function' });
  const button = buttons.find((item) => item.getAttribute('type') === 'submit');
  if (!button) throw new Error('No submit button');
  await user.click(button);
}

describe('CreateFunctionPage custom settings', () => {
  it('should turn on CORS for every origin when the function URL asks for it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm(user);
    await user.click(screen.getByRole('button', { name: /Additional settings/ }));
    await turnOn(user, 'Function URL');
    const expanders = screen.getAllByRole('button', { name: /Additional settings/ });
    await user.click(expanders[expanders.length - 1]!);

    // Act
    await user.click(
      screen.getByRole('checkbox', { name: /Configure cross-origin resource sharing/ }),
    );
    await submit(user);

    // Assert
    await screen.findByRole('heading', { level: 1, name: FUNCTION_NAME });
    expect(screen.queryByRole('textbox', { name: 'Allow origin' })).not.toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', CREATE_API) as { functionUrl: unknown }[];
    expect(body?.functionUrl).toEqual({
      authType: 'AWS_IAM',
      invokeMode: 'BUFFERED',
      cors: {
        allowOrigins: ['*'],
        allowMethods: ['*'],
        allowHeaders: [],
        exposeHeaders: [],
        maxAge: null,
        allowCredentials: false,
      },
    });
  });

  it('should send the function URL, code signing, key and tags that are on', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm(user);
    await user.click(screen.getByRole('button', { name: /Additional settings/ }));

    // Act
    await turnOn(user, 'Function URL');
    await user.click(screen.getByRole('radio', { name: /^NONE/ }));
    await turnOn(user, 'Code signing');
    await user.click(await screen.findByRole('button', { name: /^Code signing configuration/ }));
    await user.click(await screen.findByRole('option', { name: /csc-1/ }));
    await turnOn(user, 'Encryption with AWS KMS');
    await user.type(await screen.findByRole('combobox', { name: /AWS KMS key/ }), KEY_ARN);
    await turnOn(user, 'Tags');
    await user.click(screen.getByRole('button', { name: /Add new tag/ }));
    await user.type(screen.getByRole('textbox', { name: /^Key/ }), 'team');
    await user.type(screen.getByRole('textbox', { name: /^Value/ }), 'web');
    await submit(user);

    // Assert
    await screen.findByRole('heading', { level: 1, name: FUNCTION_NAME });
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API)).toEqual([
      {
        functionName: FUNCTION_NAME,
        runtime: 'nodejs26.x',
        architecture: 'x86_64',
        executionRole: { type: 'create' },
        functionUrl: { authType: 'NONE', invokeMode: 'BUFFERED', cors: null },
        codeSigningConfigArn: SIGNING_ARN,
        sourceKmsKeyArn: KEY_ARN,
        tags: { team: 'web' },
      },
    ]);
  });

  it('should offer durable execution for Python only', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm(user);
    expect(screen.getByRole('checkbox', { name: 'Durable execution' })).toBeDisabled();

    // Act
    await chooseRuntime(user, 'Python 3.13');
    await turnOn(user, 'Durable execution');
    await submit(user);

    // Assert
    await screen.findByRole('heading', { level: 1, name: FUNCTION_NAME });
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API)[0]).toMatchObject({
      runtime: 'python3.13',
      durable: { executionTimeout: 3600, retentionPeriodInDays: 14 },
    });
  });

  it('should not offer a function URL with tenant isolation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm(user);
    await user.click(screen.getByRole('button', { name: /Additional settings/ }));

    // Act
    await turnOn(user, 'Tenant isolation mode');
    expect(screen.getByRole('checkbox', { name: 'Function URL' })).toBeDisabled();
    await submit(user);

    // Assert
    await screen.findByRole('heading', { level: 1, name: FUNCTION_NAME });
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API)[0]).toMatchObject({
      isTenantIsolated: true,
    });
  });

  it('should choose a capacity provider of the same architecture', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm(user);

    // Act
    await turnOn(user, 'EC2 capacity provider');
    await submit(user);
    expect(screen.getByText('Choose a capacity provider.')).toBeVisible();
    await user.click(await screen.findByRole('button', { name: /^Capacity provider/ }));
    expect(await screen.findByRole('option', { name: /arm-fleet/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('option', { name: /^fleet/ }));
    await submit(user);

    // Assert
    await screen.findByRole('heading', { level: 1, name: FUNCTION_NAME });
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API)[0]).toMatchObject({
      capacityProviderArn: PROVIDER_ARN,
    });
  });
});

describe('CreateFunctionPage with a blueprint', () => {
  it('should show the code for the runtime and create the function from the blueprint', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm(user);
    await user.click(screen.getByRole('radio', { name: /Use a blueprint/ }));
    await submit(user);
    expect(screen.getByText('Choose a blueprint.')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: /^Blueprint name/ }));
    await user.click(await screen.findByRole('option', { name: /SQS queue/ }));
    expect(screen.getByLabelText('Lambda function code')).toHaveTextContent('export const handler');
    expect(screen.getByText(/This blueprint handles the events of SQS\./)).toBeVisible();
    await chooseRuntime(user, 'Python 3.13');
    expect(screen.getByLabelText('Lambda function code')).toHaveTextContent('def lambda_handler');
    await submit(user);

    // Assert
    await screen.findByRole('heading', { level: 1, name: FUNCTION_NAME });
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API)[0]).toMatchObject({
      runtime: 'python3.13',
      blueprintId: 'process-sqs-messages',
    });
  });
});
