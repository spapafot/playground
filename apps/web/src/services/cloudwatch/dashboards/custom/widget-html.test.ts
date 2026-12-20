import { describe, expect, it, vi } from 'vitest';

import {
  attachWidgetActions,
  parseActionParams,
  prepareWidgetHtml,
  readFormValues,
  type WidgetAction,
} from './widget-html';

const REBOOT_HTML =
  '<a class="btn">Reboot</a>' +
  '<cwdb-action action="call" endpoint="rebootInstance" display="popup" confirmation="Sure?">' +
  ' { "instanceId": "i-1" } </cwdb-action>';

function parse(document: string): Document {
  return new DOMParser().parseFromString(document, 'text/html');
}

describe('prepareWidgetHtml', () => {
  it('should read a call action and mark the element before it as its trigger', () => {
    // Act
    const prepared = prepareWidgetHtml(REBOOT_HTML);

    // Assert
    expect(prepared.actions).toEqual([
      {
        action: 'call',
        display: 'popup',
        event: 'click',
        confirmation: 'Sure?',
        endpoint: 'rebootInstance',
        content: '{ "instanceId": "i-1" }',
      },
    ]);
    const doc = parse(prepared.document);
    expect(doc.querySelector('cwdb-action')).toBeNull();
    const trigger = doc.querySelector('a.btn');
    expect(trigger?.getAttribute('data-cwdb-action')).toBe('0');
    expect(trigger?.getAttribute('role')).toBe('button');
    expect(trigger?.getAttribute('tabindex')).toBe('0');
  });

  it("should use the docs' defaults and keep an html action's content as HTML", () => {
    const prepared = prepareWidgetHtml(
      '<p>Info</p><cwdb-action><h1>Big title</h1></cwdb-action>' +
        '<span>Hover</span><cwdb-action event="mouseenter" display="popup">More</cwdb-action>' +
        '<b>Next</b><cwdb-action action="call" event="mouseenter" endpoint="f"></cwdb-action>',
    );

    expect(
      prepared.actions.map(({ action, display, event }) => ({ action, display, event })),
    ).toEqual([
      { action: 'html', display: 'widget', event: 'click' },
      { action: 'html', display: 'popup', event: 'mouseenter' },
      // mouseenter is only for html actions
      { action: 'call', display: 'widget', event: 'click' },
    ]);
    expect(prepared.actions[0]?.content).toBe('<h1>Big title</h1>');
    expect(parse(prepared.document).querySelector('span')?.hasAttribute('role')).toBe(false);
  });

  it('should leave an action inside another action for when that HTML is shown', () => {
    const prepared = prepareWidgetHtml(
      '<a>Open</a><cwdb-action display="popup"><a>Inner</a><cwdb-action>Hi</cwdb-action></cwdb-action>',
    );

    expect(prepared.actions).toHaveLength(1);
    expect(prepareWidgetHtml(prepared.actions[0]?.content ?? '').actions).toHaveLength(1);
  });

  it('should remove scripts, event handler attributes and trigger marks the HTML set itself', () => {
    const prepared = prepareWidgetHtml(
      '<script>alert(1)</script><p onclick="alert(2)" data-cwdb-action="0">Hi</p>',
    );

    const paragraph = parse(prepared.document).querySelector('p');
    expect(prepared.document).not.toContain('alert');
    expect(paragraph?.hasAttribute('data-cwdb-action')).toBe(false);
    expect(prepared.actions).toEqual([]);
  });

  it('should add the default styles unless the HTML turns them off', () => {
    const styled = prepareWidgetHtml('<p>Hi</p>').document;
    const plain = prepareWidgetHtml('<div class="cwdb-no-default-styles"></div>').document;

    expect(styled).toContain('.btn-primary');
    expect(plain).not.toContain('.btn-primary');
    expect(plain).toContain('[data-cwdb-action]{cursor:pointer}');
  });
});

describe('attachWidgetActions', () => {
  it('should run the action with the form field values on its event and on Enter', () => {
    // Arrange
    const prepared = prepareWidgetHtml(
      '<input name="region" value="eu-west-1"><input type="checkbox" name="all">' +
        '<input type="checkbox" name="on" value="yes" checked><a class="btn">Go</a>' +
        '<cwdb-action action="call" endpoint="f">{"page": 2}</cwdb-action>',
    );
    const doc = parse(prepared.document);
    const onAction = vi.fn<(action: WidgetAction, forms: Record<string, string>) => void>();

    // Act
    attachWidgetActions(doc, prepared.actions, onAction);
    const trigger = doc.querySelector('a.btn') as HTMLElement;
    trigger.click();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    // Assert
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onAction).toHaveBeenCalledWith(prepared.actions[0], {
      region: 'eu-west-1',
      on: 'yes',
    });
  });

  it('should run a double-click action only on a double click', () => {
    const prepared = prepareWidgetHtml('<p>Row</p><cwdb-action event="dblclick">Hi</cwdb-action>');
    const doc = parse(prepared.document);
    const onAction = vi.fn();
    attachWidgetActions(doc, prepared.actions, onAction);
    const row = doc.querySelector('p') as HTMLElement;

    row.click();
    row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('readFormValues', () => {
  it('should read text fields, selects, text areas and the checked radio button', () => {
    const doc = parse(
      '<input name="a" value="1"><select name="b"><option>x</option><option selected>y</option>' +
        '</select><textarea name="c">z</textarea><input type="radio" name="d" value="p">' +
        '<input type="radio" name="d" value="q" checked><input type="submit" name="e" value="Go">',
    );

    expect(readFormValues(doc)).toEqual({ a: '1', b: 'y', c: 'z', d: 'q' });
  });
});

describe('parseActionParams', () => {
  it('should read a JSON object and refuse anything else', () => {
    expect(parseActionParams('')).toEqual({});
    expect(parseActionParams('{"page": 2}')).toEqual({ page: 2 });
    expect(parseActionParams('[1]')).toBeNull();
    expect(parseActionParams('{page: 2}')).toBeNull();
  });
});
