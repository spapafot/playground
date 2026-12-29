import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../../../test/test-utils';
import { AddHookPanel } from './AddHookPanel';
import { FUNCTION_ARN } from './harness-test-data';
import { type HookValues, NEW_HOOK } from './hook-values';

const hook = (name: string): HookValues => ({ ...NEW_HOOK, name, functionArn: FUNCTION_ARN });

describe('AddHookPanel', () => {
  it('should put its changes on the list that was read again while it was open', async () => {
    // Arrange
    const user = userEvent.setup();
    const onSave = vi.fn();
    mockApi({ '/api/lambda/functions': { body: { functions: [] } } });
    const queryClient = new QueryClient();
    const panel = (hooks: HookValues[]) => (
      <QueryClientProvider client={queryClient}>
        <AddHookPanel hooks={hooks} onSave={onSave} onDismiss={vi.fn()} />
      </QueryClientProvider>
    );
    const { rerender } = render(panel([hook('first'), hook('second')]));
    await user.click(screen.getByRole('button', { name: 'Remove Lambda hook 1' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Hook name' }), {
      target: { value: 'renamed' },
    });

    // Act
    rerender(panel([hook('first'), hook('second'), hook('theirs')]));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(onSave).toHaveBeenCalledWith([hook('renamed'), hook('theirs')]);
  });
});
