import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createFunctionCode,
  createFunctionDetail,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';

const FUNCTION_NAME = 'orders-api';
const DETAIL_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const CODE_URL = functionApiUrl(FUNCTION_NAME, '/code');
const PACKAGE_URL = functionApiUrl(FUNCTION_NAME, '/package');
const ARCHITECTURE_URL = functionApiUrl(FUNCTION_NAME, '/architecture');
const RUNTIME_URL = functionApiUrl(FUNCTION_NAME, '/runtime-management');
const RUNTIME_VERSION_ARN = 'arn:aws:lambda:us-east-1::runtime:0123';
const SUCCESS_TEXT = `Successfully updated the function ${FUNCTION_NAME}.`;
const detail = createFunctionDetail(FUNCTION_NAME, { runtimeVersionArn: RUNTIME_VERSION_ARN });
const code = createFunctionCode({
  omittedFiles: [{ path: 'native.node', size: 3, reason: 'binary' }],
});

function apiRoutes() {
  return {
    ...functionPageRoutes(detail, code),
    [`PUT ${CODE_URL}`]: { body: { function: detail } },
    [`PUT ${PACKAGE_URL}`]: { body: { function: detail } },
    [`PUT ${ARCHITECTURE_URL}`]: { body: { function: detail } },
    [`PUT ${RUNTIME_URL}`]: { body: {} },
  };
}

describe('code files', () => {
  it('should deploy a new, a renamed and a deleted file', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes());
    renderApp(DETAIL_PATH);
    await screen.findByLabelText('Code editor for index.mjs');

    // Act
    await user.click(screen.getByRole('button', { name: 'Rename file' }));
    const name = screen.getByRole('textbox', { name: 'File name' });
    await user.clear(name);
    await user.type(name, 'app.mjs');
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    await user.click(screen.getByRole('button', { name: 'New File...' }));
    await user.type(screen.getByRole('textbox', { name: 'File name' }), 'app.mjs');
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByText('app.mjs already exists in the package.')).toBeVisible();
    await user.clear(screen.getByRole('textbox', { name: 'File name' }));
    await user.type(screen.getByRole('textbox', { name: 'File name' }), 'lib/util.mjs');
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByLabelText('Code editor for lib/util.mjs')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'native.node (binary)' }));
    await user.click(screen.getByRole('button', { name: 'Delete file' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete native.node' })).getByRole('button', {
        name: 'Delete',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Deploy (Ctrl+Shift+U)' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CODE_URL)).toEqual([
      {
        loaded: { codeSha256: createFunctionCode().codeSha256 },
        files: [{ path: 'lib/util.mjs', content: '' }],
        renamedPaths: [{ from: 'index.mjs', to: 'app.mjs' }],
        deletedPaths: ['native.node'],
      },
    ]);
  });
});

describe('Update', () => {
  it('should refuse another file type and upload the .zip file as base64', async () => {
    // Arrange
    const user = userEvent.setup({ applyAccept: false });
    const fetchMock = mockApi(apiRoutes());
    renderApp(DETAIL_PATH);
    await user.click(await screen.findByRole('button', { name: 'Update' }));
    await user.click(await screen.findByRole('menuitem', { name: '.zip file' }));
    const dialog = screen.getByRole('dialog', { name: 'Upload a .zip file' });
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!;

    // Act
    await user.upload(input, new File(['text'], 'notes.txt'));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getByText('The file must be a .zip file.')).toBeInTheDocument();
    await user.upload(input, new File(['PK'], 'code.zip', { type: 'application/zip' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', PACKAGE_URL)).toEqual([{ zipFile: btoa('PK') }]);
  });

  it('should send the bucket and key of an S3 URI', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes());
    renderApp(DETAIL_PATH);
    await user.click(await screen.findByRole('button', { name: 'Update' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Amazon S3 location' }));

    // Act
    await user.type(
      screen.getByRole('textbox', { name: 'Amazon S3 link URL' }),
      's3://code-bucket/builds/orders.zip',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', PACKAGE_URL)).toEqual([
      { s3Bucket: 'code-bucket', s3Key: 'builds/orders.zip' },
    ]);
  });

  it('should keep the dialog open with the S3 URI when the update fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...apiRoutes(),
      [`PUT ${PACKAGE_URL}`]: {
        status: 400,
        body: errorBody('InvalidParameterValueException', 'The specified key does not exist.'),
      },
    });
    renderApp(DETAIL_PATH);
    await user.click(await screen.findByRole('button', { name: 'Update' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Amazon S3 location' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Amazon S3 link URL' }),
      's3://code-bucket/missing.zip',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('The specified key does not exist.')).toBeVisible();
    expect(within(dialog).getByRole('textbox', { name: 'Amazon S3 link URL' })).toHaveValue(
      's3://code-bucket/missing.zip',
    );
  });
});

describe('Runtime settings', () => {
  it('should deploy the code again only for a new architecture', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes());
    renderApp(`${DETAIL_PATH}/edit/runtime-settings`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'arm64' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', ARCHITECTURE_URL)).toEqual([
      { architecture: 'arm64' },
    ]);
    expect(
      getRequestBodies(fetchMock, 'PATCH', functionApiUrl(FUNCTION_NAME, '/configuration')),
    ).toEqual([]);
  });

  it('should pin the current runtime version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes());
    renderApp(DETAIL_PATH);

    // Act
    await user.click(
      await screen.findByRole('button', { name: 'Edit runtime management configuration' }),
    );
    await user.click(await screen.findByRole('radio', { name: 'Manual' }));
    expect(screen.getByRole('textbox', { name: 'Runtime version ARN' })).toHaveValue(
      RUNTIME_VERSION_ARN,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', RUNTIME_URL)).toEqual([
      { updateRuntimeOn: 'Manual', runtimeVersionArn: RUNTIME_VERSION_ARN },
    ]);
  });
});
