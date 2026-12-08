import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { image } from '../volumes/ebs-test-data';

const IMAGE_ID = 'ami-0000000000000004c';

function mockImagesApi() {
  mockApi({
    '/api/ec2/images?scope=self': { body: { images: [] } },
    '/api/ec2/images?scope=public': { body: { images: [image()] } },
    [`/api/ec2/images/${IMAGE_ID}`]: { body: { image: image() } },
  });
}

describe('AmiListPage', () => {
  it('should open on the own AMIs and show the empty state without any', async () => {
    // Arrange
    mockImagesApi();

    // Act
    renderApp(ec2Paths.amis);

    // Assert
    expect(await screen.findByText("You don't own any AMIs in this Region.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Launch instance from AMI' })).toBeDisabled();
  });

  it('should list the public AMIs and launch the selected one', async () => {
    // Arrange
    const user = userEvent.setup();
    mockImagesApi();
    renderApp(ec2Paths.amis);
    await screen.findByText("You don't own any AMIs in this Region.");

    // Act
    await user.click(screen.getByRole('button', { name: /AMI scope/ }));
    await user.click(screen.getByRole('option', { name: 'Public images' }));
    const row = (await screen.findByRole('link', { name: IMAGE_ID })).closest('tr') as HTMLElement;
    await user.click(within(row).getByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Launch instance from AMI' }));

    // Assert
    expect(within(row).getByText('Public')).toBeInTheDocument();
    expect(
      within(row).getByText('/dev/xvda=snap-0000000000000004d:8:true:gp3'),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Launch an instance | EC2 | us-east-1'));
  });
});

describe('AmiDetailPage', () => {
  it('should show the AMI with its block devices', async () => {
    // Arrange
    mockImagesApi();

    // Act
    renderApp(ec2Paths.ami(IMAGE_ID));

    // Assert
    expect(await screen.findByRole('heading', { name: IMAGE_ID })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Block devices/ })).toBeInTheDocument();
    expect(screen.getByText('snap-0000000000000004d')).toBeInTheDocument();
  });
});
