import { describe, expect, it } from 'vitest';

import { another, type FieldTexts, type FormUnit, named, rebaseForm } from './rebase-form';

interface Values {
  note: string;
  type: 'NONE' | 'TOKEN';
  url: string;
  clients: string[];
}

const TEXTS: FieldTexts<Values> = {
  note: another('note'),
  type: named('Authorization'),
  url: named('URL'),
  clients: named('Clients'),
};
const UNITS: FormUnit<Values>[] = [{ kind: 'type', fields: ['url', 'clients'] }];
const OPENED: Values = { note: 'a', type: 'TOKEN', url: 'https://old', clients: ['app'] };

function rebase(edits: Partial<Values>, elsewhere: Partial<Values>) {
  return rebaseForm(OPENED, { ...OPENED, ...edits }, { ...OPENED, ...elsewhere }, TEXTS, UNITS);
}

describe('rebaseForm', () => {
  it('should take over what changed elsewhere and keep what the user entered', () => {
    expect(rebase({ clients: ['mine'] }, { url: 'https://new', note: 'b' })).toEqual({
      values: { note: 'b', type: 'TOKEN', url: 'https://new', clients: ['mine'] },
      replaced: [],
    });
  });

  it('should name the stored values that the next save replaces', () => {
    const { replaced } = rebase(
      { clients: ['mine'], url: 'https://mine', note: 'c' },
      { clients: [], url: 'https://new', note: 'b' },
    );
    expect(replaced).toEqual(['another note', 'URL https://new', 'no Clients']);
  });

  it('should name nothing when both made the same change', () => {
    expect(rebase({ url: 'https://new' }, { url: 'https://new' }).replaced).toEqual([]);
  });

  it('should keep the whole unit of the user when it was given another kind elsewhere', () => {
    expect(rebase({ clients: ['mine'] }, { type: 'NONE', url: '', clients: [] })).toEqual({
      values: { ...OPENED, clients: ['mine'] },
      replaced: ['Authorization NONE'],
    });
  });

  it('should take over another kind when the user changed nothing in the unit', () => {
    const elsewhere = { type: 'NONE', url: '', clients: [] } as const;
    expect(rebase({ note: 'c' }, { ...elsewhere, clients: [] })).toEqual({
      values: { note: 'c', type: 'NONE', url: '', clients: [] },
      replaced: [],
    });
  });
});
