import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { DeploymentCard } from './DeploymentCard';

describe('DeploymentCard', () => {
  it('should open with Enter and Space when it is clickable', async () => {
    // Arrange
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <DeploymentCard status="success" onClick={onClick} ariaLabel="View app">
        my-site
      </DeploymentCard>,
    );
    const card = screen.getByRole('group', { name: 'View app' });

    // Act
    card.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');

    // Assert
    expect(onClick).toHaveBeenCalledTimes(2);
    expect(card).toHaveClass(
      'amplify-deployment-card--success',
      'amplify-deployment-card--isClickable',
    );
  });

  it('should leave clicks on its own links to the links', async () => {
    // Arrange
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <DeploymentCard status="success" onClick={onClick} ariaLabel="View app">
        <a href="#domain">Visit</a>
      </DeploymentCard>,
    );

    // Act
    await user.click(screen.getByRole('link', { name: 'Visit' }));

    // Assert
    expect(onClick).not.toHaveBeenCalled();
  });

  it('should not be focusable when it has no click handler', () => {
    // Arrange / Act
    render(<DeploymentCard status="neutral">my-site</DeploymentCard>);

    // Assert
    expect(screen.getByText('my-site').closest('.amplify-deployment-card')).not.toHaveAttribute(
      'tabindex',
    );
  });
});
