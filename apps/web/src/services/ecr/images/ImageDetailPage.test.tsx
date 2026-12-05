import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { createImage, createRepository, repositoryApiUrl } from '../ecr-test-data';

const repository = createRepository('web');
const image = {
  ...createImage(['v1']),
  manifest: '{"schemaVersion":2,"mediaType":"application/vnd.oci.image.manifest.v1+json"}',
};
const PAGE_PATH = `/ecr/private-registry/repositories/web/images/${encodeURIComponent(image.digest)}`;

describe('ImageDetailPage', () => {
  it('should show the image details, its pull URI and the manifest', async () => {
    // Arrange
    mockApi({
      [repositoryApiUrl('web')]: { body: { repository } },
      [repositoryApiUrl('web', `/images/${encodeURIComponent(image.digest)}`)]: {
        body: { image },
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'v1' })).toBeInTheDocument();
    expect(await screen.findByText('127.0.0.1:9297/web:v1')).toBeInTheDocument();
    expect(screen.getByText(image.digest)).toBeInTheDocument();
    expect(screen.getByText('420.85')).toBeInTheDocument();
    expect(screen.getByLabelText('Image manifest')).toHaveTextContent('"schemaVersion": 2');
  });

  it('should show the not found state for a missing image', async () => {
    // Arrange
    mockApi({ [repositoryApiUrl('web')]: { body: { repository } } });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('Image not found')).toBeInTheDocument();
  });
});
