import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventSourceMapping,
  createFunctionDetail,
  createFunctionPolicy,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';

const FUNCTION_NAME = 'orders-api';
const detail = createFunctionDetail(FUNCTION_NAME, {
  description: 'Handles orders',
  memorySize: 256,
  timeout: 90,
  environment: { STAGE: 'dev' },
});

function configurationPath(section: string): string {
  return `/lambda/functions/${FUNCTION_NAME}?tab=configure&subtab=${section}`;
}

describe('ConfigurationTab', () => {
  it('should show the general configuration and switch sections from its navigation', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(functionPageRoutes(detail));
    renderApp(configurationPath('general'));
    expect(await screen.findByText('256 MB')).toBeInTheDocument();
    expect(screen.getByText('1 min 30 sec')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('link', { name: 'Environment variables' }));

    // Assert
    expect(await screen.findByText('STAGE')).toBeInTheDocument();
    expect(screen.getByText('dev')).toBeInTheDocument();
  });

  it('should list SQS triggers with their details', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/event-source-mappings')]: {
        body: {
          eventSourceMappings: [createEventSourceMapping('orders', { maximumConcurrency: 2 })],
        },
      },
    });

    // Act
    renderApp(configurationPath('triggers'));

    // Assert
    const table = await screen.findByRole('table', { name: 'Triggers' });
    expect(await within(table).findByRole('link', { name: 'orders' })).toHaveAttribute(
      'href',
      '/sqs/queues/orders',
    );
    expect(within(table).getByText('Enabled')).toBeInTheDocument();
    expect(within(table).getByText('Batch size:', { exact: false })).toBeInTheDocument();
  });

  it('should show the SQS icon before each SQS trigger', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/event-source-mappings')]: {
        body: { eventSourceMappings: [createEventSourceMapping('orders')] },
      },
    });

    // Act
    renderApp(configurationPath('triggers'));

    // Assert
    const table = await screen.findByRole('table', { name: 'Triggers' });
    const queueLink = await within(table).findByRole('link', { name: 'orders' });
    expect(queueLink.closest('td')?.querySelector('img')?.getAttribute('src')).toMatch(
      /\/service-icons\/sqs\.svg$/,
    );
  });

  it('should delete the selected triggers after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    const mapping = createEventSourceMapping('orders');
    const deleteUrl = `/api/lambda/event-source-mappings/${mapping.uuid}`;
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/event-source-mappings')]: {
        body: { eventSourceMappings: [mapping] },
      },
      [`DELETE ${deleteUrl}`]: { status: 204 },
    });
    renderApp(configurationPath('triggers'));
    await user.click(await screen.findByRole('checkbox', { name: 'Select orders' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('The trigger was successfully deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
  });

  it('should show the empty policy and the execution role link on Permissions', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/policy')]: { body: { policy: createFunctionPolicy() } },
    });

    // Act
    renderApp(configurationPath('permissions'));

    // Assert
    expect(await screen.findByText("This Lambda function's policy is empty.")).toBeVisible();
    expect(screen.getByRole('link', { name: `${FUNCTION_NAME}-role-abc12345` })).toHaveAttribute(
      'href',
      `/iam/roles/${FUNCTION_NAME}-role-abc12345`,
    );
  });

  it('should list resource-based policy statements', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/policy')]: {
        body: {
          policy: createFunctionPolicy({
            document: '{}',
            statements: [
              {
                sid: 'apigw-invoke',
                effect: 'Allow',
                principal: 'apigateway.amazonaws.com',
                action: 'lambda:InvokeFunction',
                resource: detail.functionArn,
                condition: null,
                editable: {
                  principalType: 'service',
                  principal: 'apigateway.amazonaws.com',
                  action: 'lambda:InvokeFunction',
                  sourceArn: null,
                  sourceAccount: null,
                },
              },
            ],
          }),
        },
      },
    });

    // Act
    renderApp(configurationPath('permissions'));

    // Assert
    expect(await screen.findByText('apigw-invoke')).toBeInTheDocument();
    expect(screen.getByText('apigateway.amazonaws.com')).toBeInTheDocument();
  });

  it('should delete the selected statement after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    const statement = {
      sid: 'apigw-invoke',
      effect: 'Allow',
      principal: 'apigateway.amazonaws.com',
      action: 'lambda:InvokeFunction',
      resource: detail.functionArn,
      condition: null,
      editable: null,
    };
    const deleteUrl = functionApiUrl(FUNCTION_NAME, '/policy/statements/apigw-invoke');
    let isDeleted = false;
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/policy')]: () => ({
        body: {
          policy: createFunctionPolicy(
            isDeleted ? {} : { document: '{}', statements: [statement] },
          ),
        },
      }),
      [`DELETE ${deleteUrl}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(configurationPath('permissions'));
    await user.click(await screen.findByRole('radio', { name: /apigw-invoke/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Statement apigw-invoke deleted successfully.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
    expect(await screen.findByText("This Lambda function's policy is empty.")).toBeVisible();
  });

  it('should offer to create a function URL when there is none', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/url')]: { body: { functionUrl: null } },
    });

    // Act
    renderApp(configurationPath('url'));

    // Assert
    expect(await screen.findByText('No Function URL')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create function URL' })).toBeInTheDocument();
  });

  it('should show the function URL settings when there is one', async () => {
    // Arrange
    const url = 'https://127.0.0.1:9297/_aws/lambda-url/abc/';
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/url')]: {
        body: {
          functionUrl: {
            functionUrl: url,
            authType: 'NONE',
            invokeMode: 'BUFFERED',
            creationTime: null,
            lastModifiedTime: null,
            cors: null,
          },
        },
      },
    });

    // Act
    renderApp(configurationPath('url'));

    // Assert
    expect(
      await screen.findByRole('link', { name: (name) => name.startsWith(url) }),
    ).toBeInTheDocument();
    expect(screen.getByText('BUFFERED')).toBeInTheDocument();
    expect(screen.getByText('Not enabled')).toBeInTheDocument();
  });

  it('should show the CORS settings of the function URL', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/url')]: {
        body: {
          functionUrl: {
            functionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
            authType: 'NONE',
            invokeMode: 'BUFFERED',
            creationTime: null,
            lastModifiedTime: null,
            cors: {
              allowOrigins: ['https://a.example', 'https://b.example'],
              allowMethods: ['GET'],
              allowHeaders: [],
              exposeHeaders: [],
              maxAge: 600,
              allowCredentials: false,
            },
          },
        },
      },
    });

    // Act
    renderApp(configurationPath('url'));

    // Assert
    expect(await screen.findByText('Enabled')).toBeInTheDocument();
    expect(screen.getByText('https://a.example, https://b.example')).toBeInTheDocument();
    expect(screen.getByText('600 seconds')).toBeInTheDocument();
  });
});
