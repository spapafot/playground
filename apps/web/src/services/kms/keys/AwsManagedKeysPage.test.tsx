import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { AWS_KEY_ID, createKey, kmsApiUrls } from '../kms-test-data';

const awsRdsKey = createKey(AWS_KEY_ID, { aliases: ['aws/rds'], keyManager: 'AWS' });

describe('AwsManagedKeysPage', () => {
  it('should list the AWS managed keys with links to their view-only pages', async () => {
    // Arrange
    mockApi({ [kmsApiUrls.awsKeys]: { body: { keys: [awsRdsKey] } } });

    // Act
    renderApp('/kms/defaultKeys');

    // Assert
    expect(await screen.findByRole('link', { name: 'aws/rds' })).toHaveAttribute(
      'href',
      `/kms/defaultKeys/${AWS_KEY_ID}`,
    );
    expect(screen.getByRole('button', { name: `Copy key ID ${AWS_KEY_ID}` })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Status/ })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Key type/ })).not.toBeInTheDocument();
  });

  it('should offer no key actions', async () => {
    // Arrange
    mockApi({ [kmsApiUrls.awsKeys]: { body: { keys: [awsRdsKey] } } });

    // Act
    renderApp('/kms/defaultKeys');

    // Assert
    await screen.findByRole('link', { name: 'aws/rds' });
    expect(screen.queryByRole('button', { name: 'Key actions' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create key' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('should list the service in the side navigation with the two key lists', async () => {
    // Arrange
    mockApi({ [kmsApiUrls.awsKeys]: { body: { keys: [] } } });

    // Act
    renderApp('/kms/defaultKeys');

    // Assert
    await screen.findByText('Empty Resources');
    const navigation = screen.getByRole('navigation', { name: 'Service navigation' });
    expect(navigation).toHaveTextContent('Key Management Service (KMS)');
    expect(navigation).toHaveTextContent('AWS managed keys');
    expect(navigation).toHaveTextContent('Customer managed keys');
    expect(navigation).not.toHaveTextContent('Keys shared with me');
  });
});
