import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ReservedTags } from './ReservedTags';

describe('ReservedTags', () => {
  it('should show the tags of AWS only', () => {
    // Act
    render(<ReservedTags tags={{ team: 'orders', 'aws:cloudformation:stack-name': 'shop' }} />);

    // Assert
    expect(screen.getByText('aws:cloudformation:stack-name')).toBeVisible();
    expect(screen.getByText('shop')).toBeVisible();
    expect(screen.queryByText('team')).toBeNull();
  });

  it('should show nothing when AWS set no tags', () => {
    const { container } = render(<ReservedTags tags={{ team: 'orders' }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
