import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { decodeBase64, encodeBase64, toUserData, type UserDataDraft } from './user-data';
import { UserDataField } from './UserDataField';

const GZIP_BYTES = Uint8Array.from([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe, 0x00, 0x80]);
const GZIP_BASE64 = 'H4sIAP/+AIA=';
const SCRIPT = '#!/bin/bash\necho "\u03ba\u03b1\u03bb\u03b7\u03bc\u03ad\u03c1\u03b1"\n';

let sent: string | undefined;

function Form({ initial }: { initial: UserDataDraft }) {
  const [draft, setDraft] = useState(initial);
  sent = toUserData(draft);
  return (
    <UserDataField
      value={draft}
      onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
    />
  );
}

function renderField(initial: Partial<UserDataDraft> = {}) {
  render(<Form initial={{ userData: '', userDataEncoded: false, ...initial }} />);
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  return { user: userEvent.setup(), input, checkbox: screen.getByRole('checkbox') };
}

describe('UserDataField', () => {
  it('should not give the ID of the text area to the file input as well', () => {
    renderField();

    const { id } = screen.getByRole('textbox');

    expect(document.querySelectorAll(`#${id}`)).toHaveLength(1);
  });

  it('should send the exact bytes of a file that is not text', async () => {
    // Arrange
    const { user, input, checkbox } = renderField();

    // Act
    await user.upload(input, new File([GZIP_BYTES], 'init.gz'));

    // Assert
    expect(
      await screen.findByText('init.gz is not a text file, so its content is entered in base64.'),
    ).toBeInTheDocument();
    expect(checkbox).toBeChecked();
    expect(sent).toBe(GZIP_BASE64);
  });

  it('should send a text file as text, also after a binary one', async () => {
    // Arrange
    const { user, input, checkbox } = renderField();
    await user.upload(input, new File([GZIP_BYTES], 'init.gz'));
    await waitFor(() => expect(checkbox).toBeChecked());

    // Act
    await user.upload(input, new File([SCRIPT], 'init.sh'));

    // Assert
    await waitFor(() => expect(checkbox).not.toBeChecked());
    expect(screen.queryByText(/is not a text file/)).not.toBeInTheDocument();
    expect(sent).toBe(encodeBase64(SCRIPT));
  });

  it('should take a file of base64 text as it is when the checkbox is on', async () => {
    // Arrange
    const { user, input, checkbox } = renderField({ userDataEncoded: true });

    // Act
    await user.upload(input, new File([`${GZIP_BASE64}\n`], 'init.b64'));

    // Assert
    await waitFor(() => expect(sent).toBe(GZIP_BASE64));
    expect(checkbox).toBeChecked();
  });

  it('should keep a byte order mark through a round trip', () => {
    // Arrange
    const encoded = encodeBase64(`\ufeff${SCRIPT}`);

    // Act
    const text = decodeBase64(encoded);

    // Assert
    expect(encodeBase64(text ?? '')).toBe(encoded);
  });
});
