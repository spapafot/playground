import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { VpcStateIndicator } from './VpcStateIndicator';

describe('VpcStateIndicator', () => {
  it('should write states as words in either spelling', () => {
    render(
      <>
        <VpcStateIndicator state="pendingAcceptance" />
        <VpcStateIndicator state="create-complete" />
      </>,
    );

    expect(screen.getByText('Pending acceptance')).toBeInTheDocument();
    expect(screen.getByText('Create complete')).toBeInTheDocument();
  });

  it('should show "-" without a state', () => {
    render(<VpcStateIndicator state={null} />);

    expect(screen.getByText('-')).toBeInTheDocument();
  });
});
