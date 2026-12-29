import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../../../../test/test-utils';
import { API } from '../runtime-test-data';
import { AddFileSystemPanel } from './AddFileSystemPanel';

describe('AddFileSystemPanel', () => {
  it('should refuse a bucket when the form was read again with an older platform version', async () => {
    // Arrange
    const user = userEvent.setup();
    const onAdd = vi.fn();
    mockApi({ [API.buckets]: { body: { buckets: [{ name: 'lc-data' }] } } });
    const queryClient = new QueryClient();
    const panel = (offersBuckets: boolean) => (
      <QueryClientProvider client={queryClient}>
        <AddFileSystemPanel
          others={[]}
          offersBuckets={offersBuckets}
          onAdd={onAdd}
          onDismiss={vi.fn()}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(panel(true));
    await user.click(screen.getByRole('radio', { name: 'S3 bucket - new' }));
    await user.click(screen.getByRole('button', { name: /^S3 bucket/ }));
    await user.click(await screen.findByRole('option', { name: 'lc-data' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Mount path' }), {
      target: { value: 'data' },
    });

    // Act
    rerender(panel(false));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByText(/^Choose another type\. An S3 bucket requires/)).toBeVisible();
    await user.click(screen.getByRole('radio', { name: /^Managed session storage/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});
