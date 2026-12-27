import { QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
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

  describe('when a query is refreshed while it loads for the first time', () => {
    function renderList() {
      const queryClient = createQueryClient();
      const answers: ((value: string) => void)[] = [];
      const read = vi.fn(() => new Promise<string>((resolve) => answers.push(resolve)));
      const query = { queryKey: ['keys'], queryFn: read };
      function List() {
        const { data } = useQuery(query);
        return <p>{data ?? 'Loading'}</p>;
      }
      render(
        <QueryClientProvider client={queryClient}>
          <List />
        </QueryClientProvider>,
      );
      return { queryClient, query, read, answers };
    }

    it('should show the state after the refresh, not that of the first load', async () => {
      const { queryClient, answers } = renderList();

      act(() => void queryClient.invalidateQueries({ queryKey: ['keys'] }));
      await act(async () => answers[0]?.('without the new key'));
      await act(async () => answers[1]?.('with the new key'));

      expect(await screen.findByText('with the new key')).toBeVisible();
    });

    it('should give the new state to code that waits for the first load', async () => {
      const { queryClient, query, answers } = renderList();
      const waiting = queryClient.fetchQuery(query);

      act(() => void queryClient.invalidateQueries({ queryKey: ['keys'] }));
      await act(async () => answers.forEach((answer, index) => answer(`answer ${index + 1}`)));

      await expect(waiting).resolves.toBe('answer 2');
    });

    it('should leave the first load running when nothing is read again', async () => {
      const { queryClient, read, answers } = renderList();

      act(() => void queryClient.invalidateQueries({ queryKey: ['keys'], refetchType: 'none' }));
      await act(async () => answers[0]?.('first'));

      expect(await screen.findByText('first')).toBeVisible();
      expect(read).toHaveBeenCalledTimes(1);
    });

    it('should not disturb the load of another query', async () => {
      const { queryClient, read, answers } = renderList();

      act(() => void queryClient.invalidateQueries({ queryKey: ['roles'] }));
      await act(async () => answers[0]?.('first'));

      expect(await screen.findByText('first')).toBeVisible();
      expect(read).toHaveBeenCalledTimes(1);
    });
  });
});
