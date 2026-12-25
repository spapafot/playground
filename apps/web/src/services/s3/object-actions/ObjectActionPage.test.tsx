import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { FILE_ROW } from '../object-test-data';
import { s3Paths } from '../s3-paths';
import { bucketRoute, mockS3Api } from '../s3-test-utils';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';

const JUMP_LABEL = 'Jump back';

function KeyForm({ rows }: ObjectSelection) {
  const [openedKey] = useState(rows[0]?.key);
  return <p>{`Opened for ${openedKey}`}</p>;
}

function JumpButton() {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>{JUMP_LABEL}</button>;
}

/** Two history entries with the same address: only the router state names the object. */
function selectionEntry(key: string) {
  return {
    pathname: s3Paths.objectAction('demo', 'tags', ''),
    state: { rows: [{ ...FILE_ROW, key }] },
  };
}

describe('ObjectActionPage', () => {
  it('should start the form anew after a history jump to another selection', async () => {
    // Arrange
    const user = userEvent.setup();
    mockS3Api(bucketRoute('demo'));
    render(
      <MemoryRouter
        initialEntries={[selectionEntry('a.txt'), selectionEntry('b.txt')]}
        initialIndex={1}
      >
        <QueryClientProvider client={new QueryClient()}>
          <JumpButton />
          <Routes>
            <Route
              path={s3Paths.objectActionPattern('tags')}
              element={
                <ObjectActionPage>{(selection) => <KeyForm {...selection} />}</ObjectActionPage>
              }
            />
          </Routes>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Opened for b.txt')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: JUMP_LABEL }));

    // Assert
    expect(await screen.findByText('Opened for a.txt')).toBeInTheDocument();
  });
});
