import { describe, expect, it } from 'vitest';

import type { ToolConfiguration } from '../catalog/catalog-types';
import { CLOCK_TOOL, NO_TOOLS, WEATHER_TOOL } from './prompt-test-data';
import { exampleToolsText, parseToolConfiguration, toolConfigurationText } from './prompt-tools';

const BOTH_TOOLS: ToolConfiguration = {
  tools: [WEATHER_TOOL, CLOCK_TOOL],
  toolChoice: { type: 'tool', name: CLOCK_TOOL.name },
};

function toolsText(toolSpecs: object[], toolChoice?: object): string {
  return JSON.stringify({ toolChoice, tools: toolSpecs.map((toolSpec) => ({ toolSpec })) });
}

function toolSpec(changes: object = {}): object {
  return { name: 'watch', inputSchema: { json: { type: 'object' } }, ...changes };
}

describe('prompt tools', () => {
  it('should show the tools as the Converse API takes them', () => {
    expect(JSON.parse(toolConfigurationText(BOTH_TOOLS))).toEqual({
      toolChoice: { tool: { name: 'clock' } },
      tools: [
        {
          toolSpec: {
            name: 'get_weather',
            description: 'The weather in a city',
            inputSchema: { json: WEATHER_TOOL.inputSchema },
            strict: true,
          },
        },
        { toolSpec: { name: 'clock', inputSchema: { json: { type: 'object' } } } },
      ],
    });
  });

  it('should give the stored tools back when nothing changed', () => {
    expect(parseToolConfiguration(toolConfigurationText(BOTH_TOOLS), BOTH_TOOLS)).toEqual({
      toolConfiguration: BOTH_TOOLS,
    });
  });

  it('should take the example', () => {
    expect(parseToolConfiguration(exampleToolsText(), NO_TOOLS).error).toBeUndefined();
  });

  it.each(['', '  ', '{"tools":[]}'])('should have no tools for the text "%s"', (text) => {
    expect(parseToolConfiguration(text, BOTH_TOOLS)).toEqual({ toolConfiguration: NO_TOOLS });
  });

  it('should let the model choose when the JSON names no choice', () => {
    expect(
      parseToolConfiguration(toolsText([toolSpec()]), NO_TOOLS).toolConfiguration?.toolChoice,
    ).toEqual({ type: 'auto' });
  });

  it.each([
    ['[]', /list of "tools"/],
    ['{', /list of "tools"/],
    ['{"tools":[{}]}', 'Tool 1 needs a "toolSpec".'],
    [toolsText([toolSpec({ name: undefined })]), 'Tool 1 needs a "name".'],
    [toolsText([toolSpec({ name: 'get-weather' })]), /must start with a letter/],
    [toolsText([toolSpec({ name: '1st' })]), /must start with a letter/],
    [toolsText([toolSpec({ name: 'a'.repeat(65) })]), /up to 64 letters/],
    [toolsText([toolSpec({ description: '' })]), /"description" of watch/],
    [toolsText([toolSpec({ inputSchema: {} })]), /"inputSchema" of watch/],
    [toolsText([toolSpec({ inputSchema: { json: ['text'] } })]), /"inputSchema" of watch/],
    [toolsText([toolSpec({ strict: 'yes' })]), '"strict" of watch must be true or false.'],
    [toolsText([toolSpec({ inputschema: {} })]), 'tool 1 has the unknown key "inputschema"'],
    [
      toolsText([toolSpec({ inputSchema: { json: {}, type: 'object' } })]),
      'The "inputSchema" of watch has the unknown key "type".',
    ],
    [
      JSON.stringify({ tools: [{ toolSpec: toolSpec(), cachePoint: {} }] }),
      'Tool 1 has the unknown key "cachePoint".',
    ],
    ['{"tools":[],"toolchoice":{}}', 'The JSON has the unknown key "toolchoice".'],
    [toolsText([toolSpec(), toolSpec()]), 'Two tools have the name watch.'],
    [toolsText([toolSpec()], { tool: { name: 'clock' } }), /names the tool clock/],
    [toolsText([toolSpec()], { all: {} }), /"toolChoice" takes one of/],
  ])('should refuse %s', (text, message) => {
    expect(parseToolConfiguration(text, NO_TOOLS).error).toMatch(message);
  });

  it('should refuse a choice whose tool was removed', () => {
    // Arrange
    const text = toolConfigurationText({ ...BOTH_TOOLS, tools: [WEATHER_TOOL] });

    // Assert
    expect(parseToolConfiguration(text, BOTH_TOOLS).error).toMatch(/names the tool clock/);
  });

  it('should accept stored tools that it would refuse as new ones', () => {
    // Arrange
    const stored: ToolConfiguration = {
      tools: [{ ...CLOCK_TOOL, inputSchema: ['no object'] }, CLOCK_TOOL],
      toolChoice: { type: 'tool', name: 'gone' },
    };

    // Assert
    expect(parseToolConfiguration(toolConfigurationText(stored), stored)).toEqual({
      toolConfiguration: stored,
    });
  });
});
