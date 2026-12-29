import { describe, expect, it } from 'vitest';

import { stateDefinition } from './state-definition';

const DEFINITION = JSON.stringify({
  StartAt: 'Both',
  States: {
    Both: {
      Type: 'Parallel',
      Branches: [
        { StartAt: 'Left', States: { Left: { Type: 'Pass', End: true } } },
        {
          StartAt: 'Each',
          States: {
            Each: {
              Type: 'Map',
              ItemProcessor: { StartAt: 'Send', States: { Send: { Type: 'Task' } } },
            },
          },
        },
      ],
    },
  },
});

describe('stateDefinition', () => {
  it.each([
    ['Left', { Type: 'Pass', End: true }],
    ['Send', { Type: 'Task' }],
  ])('should find the state %s inside another state', (name, state) => {
    expect(JSON.parse(stateDefinition(DEFINITION, name) ?? '')).toEqual(state);
  });

  it('should have nothing for a state that the definition does not have', () => {
    expect(stateDefinition(DEFINITION, 'toString')).toBeNull();
  });

  it('should have nothing for a definition that cannot be read', () => {
    expect(stateDefinition('{', 'Left')).toBeNull();
  });
});
