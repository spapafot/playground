import { describe, expect, it } from 'vitest';

import { createParameter } from '../groups-test-data';
import { compareParameters, matchesComparedParameter } from './compare-parameters';

describe('compareParameters', () => {
  it('should list the parameters of both groups with the value in each', () => {
    const first = [
      createParameter('work_mem', { value: '4096' }),
      createParameter('jit', { value: '1' }),
      createParameter('old_setting', { value: null }),
    ];
    const second = [
      createParameter('work_mem', { value: '8192' }),
      createParameter('jit', { value: '1' }),
      createParameter('new_setting', { value: 'on' }),
    ];

    const compared = compareParameters(first, second);

    expect(
      compared.map(({ name, first: one, second: two, isDifferent }) => [
        name,
        one,
        two,
        isDifferent,
      ]),
    ).toEqual([
      ['work_mem', '4096', '8192', true],
      ['jit', '1', '1', false],
      ['old_setting', null, undefined, true],
      ['new_setting', undefined, 'on', true],
    ]);
  });

  it('should find a parameter by its name and by its value in either group', () => {
    const [parameter] = compareParameters(
      [createParameter('work_mem', { value: '4096', description: null })],
      [createParameter('work_mem', { value: '8192', description: null })],
    );
    if (!parameter) throw new Error('No parameter compared');

    expect(matchesComparedParameter(parameter, 'WORK')).toBe(true);
    expect(matchesComparedParameter(parameter, '4096')).toBe(true);
    expect(matchesComparedParameter(parameter, '8192')).toBe(true);
    expect(matchesComparedParameter(parameter, 'jit')).toBe(false);
  });
});
