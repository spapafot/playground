import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ExternalLink } from './ExternalLink';

describe('ExternalLink', () => {
  it('should open in a new tab without a referrer and say so to screen readers', () => {
    // Arrange / Act
    render(<ExternalLink href="https://docs.aws.amazon.com/amplify/">Learn more</ExternalLink>);

    // Assert
    const link = screen.getByRole('link', { name: 'Learn more (opens in a new tab)' });
    expect(link).toHaveAttribute('href', 'https://docs.aws.amazon.com/amplify/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('should show no icon by default, as the console inline links', () => {
    // Arrange / Act
    render(<ExternalLink href="https://docs.aws.amazon.com/amplify/">Learn more</ExternalLink>);

    // Assert
    const link = screen.getByRole('link', { name: 'Learn more (opens in a new tab)' });
    expect(link.querySelector('svg')).toBeNull();
    expect(link).not.toHaveClass('amplify-external-link');
  });

  it('should show only its text, so punctuation after the link sits right after it', () => {
    // Arrange / Act
    render(
      <p>
        See the <ExternalLink href="https://docs.aws.amazon.com/amplify/">docs</ExternalLink>.
      </p>,
    );

    // Assert
    expect(screen.getByText(/See the/)).toHaveTextContent(/^See the docs.$/);
  });

  it('should show the external icon when asked', () => {
    // Arrange / Act
    render(
      <ExternalLink href="http://main.d1a2b3c4.localhost:8787/" icon>
        main.d1a2b3c4.localhost
      </ExternalLink>,
    );

    // Assert
    const link = screen.getByRole('link', {
      name: 'main.d1a2b3c4.localhost (opens in a new tab)',
    });
    expect(link).toHaveClass('amplify-external-link');
    expect(link.querySelector('svg')).not.toBeNull();
  });
});
