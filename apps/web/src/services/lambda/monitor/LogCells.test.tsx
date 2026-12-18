import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { LogStreamLink, RequestIdValue, TimestampValue } from './LogCells';

/** The whole pieces of a value: the only places it may break are between them. */
function piecesOf(element: HTMLElement): string[] {
  return [...element.querySelectorAll('.lambda-log-value')].map((piece) => piece.textContent);
}

describe('Monitor log cells', () => {
  it('should let a request ID break after its third hyphen only', () => {
    const { container } = render(<RequestIdValue value="5624e06d-c095-4633-8a09-4d5183e2dfaa" />);

    expect(piecesOf(container)).toEqual(['5624e06d-c095-4633-', '8a09-4d5183e2dfaa']);
  });

  it('should keep a value without three hyphens whole', () => {
    const { container } = render(<RequestIdValue value="request-1" />);

    expect(piecesOf(container)).toEqual(['request-1']);
  });

  it('should let a timestamp break before the time only', () => {
    const { container } = render(<TimestampValue value="2026-11-14T14:50:46.953Z" />);

    expect(piecesOf(container)).toEqual(['2026-11-14', 'T14:50:46.953Z']);
  });

  it('should let a log stream break after its version only', () => {
    const { container } = render(
      <MemoryRouter>
        <LogStreamLink logGroup="/aws/lambda/orders" name="2026/11/14/[$LATEST]abc123" />
      </MemoryRouter>,
    );

    expect(piecesOf(container)).toEqual(['2026/11/14/[$LATEST]', 'abc123']);
  });
});
