import { describe, expect, it } from 'vitest';

import { addPartitionFolders, buildPartitionQuery, parsePartitionQuery } from './partition-query';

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
    { name: 'day-of', expression: '.date[0:10]' },
  ];

  it('should make a query that reads as the same keys again', () => {
    const query = buildPartitionQuery(keys);

    expect(query).toBe('{"team":.team,"day-of":.date[0:10]}');
    expect(parsePartitionQuery(query)).toEqual([
      { name: 'team', expression: '.team' },
      { name: 'day-of', expression: '.date[0:10]' },
    ]);
  });

  it.each(['team', '1st', 'day-of', 'def', 'reduce'])(
    'should quote the key %s, because jq takes not every name without quotation marks',
    (name) => {
      const keys = [{ name, expression: '.team' }];

      const query = buildPartitionQuery(keys);

      expect(query).toBe(`{"${name}":.team}`);
      expect(parsePartitionQuery(query)).toEqual(keys);
    },
  );

  it.each([
    ['', '!{partitionKeyFromQuery:team}/!{partitionKeyFromQuery:day-of}/'],
    [
      'data/team=!{partitionKeyFromQuery:team}',
      'data/team=!{partitionKeyFromQuery:team}/!{partitionKeyFromQuery:day-of}/',
    ],
  ])('should add the folders that the prefix "%s" does not have yet', (prefix, result) => {
    expect(addPartitionFolders(prefix, keys)).toBe(result);
    expect(addPartitionFolders(result, keys)).toBe(result);
  });
});
