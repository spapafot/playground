import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../cognito-test-data';
import { poolsApiUrls } from './pools-test-data';

const SECURITY_PATH = `/cognito/user-pools/${TEST_POOL_ID}/settings/user-pool-security`;
const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/test-key';

describe('UserPoolSecurityPage', () => {
  it('should show deletion protection and the encryption key', async () => {
    mockApi({ [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } } });

    renderApp(SECURITY_PATH);

    expect(await screen.findByText('Inactive')).toBeInTheDocument();
    expect(screen.getByText('AWS owned key')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit deletion protection' })).toBeInTheDocument();
  });

  it('should show a customer managed key with its ARN', async () => {
    mockApi({
      [cognitoApiUrls.userPool()]: {
        body: {
          userPool: createUserPoolDetail({
            deletionProtection: 'ACTIVE',
            keyConfiguration: { keyType: 'CUSTOMER_MANAGED_KEY', kmsKeyArn: KMS_KEY_ARN },
          }),
        },
      },
    });

    renderApp(SECURITY_PATH);

    expect(await screen.findByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Customer managed key')).toBeInTheDocument();
    expect(screen.getByText(KMS_KEY_ARN)).toBeInTheDocument();
  });

  it('should activate deletion protection on its edit page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [`PUT ${poolsApiUrls.deletionProtection()}`]: { status: 204 },
    });
    renderApp(SECURITY_PATH);
    await user.click(await screen.findByRole('button', { name: 'Edit deletion protection' }));
    await screen.findByRole('heading', { level: 1, name: 'Edit deletion protection' });
    expect(document.title).toBe(
      'Edit deletion protection | lc-cog-test-pool | Cognito | us-east-1',
    );

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Activate deletion protection/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Deletion protection for user pool lc-cog-test-pool updated.'),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: /User pool security/ }),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', poolsApiUrls.deletionProtection())).toEqual([
      { deletionProtection: 'ACTIVE' },
    ]);
  });

  it('should encrypt the pool with a customer managed key, by its ARN', async () => {
    // Arrange
    const user = userEvent.setup();
    const encryptionUrl = `${cognitoApiUrls.userPool()}/encryption`;
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
      [`PUT ${encryptionUrl}`]: { status: 204 },
      '/api/kms/keys?manager=customer': { body: { keys: [] } },
    });
    renderApp(SECURITY_PATH);
    await user.click(await screen.findByRole('button', { name: 'Edit encryption at rest' }));

    // Act
    await user.click(await screen.findByRole('radio', { name: /Customer managed key/ }));
    const keyField = screen.getByRole('combobox', { name: 'AWS KMS key' });
    await user.type(keyField, 'alias/lc-cog');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/does not take a key ID or an alias/)).toBeVisible();
    await user.clear(keyField);
    await user.type(keyField, KMS_KEY_ARN);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/Encryption at rest for user pool .* updated/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', encryptionUrl)).toEqual([
      { keyType: 'CUSTOMER_MANAGED_KEY', kmsKeyArn: KMS_KEY_ARN },
    ]);
  });

  it('should send nothing when deletion protection did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    });
    renderApp(SECURITY_PATH);
    await user.click(await screen.findByRole('button', { name: 'Edit deletion protection' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /User pool security/ });
    expect(getRequestBodies(fetchMock, 'PUT', poolsApiUrls.deletionProtection())).toEqual([]);
  });
});
