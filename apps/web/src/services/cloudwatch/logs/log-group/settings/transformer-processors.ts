import type { TransformerProcessor } from './log-settings-types';
import { FIRST_PROCESSORS, MAX_PROCESSORS } from './transformer-form';

/**
 * The processors the transformer form covers, with the settings PutTransformer takes for each.
 * Others (the AWS service parsers, OCSF and type conversion) stay editable as JSON.
 */
type FieldKind = 'text' | 'boolean' | 'list';

export interface ProcessorField {
  name: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  placeholder?: string;
}

export interface ProcessorDefinition {
  label: string;
  fields: ProcessorField[];
  /** Settings given as a list of entries, such as addKeys' keys. */
  entries?: ProcessorField[];
}

const SOURCE: ProcessorField = {
  name: 'source',
  label: 'Source - optional',
  kind: 'text',
  placeholder: '@message',
};
const DESTINATION: ProcessorField = {
  name: 'destination',
  label: 'Destination - optional',
  kind: 'text',
};
const OVERWRITE: ProcessorField = {
  name: 'overwriteIfExists',
  label: 'Overwrite if exists',
  kind: 'boolean',
};
const WITH_KEYS: ProcessorField = {
  name: 'withKeys',
  label: 'Keys',
  kind: 'list',
  required: true,
  placeholder: 'level, user.name',
};
const SOURCE_TARGET_ENTRIES: ProcessorField[] = [
  { name: 'source', label: 'Source key', kind: 'text', required: true },
  { name: 'target', label: 'Target key', kind: 'text', required: true },
  OVERWRITE,
];

export const PROCESSOR_DEFINITIONS = {
  parseJSON: { label: 'Parse JSON', fields: [SOURCE, DESTINATION] },
  grok: {
    label: 'Grok',
    fields: [
      SOURCE,
      {
        name: 'match',
        label: 'Match',
        kind: 'text',
        required: true,
        placeholder: '%{IP:client} %{WORD:method}',
      },
    ],
  },
  csv: {
    label: 'CSV',
    fields: [
      SOURCE,
      { name: 'delimiter', label: 'Delimiter - optional', kind: 'text', placeholder: ',' },
      { name: 'quoteCharacter', label: 'Quote character - optional', kind: 'text' },
      { name: 'columns', label: 'Columns - optional', kind: 'list' },
    ],
  },
  parseKeyValue: {
    label: 'Parse key-value',
    fields: [
      SOURCE,
      DESTINATION,
      {
        name: 'fieldDelimiter',
        label: 'Field delimiter - optional',
        kind: 'text',
        placeholder: '&',
      },
      {
        name: 'keyValueDelimiter',
        label: 'Key-value delimiter - optional',
        kind: 'text',
        placeholder: '=',
      },
      { name: 'keyPrefix', label: 'Key prefix - optional', kind: 'text' },
      { name: 'nonMatchValue', label: 'Non-match value - optional', kind: 'text' },
      OVERWRITE,
    ],
  },
  addKeys: {
    label: 'Add keys',
    fields: [],
    entries: [
      { name: 'key', label: 'Key', kind: 'text', required: true },
      { name: 'value', label: 'Value', kind: 'text', required: true },
      OVERWRITE,
    ],
  },
  deleteKeys: { label: 'Delete keys', fields: [WITH_KEYS] },
  renameKeys: {
    label: 'Rename keys',
    fields: [],
    entries: [
      { name: 'key', label: 'Key', kind: 'text', required: true },
      { name: 'renameTo', label: 'Rename to', kind: 'text', required: true },
      OVERWRITE,
    ],
  },
  copyValue: { label: 'Copy value', fields: [], entries: SOURCE_TARGET_ENTRIES },
  moveKeys: { label: 'Move keys', fields: [], entries: SOURCE_TARGET_ENTRIES },
  lowerCaseString: { label: 'Lowercase string', fields: [WITH_KEYS] },
  upperCaseString: { label: 'Uppercase string', fields: [WITH_KEYS] },
  trimString: { label: 'Trim string', fields: [WITH_KEYS] },
  splitString: {
    label: 'Split string',
    fields: [],
    entries: [
      { name: 'source', label: 'Source key', kind: 'text', required: true },
      { name: 'delimiter', label: 'Delimiter', kind: 'text', required: true },
    ],
  },
  substituteString: {
    label: 'Substitute string',
    fields: [],
    entries: [
      { name: 'source', label: 'Source key', kind: 'text', required: true },
      { name: 'from', label: 'From (regular expression)', kind: 'text', required: true },
      { name: 'to', label: 'To', kind: 'text', required: true },
    ],
  },
  dateTimeConverter: {
    label: 'Date time converter',
    fields: [
      { name: 'source', label: 'Source key', kind: 'text', required: true },
      { name: 'target', label: 'Target key', kind: 'text', required: true },
      {
        name: 'matchPatterns',
        label: 'Match patterns',
        kind: 'list',
        required: true,
        placeholder: "yyyy-MM-dd'T'HH:mm:ss'Z'",
      },
      { name: 'targetFormat', label: 'Target format - optional', kind: 'text' },
      { name: 'sourceTimezone', label: 'Source timezone - optional', kind: 'text' },
      { name: 'targetTimezone', label: 'Target timezone - optional', kind: 'text' },
      { name: 'locale', label: 'Locale - optional', kind: 'text' },
    ],
  },
} satisfies Record<string, ProcessorDefinition>;

export type ProcessorType = keyof typeof PROCESSOR_DEFINITIONS;
export const PROCESSOR_TYPES = Object.keys(PROCESSOR_DEFINITIONS) as ProcessorType[];

type FieldValue = string | boolean;
export type FieldValues = Record<string, FieldValue>;

export interface ProcessorDraft {
  type: ProcessorType;
  values: FieldValues;
  entries: FieldValues[];
}

export function definitionOf(type: ProcessorType): ProcessorDefinition {
  return PROCESSOR_DEFINITIONS[type];
}

function isProcessorType(name: string): name is ProcessorType {
  return name in PROCESSOR_DEFINITIONS;
}

export function isParser(type: string): boolean {
  return (FIRST_PROCESSORS as readonly string[]).includes(type);
}

function emptyValues(fields: ProcessorField[]): FieldValues {
  return Object.fromEntries(
    fields.map((field) => [field.name, field.kind === 'boolean' ? false : '']),
  );
}

export function emptyEntry(type: ProcessorType): FieldValues {
  return emptyValues(definitionOf(type).entries ?? []);
}

export function emptyProcessorDraft(type: ProcessorType): ProcessorDraft {
  const definition = definitionOf(type);
  return {
    type,
    values: emptyValues(definition.fields),
    entries: definition.entries ? [emptyEntry(type)] : [],
  };
}

function listOf(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/** Empty optional text and unticked boxes are left out, as the service defaults them. */
function settingsOf(fields: ProcessorField[], values: FieldValues): Record<string, unknown> {
  const settings: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.name];
    if (field.kind === 'boolean') {
      if (value === true) settings[field.name] = true;
    } else if (field.kind === 'list') {
      const items = listOf(String(value ?? ''));
      if (items.length > 0) settings[field.name] = items;
    } else if (typeof value === 'string' && value !== '') {
      settings[field.name] = value;
    }
  }
  return settings;
}

export function toProcessor(draft: ProcessorDraft): TransformerProcessor {
  const definition = definitionOf(draft.type);
  const settings = settingsOf(definition.fields, draft.values);
  if (definition.entries) {
    const entryFields = definition.entries;
    settings.entries = draft.entries.map((entry) => settingsOf(entryFields, entry));
  }
  return { [draft.type]: settings };
}

function valuesFrom(fields: ProcessorField[], settings: Record<string, unknown>) {
  const values: FieldValues = emptyValues(fields);
  for (const [name, value] of Object.entries(settings)) {
    const field = fields.find((candidate) => candidate.name === name);
    if (!field) return null;
    if (field.kind === 'boolean' && typeof value === 'boolean') values[name] = value;
    else if (field.kind === 'list' && Array.isArray(value)) values[name] = value.join(', ');
    else if (field.kind === 'text' && typeof value === 'string') values[name] = value;
    else return null;
  }
  return values;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The processor as a form, or null when the form can't show all of its settings. */
export function draftFromProcessor(processor: TransformerProcessor): ProcessorDraft | null {
  const [type, settings] = Object.entries(processor)[0] ?? [];
  if (!type || !isProcessorType(type) || !isRecord(settings)) return null;
  const definition = definitionOf(type);
  const { entries, ...rest } = settings;
  const values = valuesFrom(definition.fields, definition.entries ? rest : settings);
  if (!values) return null;
  if (!definition.entries) return { type, values, entries: [] };
  if (!Array.isArray(entries)) return null;
  const entryFields = definition.entries;
  const entryValues = entries.map((entry) =>
    isRecord(entry) ? valuesFrom(entryFields, entry) : null,
  );
  if (entryValues.some((entry) => entry === null)) return null;
  return { type, values, entries: entryValues as FieldValues[] };
}

export function draftsFromProcessors(processors: TransformerProcessor[]): ProcessorDraft[] | null {
  const drafts = processors.map(draftFromProcessor);
  return drafts.every((draft) => draft !== null) ? (drafts as ProcessorDraft[]) : null;
}

function fieldError(field: ProcessorField, value: FieldValue | undefined): string | undefined {
  if (!field.required) return undefined;
  const text = String(value ?? '');
  if (field.kind === 'list' && listOf(text).length === 0) {
    return `Enter at least one value for ${field.label}.`;
  }
  if (field.kind === 'text' && text.trim() === '') return `Enter ${field.label}.`;
  return undefined;
}

/** One message per processor that can't be sent, keyed by its position. */
export function processorErrors(drafts: ProcessorDraft[]): Record<number, string> {
  const errors: Record<number, string> = {};
  drafts.forEach((draft, index) => {
    const definition = definitionOf(draft.type);
    const missing =
      definition.fields.map((field) => fieldError(field, draft.values[field.name])).find(Boolean) ??
      (definition.entries && draft.entries.length === 0 ? 'Add at least one entry.' : undefined) ??
      draft.entries
        .flatMap((entry) =>
          (definition.entries ?? []).map((field) => fieldError(field, entry[field.name])),
        )
        .find(Boolean);
    if (missing) errors[index] = missing;
  });
  const first = drafts[0];
  if (first && !isParser(first.type) && errors[0] === undefined) {
    errors[0] = 'The first processor must be a parser, such as Parse JSON or Grok.';
  }
  return errors;
}

export function processorsFormError(drafts: ProcessorDraft[]): string | undefined {
  if (drafts.length === 0) return 'Add at least one processor.';
  if (drafts.length > MAX_PROCESSORS) {
    return `A transformer can have up to ${MAX_PROCESSORS} processors.`;
  }
  return undefined;
}
