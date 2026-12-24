import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  ACCOUNT_ID,
  createFunctionDetail,
  functionApiUrl,
  functionArn,
  functionPageRoutes,
} from '../lambda-test-data';
import type { CodeSigningConfig } from './code-signing-api';

const FUNCTION_NAME = 'orders-api';
const CONFIG_ID = 'csc-0123456789abcdef0';
const CONFIG_ARN = `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:code-signing-config:${CONFIG_ID}`;
const PROFILE_ARN = `arn:aws:signer:us-east-1:${ACCOUNT_ID}:/signing-profiles/orders/AbCdEf1234`;
const LIST_URL = '/api/lambda/code-signing-configs';
const CONFIG_URL = `${LIST_URL}/${encodeURIComponent(CONFIG_ARN)}`;
const FUNCTION_CONFIG_URL = functionApiUrl(FUNCTION_NAME, '/code-signing-config');
const config: CodeSigningConfig = {
  id: CONFIG_ID,
  arn: CONFIG_ARN,
  description: 'Release builds',
  signingProfileVersionArns: [PROFILE_ARN],
  untrustedArtifactPolicy: 'Enforce',
  lastModified: '2026-11-14T10:00:00.000Z',
};

describe('CodeSigningConfigListPage', () => {
  it('should delete the selected configuration and confirm it', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [LIST_URL]: () => ({ body: { codeSigningConfigs: isDeleted ? [] : [config] } }),
      [`DELETE ${CONFIG_URL}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/lambda/code-signing-configurations');

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${CONFIG_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete code signing configuration' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`The code signing configuration ${CONFIG_ID} was deleted.`),
    ).toBeVisible();
    expect(await screen.findByText('No code signing configurations')).toBeVisible();
  });
});

describe('CreateCodeSigningConfigPage', () => {
  it('should check the profile version ARN and create the configuration', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${LIST_URL}`]: { status: 201, body: { codeSigningConfig: config } },
      [CONFIG_URL]: { body: { codeSigningConfig: { ...config, functionArns: [] } } },
    });
    renderApp('/lambda/code-signing-configurations/create');
    const profile = await screen.findByRole('textbox', { name: 'Signing profile version ARN 1' });

    // Act
    await user.type(profile, 'orders');
    await user.click(screen.getByRole('button', { name: 'Create configuration' }));
    expect(screen.getByText('Enter the ARN of a signing profile version.')).toBeVisible();
    await user.clear(profile);
    await user.type(profile, PROFILE_ARN);
    await user.click(screen.getByRole('radio', { name: 'Enforce' }));
    await user.click(screen.getByRole('button', { name: 'Create configuration' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: CONFIG_ID })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([
      {
        description: '',
        signingProfileVersionArns: [PROFILE_ARN],
        untrustedArtifactPolicy: 'Enforce',
        tags: {},
      },
    ]);
  });
});

describe('EditCodeSigningConfigPage', () => {
  const EDIT_PATH = `/lambda/code-signing-configurations/${encodeURIComponent(CONFIG_ARN)}/edit`;
  const OTHER_PROFILE_ARN = PROFILE_ARN.replace('orders', 'releases');

  it('should send only the new profiles with the ones that the form opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [CONFIG_URL]: { body: { codeSigningConfig: { ...config, functionArns: [] } } },
      [`PUT ${CONFIG_URL}`]: { body: { codeSigningConfig: config } },
    });
    renderApp(EDIT_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add signing profiles' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Signing profile version ARN 2' }),
      OTHER_PROFILE_ARN,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`The code signing configuration ${CONFIG_ID} was updated.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CONFIG_URL)).toEqual([
      {
        signingProfileVersionArns: [PROFILE_ARN, OTHER_PROFILE_ARN],
        loaded: { signingProfileVersionArns: [PROFILE_ARN] },
      },
    ]);
  });

  it('should close without a request when nothing was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [CONFIG_URL]: { body: { codeSigningConfig: { ...config, functionArns: [] } } },
    });
    renderApp(EDIT_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: CONFIG_ID })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CONFIG_URL)).toEqual([]);
  });
});

describe('CodeSigningConfigDetailPage', () => {
  it('should list the profiles and the functions that use it', async () => {
    mockApi({
      [CONFIG_URL]: {
        body: { codeSigningConfig: { ...config, functionArns: [functionArn(FUNCTION_NAME)] } },
      },
    });

    renderApp(`/lambda/code-signing-configurations/${encodeURIComponent(CONFIG_ARN)}`);

    expect(await screen.findByText(PROFILE_ARN)).toBeVisible();
    expect(screen.getByRole('link', { name: FUNCTION_NAME })).toBeVisible();
  });
});

describe('Function code signing', () => {
  it('should attach the chosen configuration', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(createFunctionDetail(FUNCTION_NAME)),
      [LIST_URL]: { body: { codeSigningConfigs: [config] } },
      [FUNCTION_CONFIG_URL]: { body: { codeSigningConfig: null } },
      [`PUT ${FUNCTION_CONFIG_URL}`]: { status: 204 },
    });
    renderApp(`/lambda/functions/${FUNCTION_NAME}/edit/code-signing`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Code signing configuration/ }));
    await user.click(await screen.findByRole('option', { name: /Release builds/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', FUNCTION_CONFIG_URL)).toEqual([
      { codeSigningConfigArn: CONFIG_ARN },
    ]);
  });
});
