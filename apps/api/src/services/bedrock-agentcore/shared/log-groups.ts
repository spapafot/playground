import { z } from 'zod';

const LOG_GROUP_PATTERN = /^[.\-_/#A-Za-z0-9]+$/;

export const logGroupsSchema = z
  .array(z.string().regex(LOG_GROUP_PATTERN, 'Use letters, numbers and . - _ / #'))
  .optional();

interface LogGroupLists {
  logGroupNames?: string[];
  logGroupNamePrefixes?: string[];
}

/** An evaluation finds its traces by the names of log groups or by prefixes, never by both. */
export function hasOneLogGroupList({
  logGroupNames = [],
  logGroupNamePrefixes = [],
}: LogGroupLists): boolean {
  return logGroupNames.length > 0 !== logGroupNamePrefixes.length > 0;
}

export const ONE_LOG_GROUP_LIST = {
  message: 'Send either names or name prefixes of log groups',
  path: ['logGroupNames'],
};
