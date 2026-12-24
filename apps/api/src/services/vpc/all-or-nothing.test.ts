import { describe, expect, it, vi } from 'vitest';
import { applyAllOrNothing } from './all-or-nothing.js';

describe('applyAllOrNothing', () => {
  it('should take nothing back when every change works', async () => {
    const undo = vi.fn();

    await applyAllOrNothing([async () => undo, async () => undo]);

    expect(undo).not.toHaveBeenCalled();
  });

  it('should take back the earlier changes, the newest first, and throw the failure', async () => {
    const log: string[] = [];
    const change = (name: string) => async () => {
      log.push(name);
      return async () => log.push(`undo ${name}`);
    };
    const fail = async () => {
      throw new Error('no such target');
    };

    await expect(applyAllOrNothing([change('a'), change('b'), fail, change('c')])).rejects.toThrow(
      /^no such target$/,
    );

    expect(log).toEqual(['a', 'b', 'undo b', 'undo a']);
  });

  it('should go on taking back after an undo fails, and say so in the message', async () => {
    const firstUndo = vi.fn().mockResolvedValue(undefined);
    const secondUndo = vi.fn().mockRejectedValue(new Error('gone'));
    const fail = async () => {
      throw new Error('no such target');
    };

    await expect(
      applyAllOrNothing([async () => firstUndo, async () => secondUndo, fail]),
    ).rejects.toThrow('no such target. Some changes before the failure could not be taken back.');

    expect(firstUndo).toHaveBeenCalledTimes(1);
  });
});
