import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { freshData } from './fresh-data';

function Form({ read }: { read: () => Promise<string> }) {
  const policy = freshData(useQuery({ queryKey: ['policy'], queryFn: read }));
  return <p>{policy === undefined ? 'Loading' : `Form with ${policy}`}</p>;
}

describe('freshData', () => {
  it('should not fill a form from the cache', async () => {
    // Arrange
    const queryClient = new QueryClient();
    queryClient.setQueryData(['policy'], 'the old policy');
    let answer: (policy: string) => void = () => {};
    const read = () => new Promise<string>((resolve) => (answer = resolve));
    render(
      <QueryClientProvider client={queryClient}>
        <Form read={read} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Loading')).toBeVisible();

    // Act
    answer('the current policy');

    // Assert
    expect(await screen.findByText('Form with the current policy')).toBeVisible();
  });
});
