import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventSourceMapping,
  createFunctionDetail,
  createFunctionVersion,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';

const FUNCTION_NAME = 'orders-api';
const FOLLOWING = Node.DOCUMENT_POSITION_FOLLOWING;
const DETAIL_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const detail = createFunctionDetail(FUNCTION_NAME, {
  description: 'Handles orders',
  functionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
});

describe('FunctionDetailPage', () => {
  it('should show the function overview with its ARN, description and URL', async () => {
    // Arrange
    mockApi(functionPageRoutes(detail));

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: FUNCTION_NAME })).toBeVisible();
    expect(await screen.findByText('Handles orders')).toBeInTheDocument();
    expect(screen.getByText(detail.functionArn)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: (name) => name.startsWith(detail.functionUrl ?? '-') }),
    ).toHaveAttribute('href', detail.functionUrl);
    // The overview's ARN has its own copy button; the header one comes first
    const throttle = screen.getByRole('button', { name: 'Throttle' });
    const [copyArn] = screen.getAllByRole('button', { name: 'Copy ARN' });
    const actions = screen.getByRole('button', { name: 'Actions' });
    expect(throttle?.compareDocumentPosition(copyArn as Node)).toBe(FOLLOWING);
    expect(copyArn?.compareDocumentPosition(actions as Node)).toBe(FOLLOWING);
    const tabNames = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabNames).toEqual(['Code', 'Test', 'Monitor', 'Configuration', 'Aliases', 'Versions']);
  });

  it('should show an SQS box in the diagram for each queue trigger', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/event-source-mappings')]: {
        body: { eventSourceMappings: [createEventSourceMapping('orders')] },
      },
    });

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    const diagram = await screen.findByLabelText('Function diagram');
    const sqsLabel = await within(diagram).findByText('SQS');
    expect(within(diagram).getByText('(1)')).toBeInTheDocument();
    expect(sqsLabel.parentElement?.querySelector('img')?.getAttribute('src')).toMatch(
      /\/service-icons\/sqs\.svg$/,
    );
  });

  it('should show the not-found state for a missing function', async () => {
    // Arrange
    mockApi({
      [functionApiUrl('missing')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Function not found'),
      },
    });

    // Act
    renderApp('/lambda/functions/missing');

    // Assert
    expect(await screen.findByText('Function not found')).toBeInTheDocument();
    expect(screen.getByText('The function missing does not exist.')).toBeInTheDocument();
  });

  it('should publish a version from the Actions menu and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const version = createFunctionVersion(FUNCTION_NAME, '1');
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [`POST ${functionApiUrl(FUNCTION_NAME, '/versions')}`]: {
        status: 201,
        body: { version },
      },
      [`${functionApiUrl(FUNCTION_NAME)}?qualifier=1`]: {
        body: { function: { ...detail, version: '1', functionUrl: null } },
      },
      [`${functionApiUrl(FUNCTION_NAME, '/code')}?qualifier=1`]: {
        body: functionPageRoutes(detail)[functionApiUrl(FUNCTION_NAME, '/code')]?.body,
      },
    });
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Publish new version' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'first release');
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: `${FUNCTION_NAME}:1` }),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', functionApiUrl(FUNCTION_NAME, '/versions'))).toEqual(
      [{ description: 'first release' }],
    );
    expect((await screen.findAllByRole('tab')).map((tab) => tab.textContent)).toEqual([
      'Code',
      'Test',
      'Monitor',
      'Configuration',
    ]);
  });

  it("should show a version's frozen settings without Edit buttons", async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [`${functionApiUrl(FUNCTION_NAME)}?qualifier=1`]: {
        body: { function: { ...detail, version: '1', environment: { STAGE: 'prod' } } },
      },
    });

    // Act
    renderApp(`${DETAIL_PATH}/versions/1?tab=configure&subtab=envVars`);

    // Assert
    expect(await screen.findByText('STAGE')).toBeInTheDocument();
    const versionSections = [
      'General configuration',
      'Triggers',
      'Permissions',
      'Destinations',
      'VPC',
      'Asynchronous invocation',
      'File systems',
    ];
    for (const section of versionSections) {
      expect(screen.getByRole('link', { name: section })).toBeInTheDocument();
    }
    for (const section of ['Function URL', 'Tags', 'Code signing']) {
      expect(screen.queryByRole('link', { name: section })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it("should graph a version's metrics and list only its invocations", async () => {
    // Arrange
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [`${functionApiUrl(FUNCTION_NAME)}?qualifier=1`]: {
        body: { function: { ...detail, version: '1' } },
      },
      [`${functionApiUrl(FUNCTION_NAME, '/invocations')}?version=1`]: {
        body: { invocations: [] },
      },
    });

    // Act
    renderApp(`${DETAIL_PATH}/versions/1?tab=monitoring`);

    // Assert
    const recent = await screen.findByRole('table', { name: 'Recent invocations' });
    expect(await within(recent).findByText('No data found.')).toBeInTheDocument();
    expect(screen.queryByText('Filter metrics by')).not.toBeInTheDocument();
    const requested = fetchMock.mock.calls.map(([url]) => String(url));
    expect(requested.some((url) => url.includes(`resource=${FUNCTION_NAME}%3A1`))).toBe(true);
    expect(
      requested.some((url) => url.includes('expensive-invocations') && url.includes('version=1')),
    ).toBe(true);
  });

  it('should delete the function from the Actions menu and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...functionPageRoutes(detail),
      [`DELETE ${functionApiUrl(FUNCTION_NAME)}`]: { status: 204 },
      '/api/lambda/functions': { body: { functions: [] } },
    });
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete function' }));
    const dialog = screen.getByRole('dialog', { name: `Delete function ${FUNCTION_NAME}` });
    await user.type(within(dialog).getByPlaceholderText('confirm'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Function ${FUNCTION_NAME} deleted successfully.`),
    ).toBeVisible();
    expect(await screen.findByText('No functions')).toBeInTheDocument();
  });

  it('should show recent invocations on the Monitor tab', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/invocations')]: {
        body: {
          invocations: [
            {
              timestamp: '2026-11-14T10:00:00.000Z',
              logStreamName: '2026/11/14/[$LATEST]abc',
              requestId: 'request-1',
              durationMs: 4.47,
              billedDurationMs: 5,
              memorySizeMb: 128,
              maxMemoryUsedMb: null,
            },
          ],
        },
      },
    });

    // Act
    renderApp(`${DETAIL_PATH}?tab=monitoring`);

    // Assert
    expect(await screen.findByText('request-1')).toBeInTheDocument();
    expect(screen.getByText('4.47')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '2026/11/14/[$LATEST]abc' })).toHaveAttribute(
      'href',
      `/cloudwatch/log-groups/${encodeURIComponent(detail.logGroup)}/streams/${encodeURIComponent('2026/11/14/[$LATEST]abc')}`,
    );
    expect(screen.getByRole('button', { name: 'View CloudWatch logs' })).toBeInTheDocument();
  });

  it('should explain an empty Monitor tab', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/invocations')]: { body: { invocations: [] } },
    });

    // Act
    renderApp(`${DETAIL_PATH}?tab=monitoring`);

    // Assert
    const recent = await screen.findByRole('table', { name: 'Recent invocations' });
    expect(await within(recent).findByText('No data found.')).toBeInTheDocument();
  });
});
