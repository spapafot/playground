import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { ServiceRoute } from '../services/types';
import { RoutePage } from './RoutePage';

const JUMP_LABEL = 'Jump back';

function NoteForm() {
  return <input aria-label="Note" />;
}

function JumpButton() {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>{JUMP_LABEL}</button>;
}

/** Types a note at the second address, jumps to the first one and reads the note there. */
async function readNoteAfterJump(
  route: Partial<ServiceRoute>,
  [first, second]: [string, string],
): Promise<string> {
  const user = userEvent.setup();
  const fullRoute: ServiceRoute = {
    path: '/buckets/:bucket/:item?',
    component: NoteForm,
    pageTitle: () => 'Note',
    breadcrumbs: () => [],
    ...route,
  };
  render(
    <MemoryRouter initialEntries={[first, second]} initialIndex={1}>
      <JumpButton />
      <Routes>
        <Route path={fullRoute.path} element={<RoutePage route={fullRoute} />} />
      </Routes>
    </MemoryRouter>,
  );
  await user.type(screen.getByLabelText('Note'), 'typed');
  await user.click(screen.getByRole('button', { name: JUMP_LABEL }));
  return screen.getByLabelText<HTMLInputElement>('Note').value;
}

describe('RoutePage', () => {
  it('should start anew for another resource', async () => {
    // Act
    const note = await readNoteAfterJump({}, ['/buckets/photos', '/buckets/logs']);

    // Assert
    expect(note).toBe('');
  });

  it('should start a form anew when its query names another resource', async () => {
    // Act
    const note = await readNoteAfterJump({ closesNavigation: true }, [
      '/buckets/photos?key=a.txt',
      '/buckets/photos?key=b.txt',
    ]);

    // Assert
    expect(note).toBe('');
  });

  it('should keep a page open when only its tab in the query changes', async () => {
    // Act
    const note = await readNoteAfterJump({}, [
      '/buckets/photos?tab=objects',
      '/buckets/photos?tab=permissions',
    ]);

    // Assert
    expect(note).toBe('typed');
  });

  it('should keep a page open when it changes one of its inner parameters itself', async () => {
    // Act
    const note = await readNoteAfterJump(
      { closesNavigation: true, innerParams: ['item', 'mode'] },
      ['/buckets/photos/first?mode=one', '/buckets/photos/second?mode=two'],
    );

    // Assert
    expect(note).toBe('typed');
  });
});
