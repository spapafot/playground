import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import type { SecretValueDraft } from '../secret-value';
import { KeyValueEditor } from './KeyValueEditor';

const TYPED = '{"token":"abc","n":"1"}';

function Harness({
  initial,
  onDraft,
}: {
  initial: SecretValueDraft;
  onDraft: (draft: SecretValueDraft) => void;
}) {
  const [draft, setDraft] = useState(initial);
  return (
    <KeyValueEditor
      draft={draft}
      showErrors={false}
      onChange={(next) => {
        setDraft(next);
        onDraft(next);
      }}
    />
  );
}

describe('KeyValueEditor', () => {
  it('should keep the typed plaintext when the JSON view echoes its formatted text', async () => {
    // Arrange
    const user = userEvent.setup();
    const drafts: SecretValueDraft[] = [];
    render(
      <Harness
        initial={{ tab: 'plaintext', rows: [], plaintext: TYPED }}
        onDraft={(draft) => drafts.push(draft)}
      />,
    );

    // Act: ace reports the shown (formatted) value back after the view switches
    await user.click(screen.getByRole('checkbox', { name: 'View as JSON' }));
    const view = screen.getByLabelText('Plaintext secret value');
    fireEvent.change(view, { target: { value: '{\n  "token": "abc",\n  "n": "1"\n}' } });
    await user.click(screen.getByRole('checkbox', { name: 'View as JSON' }));

    // Assert
    expect(view).toHaveAttribute('readonly');
    expect(drafts).toEqual([]);
    expect(screen.getByLabelText('Plaintext secret value')).toHaveValue(TYPED);
  });

  it('should stay on Key/value and say why when two rows share a key', async () => {
    // Arrange
    const user = userEvent.setup();
    const drafts: SecretValueDraft[] = [];
    render(
      <Harness
        initial={{
          tab: 'key-value',
          rows: [
            { key: 'user', value: 'alice' },
            { key: 'user', value: 'bob' },
          ],
          plaintext: '',
        }}
        onDraft={(draft) => drafts.push(draft)}
      />,
    );

    // Act
    await user.click(screen.getByRole('tab', { name: 'Plaintext' }));

    // Assert
    expect(drafts).toEqual([]);
    expect(screen.getByText(/Two rows have the same secret key/)).toBeVisible();
    expect(screen.getByLabelText('Secret value 2')).toHaveValue('bob');
  });
});
