import { describe, expect, it } from 'vitest';

import type { ToolConfiguration } from '../catalog/catalog-types';
import { CLOCK_TOOL, WEATHER_TOOL } from './prompt-test-data';
import {
  hasToolsDraftErrors,
  toToolConfiguration,
  toToolsDraft,
  validateToolsDraft,
  withNewTool,
  withoutTool,
  type ToolDraft,
  type ToolsDraft,
} from './prompt-tools';

const BOTH_TOOLS: ToolConfiguration = {
  tools: [WEATHER_TOOL, CLOCK_TOOL],
  toolChoice: { type: 'tool', name: CLOCK_TOOL.name },
};

function withToolChange(draft: ToolsDraft, index: number, changes: Partial<ToolDraft>): ToolsDraft {
  return {
    ...draft,
    tools: draft.tools.map((tool, position) =>
      position === index ? { ...tool, ...changes } : tool,
    ),
  };
}

function withNewToolNamed(configuration: ToolConfiguration, name: string): ToolsDraft {
  const draft = withNewTool(toToolsDraft(configuration));
  return withToolChange(draft, draft.tools.length - 1, { name });
}

describe('prompt tools', () => {
  it('should give the stored tools back when nothing changed', () => {
    expect(toToolConfiguration(toToolsDraft(BOTH_TOOLS))).toEqual(BOTH_TOOLS);
  });

  it('should keep what the dialog does not show when a tool is edited', () => {
    // Arrange
    const draft = withToolChange(toToolsDraft(BOTH_TOOLS), 0, { description: '' });

    // Act
    const [edited] = toToolConfiguration(draft).tools;

    // Assert
    expect(edited).toEqual({ ...WEATHER_TOOL, description: null, strict: true });
  });

  it('should let the tool choice follow a tool that gets another name', () => {
    // Arrange
    const draft = withToolChange(toToolsDraft(BOTH_TOOLS), 1, { name: 'watch' });

    // Assert
    expect(toToolConfiguration(draft).toolChoice).toEqual({ type: 'tool', name: 'watch' });
  });

  it('should ask for a choice when the chosen tool was removed', () => {
    // Arrange
    const draft = toToolsDraft(BOTH_TOOLS);

    // Act
    const errors = validateToolsDraft(withoutTool(draft, draft.tools[1]!.id));

    // Assert
    expect(errors.choice).toBe('Choose how the model uses the tools.');
  });

  it('should need no choice when the last tool was removed', () => {
    // Arrange
    const configuration: ToolConfiguration = {
      tools: [CLOCK_TOOL],
      toolChoice: { type: 'tool', name: CLOCK_TOOL.name },
    };
    const draft = toToolsDraft(configuration);

    // Act
    const emptied = withoutTool(draft, draft.tools[0]!.id);

    // Assert
    expect(hasToolsDraftErrors(validateToolsDraft(emptied))).toBe(false);
    expect(toToolConfiguration(emptied)).toEqual({ tools: [], toolChoice: { type: 'auto' } });
  });

  it.each([
    ['', 'Enter a name.'],
    ['get-weather', /must start with a letter/],
    ['1st', /must start with a letter/],
    ['a'.repeat(65), /up to 64 letters/],
    [CLOCK_TOOL.name, 'Another tool has this name.'],
  ])('should refuse the name "%s" for a new tool', (name, message) => {
    expect(validateToolsDraft(withNewToolNamed(BOTH_TOOLS, name)).tools[2]?.name).toMatch(message);
  });

  it.each(['', '[]', '{', '"text"'])('should refuse the input schema %s', (inputSchema) => {
    // Arrange
    const draft = withToolChange(toToolsDraft(BOTH_TOOLS), 0, { inputSchema });

    // Assert
    expect(validateToolsDraft(draft).tools[0]?.inputSchema).toBe('Enter a JSON object.');
  });

  it('should accept stored tools that it would refuse as new ones', () => {
    // Arrange
    const stored: ToolConfiguration = {
      tools: [{ ...CLOCK_TOOL, inputSchema: ['no object'] }, CLOCK_TOOL],
      toolChoice: { type: 'tool', name: 'gone' },
    };
    const draft = toToolsDraft(stored);

    // Assert
    expect(hasToolsDraftErrors(validateToolsDraft(draft))).toBe(false);
    expect(toToolConfiguration(draft)).toEqual(stored);
  });
});
