import { MAX_TTL_SECONDS } from '../records/record-form';
import { isZoneRecord, recordKey } from '../records/record-names';
import { checkValues } from '../records/record-values';
import { type NewRecord, RECORD_TYPES, type RecordType } from '../route53-types';
import { type Entry, readEntries, type Token, ZoneFileError } from './zone-file-tokens';

export interface ZoneFileProblem {
  line: number;
  message: string;
}

export interface ParsedZoneFile {
  records: NewRecord[];
  /** The lines that can't be imported. Without a problem all records are complete. */
  problems: ZoneFileProblem[];
  /** The NS and SOA records of the zone itself, which Route 53 made with the zone. */
  skippedCount: number;
}

/** What Route 53 takes in one change. A record counts once for each of its values. */
const MAX_VALUES_PER_CHANGE = 1000;
const MAX_CHARACTERS_PER_CHANGE = 32_000;
const MAX_BYTE = 255;
const CLASS_PATTERN = /^(IN|CH|HS|CS)$/i;
const TTL_PATTERN = /^(\d+|(\d+[smhdw])+)$/i;
const SECONDS_BY_UNIT: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86_400, w: 604_800 };
/** Which words of a value are names. A name without a dot at its end belongs to the origin. */
const NAME_POSITIONS: Partial<Record<RecordType, number>> = {
  CNAME: 0,
  NS: 0,
  PTR: 0,
  MX: 1,
  SRV: 3,
  NAPTR: 5,
  HTTPS: 1,
  SVCB: 1,
};
/** Words that Route 53 wants in quotation marks, which a zone file can leave out. */
const QUOTED_POSITIONS: Partial<Record<RecordType, readonly number[]>> = {
  CAA: [2],
  NAPTR: [2, 3, 4],
};
/** From this word on, blanks only break up one long number. */
const JOINED_FROM: Partial<Record<RecordType, number>> = { DS: 3, TLSA: 3, SSHFP: 2 };

function isRecordType(text: string): text is RecordType {
  return (RECORD_TYPES as readonly string[]).includes(text);
}

function readTtl(token: Token): number {
  const text = token.text.toLowerCase();
  const seconds = /^\d+$/.test(text)
    ? Number(text)
    : [...text.matchAll(/(\d+)([smhdw])/g)].reduce(
        (sum, [, count, unit]) => sum + Number(count) * (SECONDS_BY_UNIT[unit ?? ''] ?? 0),
        0,
      );
  if (seconds > MAX_TTL_SECONDS) {
    throw new ZoneFileError(token.line, `The TTL ${token.text} is too long.`);
  }
  return seconds;
}

/**
 * A string in quotation marks. In a zone file a backslash makes the next character stand for
 * itself, such as the semicolon in "v=DKIM1\; k=rsa". Route 53 needs it only before a quotation
 * mark and a backslash, and keeps every other one as a part of the text.
 */
function toQuotedString(word: string): string {
  const text = word.replace(/\\(\d{3}|[^])/g, (escape: string, code: string) =>
    code.length === 3 || '"\\'.includes(code) ? escape : code,
  );
  return text.startsWith('"') ? text : `"${text}"`;
}

/** Ends with a dot that is not escaped. */
function isAbsolute(name: string): boolean {
  return /(^|[^\\])(\\\\)*\.$/.test(name);
}

/** "www" in the origin "example.com." is "www.example.com.", and "@" is the origin itself. */
function toAbsoluteName(name: string, origin: string): string {
  if (name === '@') return origin;
  if (isAbsolute(name)) return name;
  return origin === '.' ? `${name}.` : `${name}.${origin}`;
}

/**
 * A zone file writes a special character as a decimal number, "\\042" for "*", and Route 53 as an
 * octal one, "\\052". In a name, a character that can be read stands for itself.
 */
function convertEscapes({ text, line }: Token, isName = false): string {
  return text.replace(/\\(\d{3}|[^])/g, (escape: string, code: string) => {
    if (/^\d$/.test(code)) {
      throw new ZoneFileError(
        line,
        `${escape} is not a character. Write three digits, or \\\\ for a backslash.`,
      );
    }
    if (code.length === 1) return escape;
    const value = Number(code);
    if (value > MAX_BYTE) {
      throw new ZoneFileError(line, `${escape} is not a character. The highest number is 255.`);
    }
    const character = String.fromCharCode(value);
    if (isName && /[!-~]/.test(character) && !'.\\'.includes(character)) return character;
    return `\\${value.toString(8).padStart(3, '0')}`;
  });
}

function toRecordName(absoluteName: string): string {
  return absoluteName.replace(/\.$/, '').toLowerCase();
}

function toValue(type: RecordType, words: readonly string[], origin: string): string {
  if (type === 'TXT' || type === 'SPF') return words.map(toQuotedString).join(' ');
  const joinedFrom = JOINED_FROM[type];
  if (joinedFrom !== undefined) {
    return [...words.slice(0, joinedFrom), words.slice(joinedFrom).join('')].join(' ');
  }
  return words
    .map((word, index) => {
      if (index === NAME_POSITIONS[type]) return toAbsoluteName(word, origin);
      return QUOTED_POSITIONS[type]?.includes(index) ? toQuotedString(word) : word;
    })
    .join(' ');
}

interface Line {
  line: number;
  name: string;
  type: RecordType;
  ttl: number;
  value: string;
}

/** Reads the entries in turn, because each one can depend on those before it. */
class ZoneFileReader {
  private origin: string;
  private readonly zoneName: string;
  private defaultTtl: number | null = null;
  private lastTtl: number | null = null;
  private lastOwner: string | null = null;
  /** The NS and SOA records of the zone itself, so far. */
  skippedCount = 0;

  constructor(zoneName: string) {
    this.zoneName = zoneName.replace(/\.$/, '').toLowerCase();
    this.origin = `${this.zoneName}.`;
  }

  /** The record of an entry, or null for a directive and for a record that is skipped. */
  read(entry: Entry): Line | null {
    const [first] = entry.tokens;
    if (first?.text.startsWith('$') && !entry.hasNoOwner) {
      this.readDirective(first, entry.tokens.slice(1));
      return null;
    }
    return this.readRecord(entry);
  }

  private readDirective(directive: Token, [argument]: Token[]): void {
    const name = directive.text.toUpperCase();
    if (name !== '$ORIGIN' && name !== '$TTL') {
      throw new ZoneFileError(directive.line, `${directive.text} is not supported.`);
    }
    if (!argument) throw new ZoneFileError(directive.line, `${directive.text} has no value.`);
    if (name === '$ORIGIN') {
      this.origin = toAbsoluteName(argument.text, this.origin);
      return;
    }
    if (!TTL_PATTERN.test(argument.text)) {
      throw new ZoneFileError(argument.line, `${argument.text} is not a TTL.`);
    }
    this.defaultTtl = readTtl(argument);
  }

  private readOwner(entry: Entry): string {
    if (entry.hasNoOwner) {
      if (this.lastOwner === null) {
        throw new ZoneFileError(entry.line, 'The first record needs a name.');
      }
      return this.lastOwner;
    }
    const [ownerToken] = entry.tokens as [Token];
    const owner = toRecordName(toAbsoluteName(convertEscapes(ownerToken, true), this.origin));
    this.lastOwner = owner;
    return owner;
  }

  private readRecord(entry: Entry): Line | null {
    const name = this.readOwner(entry);
    const words = entry.hasNoOwner ? [...entry.tokens] : entry.tokens.slice(1);
    const explicitTtl = this.readTtlAndClass(words);
    const typeToken = words.shift();
    if (!typeToken) throw new ZoneFileError(entry.line, 'The record has no type.');
    const type = typeToken.text.toUpperCase();
    if (!isRecordType(type)) {
      throw new ZoneFileError(
        typeToken.line,
        `${typeToken.text} is not a record type of Route 53.`,
      );
    }
    if (name !== this.zoneName && !name.endsWith(`.${this.zoneName}`)) {
      throw new ZoneFileError(
        entry.line,
        `The name ${name} is not in the hosted zone ${this.zoneName}.`,
      );
    }
    // Before its TTL and its value are checked: they don't matter for a record that isn't imported
    if (isZoneRecord({ name, type }, { name: this.zoneName })) {
      this.skippedCount += 1;
      return null;
    }
    if (words.length === 0) throw new ZoneFileError(entry.line, `The ${type} record has no value.`);
    const ttl = explicitTtl ?? this.defaultTtl ?? this.lastTtl;
    if (ttl === null) {
      throw new ZoneFileError(
        entry.line,
        'The record has no TTL. Add one to it, or a line with $TTL above it.',
      );
    }
    return {
      line: entry.line,
      name,
      type,
      ttl,
      value: toValue(
        type,
        words.map((word) => convertEscapes(word)),
        this.origin,
      ),
    };
  }

  /** Takes the TTL and the class off the front, which can be in either order. */
  private readTtlAndClass(words: Token[]): number | null {
    let ttl: number | null = null;
    let hasClass = false;
    for (;;) {
      const [word] = words;
      if (word && ttl === null && TTL_PATTERN.test(word.text)) {
        ttl = readTtl(word);
        this.lastTtl = ttl;
      } else if (word && !hasClass && CLASS_PATTERN.test(word.text)) {
        if (word.text.toUpperCase() !== 'IN') {
          throw new ZoneFileError(word.line, `The class ${word.text} is not supported.`);
        }
        hasClass = true;
      } else {
        return ttl;
      }
      words.shift();
    }
  }
}

function toProblem(error: unknown): ZoneFileProblem {
  if (error instanceof ZoneFileError) return { line: error.line, message: error.message };
  throw error;
}

function toNewRecord({ name, type, ttl, value }: Line): NewRecord {
  return {
    name,
    type,
    setIdentifier: null,
    ttl,
    values: [value],
    alias: null,
    routing: { policy: 'simple' },
    healthCheckId: null,
    isProtected: false,
  };
}

/** Adds a line to the record with its name and type, or refuses it with the reason. */
function addLine(records: Map<string, NewRecord>, line: Line): void {
  const record = toNewRecord(line);
  const key = recordKey(record);
  const existing = records.get(key);
  if (existing && existing.ttl !== line.ttl) {
    throw new ZoneFileError(
      line.line,
      `The ${line.type} records of ${line.name} need the same TTL. A line above has ${existing.ttl}.`,
    );
  }
  // In DNS the same value twice says nothing more, so it counts once
  if (existing?.values.includes(line.value)) return;
  const values = existing ? [...existing.values, line.value] : record.values;
  // On its own the value has a message without a number that would count inside of the record
  const message =
    checkValues(line.type, [line.value]) ??
    (existing && line.type === 'CNAME' ? checkValues(line.type, values) : undefined);
  if (message) throw new ZoneFileError(line.line, message);
  records.set(key, { ...record, values });
}

/** Why Route 53 would refuse all of the records in one change. */
function checkSize(records: readonly NewRecord[]): string | undefined {
  const values = records.flatMap((record) => record.values);
  if (values.length > MAX_VALUES_PER_CHANGE) {
    return `The zone file has ${values.length} values. Import up to ${MAX_VALUES_PER_CHANGE} at a time.`;
  }
  const characterCount = values.reduce((sum, value) => sum + value.length, 0);
  return characterCount > MAX_CHARACTERS_PER_CHANGE
    ? `The values of the zone file have ${characterCount} characters. Import up to ${MAX_CHARACTERS_PER_CHANGE} at a time.`
    : undefined;
}

/**
 * Reads the records of a zone file (RFC 1035) for a hosted zone. A line that can't be read is a
 * problem with its number, and the rest is still read, so that all problems show at once.
 */
export function parseZoneFile(zoneFile: string, zoneName: string): ParsedZoneFile {
  const recordsByKey = new Map<string, NewRecord>();
  const problems: ZoneFileProblem[] = [];
  let entries: Entry[];
  try {
    entries = readEntries(zoneFile);
  } catch (error) {
    return { records: [], problems: [toProblem(error)], skippedCount: 0 };
  }
  const reader = new ZoneFileReader(zoneName);
  for (const entry of entries) {
    try {
      const line = reader.read(entry);
      if (!line) continue;
      if (line.type === 'SOA') {
        throw new ZoneFileError(line.line, 'Only the hosted zone itself has an SOA record.');
      }
      addLine(recordsByKey, line);
    } catch (error) {
      problems.push(toProblem(error));
    }
  }
  const records = [...recordsByKey.values()];
  const sizeProblem = checkSize(records);
  if (sizeProblem) problems.push({ line: 1, message: sizeProblem });
  return { records, problems, skippedCount: reader.skippedCount };
}
