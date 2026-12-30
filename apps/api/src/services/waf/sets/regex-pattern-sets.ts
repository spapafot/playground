import {
  CreateRegexPatternSetCommand,
  DeleteRegexPatternSetCommand,
  GetRegexPatternSetCommand,
  ListRegexPatternSetsCommand,
  type RegexPatternSet,
  type RegexPatternSetSummary,
  type Scope,
  UpdateRegexPatternSetCommand,
} from '@aws-sdk/client-wafv2';
import { mergeList } from '../../shared/merge-edit.js';
import { saveWithLock, type LockedState } from '../save-with-lock.js';
import {
  forBothScopes,
  type GetWafClient,
  listAllPages,
  toDescriptionInput,
  toKeyInput,
  type WafKey,
  withoutMembers,
} from '../waf-common.js';
import { mergeDescription } from './merge-description.js';

export interface RegexPatternSetSummaryDto {
  id: string;
  name: string;
  arn: string;
  scope: Scope;
  description: string | null;
}

export interface RegexPatternSetDto extends RegexPatternSetSummaryDto {
  patterns: string[];
  lockToken: string;
}

export interface CreateRegexPatternSetInput {
  name: string;
  scope: Scope;
  description: string | null;
  patterns: string[];
}

export interface RegexPatternSetContent {
  description: string | null;
  patterns: string[];
}

export interface RegexPatternSetEdit extends RegexPatternSetContent {
  /** What the page was opened with. */
  loaded: RegexPatternSetContent;
}

/** The number of patterns that AWS takes in one set. */
export const MAX_PATTERNS = 10;

function toSummary(
  set: RegexPatternSetSummary | RegexPatternSet,
  scope: Scope,
): RegexPatternSetSummaryDto {
  return {
    id: set.Id ?? '',
    name: set.Name ?? '',
    arn: set.ARN ?? '',
    scope,
    description: set.Description || null,
  };
}

function toPatterns({ RegularExpressionList: list = [] }: RegexPatternSet): string[] {
  return list.map((regex) => regex.RegexString ?? '');
}

/** Adds and removes the user's patterns, and keeps those that somebody else added. */
function changeSet(
  set: RegexPatternSet,
  subject: string,
  edit: RegexPatternSetEdit,
): RegexPatternSet {
  const patterns = mergeList(
    subject,
    { current: toPatterns(set), edited: edit.patterns, loaded: edit.loaded.patterns },
    { most: MAX_PATTERNS },
  );
  const stored = new Map(set.RegularExpressionList?.map((regex) => [regex.RegexString, regex]));
  return {
    ...set,
    Description: mergeDescription(subject, set.Description, edit),
    RegularExpressionList: patterns.map(
      (pattern) => stored.get(pattern) ?? { RegexString: pattern },
    ),
  };
}

export function createRegexPatternSetsService(getClient: GetWafClient) {
  async function readSet(key: WafKey): Promise<LockedState<RegexPatternSet>> {
    const answer = await getClient().send(new GetRegexPatternSetCommand(toKeyInput(key)));
    return { state: answer.RegexPatternSet ?? {}, lockToken: answer.LockToken };
  }

  return {
    listRegexPatternSets(): Promise<RegexPatternSetSummaryDto[]> {
      return forBothScopes((scope) =>
        listAllPages(async (page) => {
          const answer = await getClient().send(
            new ListRegexPatternSetsCommand({ Scope: scope, ...page }),
          );
          const items = answer.RegexPatternSets?.map((set) => toSummary(set, scope));
          return { items, nextMarker: answer.NextMarker };
        }),
      );
    },

    async getRegexPatternSet(key: WafKey): Promise<RegexPatternSetDto> {
      const { state, lockToken } = await readSet(key);
      return {
        ...toSummary(state, key.scope),
        patterns: toPatterns(state),
        lockToken: lockToken ?? '',
      };
    },

    async createRegexPatternSet(
      input: CreateRegexPatternSetInput,
    ): Promise<RegexPatternSetSummaryDto> {
      const { Summary: summary = {} } = await getClient().send(
        new CreateRegexPatternSetCommand({
          Name: input.name,
          Scope: input.scope,
          Description: toDescriptionInput(input.description),
          RegularExpressionList: input.patterns.map((pattern) => ({ RegexString: pattern })),
        }),
      );
      return toSummary(summary, input.scope);
    },

    updateRegexPatternSet(key: WafKey, edit: RegexPatternSetEdit): Promise<void> {
      const subject = `Regex pattern set ${key.name}`;
      return saveWithLock(
        {
          subject,
          read: () => readSet(key),
          write: (set, lockToken) => {
            const settings = withoutMembers(set, ['ARN']);
            return getClient().send(
              new UpdateRegexPatternSetCommand({
                ...settings,
                ...toKeyInput(key),
                RegularExpressionList: set.RegularExpressionList,
                Description: toDescriptionInput(set.Description),
                LockToken: lockToken,
              }),
            );
          },
        },
        (set) => changeSet(set, subject, edit),
      );
    },

    /** Refused while a rule uses it. */
    async deleteRegexPatternSet(key: WafKey): Promise<void> {
      const { lockToken } = await readSet(key);
      await getClient().send(
        new DeleteRegexPatternSetCommand({ ...toKeyInput(key), LockToken: lockToken }),
      );
    },
  };
}

export type RegexPatternSetsService = ReturnType<typeof createRegexPatternSetsService>;
