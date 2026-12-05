import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { armImage, image, windowsImage } from '../volumes/ebs-test-data';

const AL2023_TITLE = 'al2023-ami-2023.8.20251104.0-kernel-6.18';

function mockCatalogApi() {
  mockApi({
    '/api/ec2/images?scope=public': { body: { images: [image(), armImage(), windowsImage()] } },
    '/api/ec2/images?scope=self': { body: { images: [] } },
  });
}

describe('AmiCatalogPage', () => {
  it('should show one card per product with its architecture variants', async () => {
    // Arrange
    mockCatalogApi();

    // Act
    renderApp(ec2Paths.amiCatalog);

    // Assert
    expect(await screen.findByText(AL2023_TITLE)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Quick Start AMIs \(2\)/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /My AMIs \(0\)/ })).toBeInTheDocument();
    expect(screen.getByText('All products (2 filtered, 2 unfiltered)')).toBeInTheDocument();
    expect(
      screen.getByText(
        'ami-0000000000000004c (64-bit (x86), uefi-preferred) / ami-0000000000000004e (64-bit (Arm), uefi)',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Launch Instance with AMI' })).toBeDisabled();
  });

  it('should narrow the cards with Refine results', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCatalogApi();
    renderApp(ec2Paths.amiCatalog);
    await screen.findByText(AL2023_TITLE);

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'All Windows' }));

    // Assert
    expect(screen.getByText('All products (1 filtered, 2 unfiltered)')).toBeInTheDocument();
    expect(screen.queryByText(AL2023_TITLE)).not.toBeInTheDocument();
  });

  it('should launch the selected architecture of the selected card', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCatalogApi();
    renderApp(ec2Paths.amiCatalog);
    await screen.findByText(AL2023_TITLE);

    // Act
    await user.click(screen.getByRole('radio', { name: '64-bit (Arm), uefi' }));
    await user.click(screen.getByRole('button', { name: `Select ${AL2023_TITLE}` }));
    await user.click(screen.getByRole('button', { name: 'Launch Instance with AMI' }));

    // Assert
    await waitFor(() => expect(document.title).toBe('Launch an instance | EC2 | us-east-1'));
  });
});
