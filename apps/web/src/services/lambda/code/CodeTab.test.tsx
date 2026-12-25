import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createFunctionCode,
  createFunctionDetail,
  createInvocationResult,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';
import { resetTestEventCache } from '../test-events';

const FUNCTION_NAME = 'orders-api';
const DETAIL_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const detail = createFunctionDetail(FUNCTION_NAME);
const CODE_URL = functionApiUrl(FUNCTION_NAME, '/code');
const INVOKE_URL = functionApiUrl(FUNCTION_NAME, '/invoke');

beforeEach(() => {
  window.localStorage.clear();
  resetTestEventCache();
});

describe('CodeTab', () => {
  it('should open the handler file and list the binary files it cannot show', async () => {
    // Arrange
    mockApi(
      functionPageRoutes(
        detail,
        createFunctionCode({ omittedFiles: [{ path: 'native.node', size: 3, reason: 'binary' }] }),
      ),
    );

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    const editor = await screen.findByLabelText('Code editor for index.mjs');
    expect(editor).toHaveValue(createFunctionCode().files[0]?.content);
    expect(screen.getByText('native.node (binary)')).toBeInTheDocument();
    expect(screen.getByText('Current')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deploy (Ctrl+Shift+U)' })).toBeDisabled();
  });

  it('should deploy only the changed files', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [`PUT ${CODE_URL}`]: { body: { function: detail } },
    });
    renderApp(DETAIL_PATH);
    const editor = await screen.findByLabelText('Code editor for index.mjs');

    // Act
    fireEvent.change(editor, { target: { value: 'export const handler = async () => 2;' } });
    expect(screen.getByText('Changes not deployed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Deploy (Ctrl+Shift+U)' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CODE_URL)).toEqual([
      {
        files: [{ path: 'index.mjs', content: 'export const handler = async () => 2;' }],
        loaded: { codeSha256: createFunctionCode().codeSha256 },
      },
    ]);
  });

  it('should keep the edited file when other code was deployed meanwhile, then deploy it', async () => {
    // Arrange
    const user = userEvent.setup();
    const newCode = 'export const handler = async () => 2;';
    const deployed = createFunctionCode();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      ...changedElsewhere({
        read: CODE_URL,
        save: `PUT ${CODE_URL}`,
        before: { code: deployed },
        after: { code: createFunctionCode({ files: [], codeSha256: 'deployed-elsewhere' }) },
        saved: { body: { function: detail } },
      }),
    });
    renderApp(DETAIL_PATH);
    const editor = await screen.findByLabelText('Code editor for index.mjs');
    fireEvent.change(editor, { target: { value: newCode } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Deploy (Ctrl+Shift+U)' }));
    expect(
      await screen.findByText('The code of the function changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByLabelText('Code editor for index.mjs')).toHaveValue(newCode);
    await user.click(screen.getByRole('button', { name: 'Deploy (Ctrl+Shift+U)' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CODE_URL)).toEqual([
      {
        files: [{ path: 'index.mjs', content: newCode }],
        loaded: { codeSha256: createFunctionCode().codeSha256 },
      },
      {
        files: [{ path: 'index.mjs', content: newCode }],
        loaded: { codeSha256: 'deployed-elsewhere' },
      },
    ]);
  });

  it('should show the execution results after Test', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [`POST ${INVOKE_URL}`]: { body: { result: createInvocationResult() } },
    });
    renderApp(DETAIL_PATH);
    await screen.findByLabelText('Code editor for index.mjs');

    // Act
    await user.click(screen.getByRole('button', { name: 'Test (Ctrl+Shift+I)' }));

    // Assert
    const output = await screen.findByRole('region', { name: 'Execution results' });
    expect(output).toHaveTextContent('Status: Succeeded');
    expect(output).toHaveTextContent('Function Logs:');
    expect(output).toHaveTextContent('hello log');
    expect(output).toHaveTextContent(`Request ID: ${createInvocationResult().requestId}`);
    expect(getRequestBodies(fetchMock, 'POST', INVOKE_URL)[0]).toMatchObject({
      invocationType: 'RequestResponse',
    });
  });

  it('should say why the code cannot be shown for a package over the size limit', async () => {
    // Arrange
    mockApi(
      functionPageRoutes(
        detail,
        createFunctionCode({ files: [], editable: false, unavailableReason: 'Too large.' }),
      ),
    );

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByText('The code cannot be shown')).toBeInTheDocument();
    expect(screen.getByText('Too large.')).toBeInTheDocument();
  });

  it('should show the runtime settings and open their edit page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [`PATCH ${functionApiUrl(FUNCTION_NAME, '/configuration')}`]: {
        body: { function: { ...detail, handler: 'app.main' } },
      },
    });
    renderApp(DETAIL_PATH);
    expect(await screen.findByText('index.handler')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const handler = await screen.findByRole('textbox', { name: 'Handler' });
    await user.clear(handler);
    await user.type(handler, 'app.main');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PATCH', functionApiUrl(FUNCTION_NAME, '/configuration')),
    ).toEqual([{ handler: 'app.main' }]);
  });

  it('should report a failed invoke as an error flash', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...functionPageRoutes(detail),
      [`POST ${INVOKE_URL}`]: {
        status: 409,
        body: errorBody('ResourceConflictException', 'The function is currently Pending'),
      },
    });
    renderApp(DETAIL_PATH);
    await screen.findByLabelText('Code editor for index.mjs');

    // Act
    await user.click(screen.getByRole('button', { name: 'Test (Ctrl+Shift+I)' }));

    // Assert
    expect(await screen.findByText('The function is currently Pending')).toBeInTheDocument();
  });
});
