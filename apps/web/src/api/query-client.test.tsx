import { QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ApiError } from './client';
import { createQueryClient } from './query-client';

function Page({ read, refusal }: { read: () => Promise<string>; refusal: ApiError }) {
  const setting = useQuery({ queryKey: ['setting'], queryFn: read });
  const save = useMutation({ mutationFn: () => Promise.reject(refusal) });
  return (
    <>
      <p>{setting.data ?? 'Loading'}</p>
      <button onClick={() => save.mutate()}>Save</button>
      <p>{save.isError && 'Refused'}</p>
    </>
  );
}

async function saveWith(refusal: ApiError) {
  const user = userEvent.setup();
  const read = vi.fn().mockResolvedValueOnce('opened').mockResolvedValue('changed elsewhere');
  render(
    <QueryClientProvider client={createQueryClient()}>
      <Page read={read} refusal={refusal} />
    </QueryClientProvider>,
  );
  await screen.findByText('opened');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await screen.findByText('Refused');
  return read;
}

describe('createQueryClient', () => {
  it('should read the page again when a save was refused because of a change elsewhere', async () => {
    await saveWith(new ApiError(409, 'ChangedSinceOpened', 'The policy changed.'));

    expect(await screen.findByText('changed elsewhere')).toBeVisible();
  });

  it('should not read again after another error', async () => {
    const read = await saveWith(new ApiError(400, 'ValidationException', 'Not valid.'));

    expect(read).toHaveBeenCalledTimes(1);
    expect(screen.getByText('opened')).toBeVisible();
  });
});
