import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../test/test-utils';
import { S3LocationField } from './S3LocationField';

describe('S3LocationField', () => {
  it('should open the bucket browser without submitting the surrounding form', async () => {
    // Arrange
    mockApi({
      '/api/bedrock/s3-buckets': { body: { buckets: [{ name: 'data', createdAt: null }] } },
    });
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <form onSubmit={onSubmit}>
          <S3LocationField serviceId="bedrock" value="" onChange={vi.fn()} ariaLabel="Input data" />
        </form>
      </QueryClientProvider>,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Browse S3' }));

    // Assert
    expect(await screen.findByRole('radio', { name: 'data' })).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
