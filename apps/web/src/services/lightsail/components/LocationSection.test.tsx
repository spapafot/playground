import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../../../test/test-utils';
import { renderWithProviders } from '../../ec2/components/ec2-component-test-utils';
import { catalogRoutes } from '../lightsail-test-data';
import { LocationSection } from './LocationSection';

describe('LocationSection', () => {
  it('should change the zone without submitting the surrounding form', async () => {
    // Arrange
    mockApi(catalogRoutes);
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const onZoneChange = vi.fn();
    renderWithProviders(
      <form onSubmit={onSubmit}>
        <LocationSection
          title="Instance location"
          resourceLabel="instance"
          zone="us-east-1a"
          onZoneChange={onZoneChange}
        />
      </form>,
    );
    await screen.findByText('You are creating this instance in Virginia, Zone A (us-east-1a)');

    // Act
    await user.click(
      screen.getByRole('button', { name: 'Change AWS Region and Availability Zone' }),
    );
    await user.click(await screen.findByText('Zone C'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    // Assert
    expect(onZoneChange).toHaveBeenCalledWith('us-east-1c');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('should leave out the change button for a Region-wide resource', async () => {
    mockApi(catalogRoutes);

    renderWithProviders(<LocationSection title="Bucket location" resourceLabel="bucket" />);

    expect(
      await screen.findByText('You are creating this bucket in Virginia, all zones (us-east-1)'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Change AWS Region and Availability Zone' }),
    ).not.toBeInTheDocument();
  });
});
