import { isSameValue } from '../../../utils/changed-fields';
import type { WafJson } from '../waf-types';
import { groupIn, groupsIn, onlyMember } from './json-members';
import {
  buildStatement,
  findStatementErrors,
  hasStatementErrors,
  NEW_STATEMENT,
  parseStatement,
  type StatementDraft,
  type StatementErrors,
} from './statement-draft';

export type Combination = 'one' | 'and' | 'or' | 'not';

/** What the console calls "If a request": one statement, or several with AND or OR. */
export interface CombinedDraft {
  combination: Combination;
  /** One for "one" and "not". */
  statements: StatementDraft[];
}

export const NEW_COMBINED: Readonly<CombinedDraft> = {
  combination: 'one',
  statements: [NEW_STATEMENT],
};

const STATEMENT_OF_COMBINATION = { and: 'AndStatement', or: 'OrStatement' } as const;
const MIN_COMBINED = 2;

export const isSeveral = (combination: Combination): combination is 'and' | 'or' =>
  combination === 'and' || combination === 'or';

/** The statement inside a NOT; null for another kind of statement. */
function innerOfNot(statement: WafJson): WafJson | null {
  const member = onlyMember(statement);
  return member?.[0] === 'NotStatement' ? groupIn(member[1], 'Statement') : null;
}

function parseNegatable(statement: WafJson): StatementDraft | null {
  const inner = innerOfNot(statement);
  const draft = parseStatement(inner ?? statement);
  return draft && { ...draft, isNegated: inner !== null };
}

/** The fields for the statement of a rule. Null when a part of it has no fields. */
export function parseCombined(statement: WafJson): CombinedDraft | null {
  const member = onlyMember(statement);
  const combination = (['and', 'or'] as const).find(
    (name) => STATEMENT_OF_COMBINATION[name] === member?.[0],
  );
  if (!member || !combination) {
    const inner = innerOfNot(statement);
    const draft = parseStatement(inner ?? statement);
    return draft && { combination: inner ? 'not' : 'one', statements: [draft] };
  }
  const statements = groupsIn(member[1], 'Statements').map(parseNegatable);
  return statements.every((draft) => draft !== null) ? { combination, statements } : null;
}

const negated = (statement: WafJson): WafJson => ({ NotStatement: { Statement: statement } });

export function buildCombined({ combination, statements }: CombinedDraft): WafJson {
  if (isSeveral(combination)) {
    const built = statements.map((draft) =>
      draft.isNegated ? negated(buildStatement(draft)) : buildStatement(draft),
    );
    return { [STATEMENT_OF_COMBINATION[combination]]: { Statements: built } };
  }
  const statement = buildStatement(statements[0] ?? NEW_STATEMENT);
  return combination === 'not' ? negated(statement) : statement;
}

/** The draft with another combination. What was typed stays, as far as it still has a place. */
export function withCombination(draft: CombinedDraft, combination: Combination): CombinedDraft {
  const [first = NEW_STATEMENT] = draft.statements;
  if (!isSeveral(combination)) return { combination, statements: [{ ...first, isNegated: false }] };
  if (isSeveral(draft.combination)) return { ...draft, combination };
  const isNegated = draft.combination === 'not';
  return { combination, statements: [{ ...first, isNegated }, NEW_STATEMENT] };
}

export interface CombinedErrors {
  /** By the position of the statement. */
  statements: StatementErrors[];
  tooFew?: string;
}

/** Without errors about what is still as in `opened`, which is stored. */
export function findCombinedErrors(
  { combination, statements }: CombinedDraft,
  opened?: CombinedDraft | null,
): CombinedErrors {
  const isStored = (statement: StatementDraft) =>
    opened?.statements.some((stored) => isSameValue(stored, statement));
  const isStoredLength =
    opened?.combination === combination && opened.statements.length === statements.length;
  const isTooShort = isSeveral(combination) && statements.length < MIN_COMBINED && !isStoredLength;
  return {
    statements: statements.map((statement) =>
      isStored(statement) ? {} : findStatementErrors(statement),
    ),
    tooFew: isTooShort ? 'AND and OR need at least two statements.' : undefined,
  };
}

export function hasCombinedErrors({ statements, tooFew }: CombinedErrors): boolean {
  return Boolean(tooFew) || statements.some(hasStatementErrors);
}
