import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';

describe('CreateVpcWorkflowPage', () => {
  it('should explain that there is nothing to show when opened without a run', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(vpcPaths.createVpcWorkflow);

    // Assert
    expect(await screen.findByText('No workflow to show')).toBeInTheDocument();
    const notice = screen.getByText(/are shown right after Create VPC runs them/);
    expect(within(notice).getByRole('link', { name: 'Your VPCs' })).toHaveAttribute(
      'href',
      '/vpc/vpcs',
    );
    expect(screen.queryByRole('button', { name: 'View VPC' })).toBeNull();
  });
});
