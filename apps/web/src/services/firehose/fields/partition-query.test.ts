import { describe, expect, it } from 'vitest';

import { buildPartitionPrefix, buildPartitionQuery, parsePartitionQuery } from './partition-query';

describe('parsePartitionQuery', () => {
  it.each([
    ['{team:.team}', [{ name: 'team', expression: '.team' }]],
    [
      '{ team: .team, "day-of": .date[0:10] }',
      [
        { name: 'team', expression: '.team' },
        { name: 'day-of', expression: '.date[0:10]' },
      ],
    ],
    [
      '{label:(.a | join(",")),kind:(if .b then "x,}" else "\\"" end)}',
      [
        { name: 'label', expression: '(.a | join(","))' },
        { name: 'kind', expression: '(if .b then "x,}" else "\\"" end)' },
      ],
    ],
  ])('should read the keys of %s', (query, keys) => {
    expect(parsePartitionQuery(query)).toEqual(keys);
  });

  it.each(['.team', '{team}', '{(.a):.b}', '{team:.team', '{a:(.b}', '{} | {a:.b}'])(
    'should answer null for %s, which is no plain list of keys',
    (query) => {
      expect(parsePartitionQuery(query)).toBeNull();
    },
  );
});

describe('the texts made from the keys', () => {
  const keys = [
    { name: ' team ', expression: ' .team ' },
    { name: 'year', expression: '.date[0:4]' },
  ];

  it('should make the query and the prefix', () => {
    expect(buildPartitionQuery(keys)).toBe('{team:.team,year:.date[0:4]}');
    expect(buildPartitionPrefix(keys)).toBe(
      '!{partitionKeyFromQuery:team}/!{partitionKeyFromQuery:year}/',
    );
  });
});
