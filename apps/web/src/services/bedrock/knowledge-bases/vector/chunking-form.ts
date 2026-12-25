import type { ChunkingSettings } from '../knowledge-bases-types';

export type ChunkingStrategy = 'DEFAULT' | ChunkingSettings['strategy'];

type ChunkingNumber =
  | 'fixedMaxTokens'
  | 'overlapPercentage'
  | 'maxParentTokens'
  | 'maxChildTokens'
  | 'overlapTokens'
  | 'bufferSize'
  | 'semanticMaxTokens'
  | 'breakpointThreshold';

export interface ChunkingDraft {
  strategy: ChunkingStrategy;
  /** As typed; every strategy keeps its numbers while another one is chosen. */
  numbers: Record<ChunkingNumber, string>;
}

export type ChunkingErrors = Partial<Record<ChunkingNumber, string>>;

interface ChunkingNumberField {
  id: ChunkingNumber;
  label: string;
  description: string;
  constraintText: string;
  min: number;
  max?: number;
}

export const DEFAULT_CHUNKING: ChunkingDraft = {
  strategy: 'DEFAULT',
  numbers: {
    fixedMaxTokens: '300',
    overlapPercentage: '20',
    maxParentTokens: '1500',
    maxChildTokens: '300',
    overlapTokens: '60',
    bufferSize: '0',
    semanticMaxTokens: '300',
    breakpointThreshold: '95',
  },
};

export const CHUNKING_STRATEGIES: {
  value: ChunkingStrategy;
  label: string;
  description: string;
}[] = [
  {
    value: 'DEFAULT',
    label: 'Default chunking',
    description:
      "Automatically splits text into chunks of about 300 tokens in size, by default. If a document is less than or already 300 tokens, it's not split any further.",
  },
  {
    value: 'FIXED_SIZE',
    label: 'Fixed-size chunking',
    description: 'Splits text into your set approximate token size.',
  },
  {
    value: 'HIERARCHICAL',
    label: 'Hierarchical chunking',
    description:
      'Organizes text chunks (nodes) into hierarchical structures of parent-child relationships. Each child node includes a reference to its parent node.',
  },
  {
    value: 'SEMANTIC',
    label: 'Semantic chunking',
    description:
      'Organizes text chunks or groups of sentences by how semantically similar they are to each other.',
  },
  {
    value: 'NONE',
    label: 'No chunking',
    description:
      'Suitable for documents that are already pre-processed or text split into separate files without any further chunking necessary.',
  },
];

export const CHUNKING_FIELDS: Record<ChunkingStrategy, ChunkingNumberField[]> = {
  DEFAULT: [],
  FIXED_SIZE: [
    {
      id: 'fixedMaxTokens',
      label: 'Max tokens',
      description: 'Maximum number of tokens per chunk',
      constraintText: 'Minimum of 20, maximum of 8192',
      min: 20,
      max: 8192,
    },
    {
      id: 'overlapPercentage',
      label: 'Overlap percentage between chunks',
      description:
        'Parent chunk overlap depends on the child token size and child percentage overlap you specify.',
      constraintText: 'Typical overlap is around 10% - 20%',
      min: 1,
      max: 99,
    },
  ],
  HIERARCHICAL: [
    {
      id: 'maxParentTokens',
      label: 'Max parent token size',
      description: 'Maximum number of tokens that a parent chunk can contain.',
      constraintText: 'Provide a token size from 1 to 8,192.',
      min: 1,
      max: 8192,
    },
    {
      id: 'maxChildTokens',
      label: 'Max child token size',
      description: 'Maximum number of tokens that a child chunk can contain.',
      constraintText: 'Provide a token size from 1 to 8,192.',
      min: 1,
      max: 8192,
    },
    {
      id: 'overlapTokens',
      label: 'Overlap tokens between chunks',
      description: 'The overlap tokens between adjacent chunks.',
      constraintText: 'Provide a token count of 1 or more.',
      min: 1,
    },
  ],
  SEMANTIC: [
    {
      id: 'bufferSize',
      label: 'Max buffer size for comparing sentence groups',
      description: 'The number of sentences to group together when evaluating semantic similarity.',
      constraintText: 'Min of 0. Max of 1.',
      min: 0,
      max: 1,
    },
    {
      id: 'semanticMaxTokens',
      label: 'Max token size for a chunk',
      description: 'Maximum number of tokens that a chunk of text can contain.',
      constraintText: 'Minimum of 20, maximum of 8192',
      min: 20,
      max: 8192,
    },
    {
      id: 'breakpointThreshold',
      label: 'Breakpoint threshold for sentence group similarity',
      description:
        'Identifies natural breaking points in the text to create meaningful chunks. Example: new chunks are created if they can be distinguishable by distance of 90%.',
      constraintText: 'Should be between 50 to 99',
      min: 50,
      max: 99,
    },
  ],
  NONE: [],
};

const WHOLE_NUMBER_PATTERN = /^\d+$/;

function numberError(text: string, { min, max }: ChunkingNumberField): string | undefined {
  const number = Number(text);
  const isValid =
    WHOLE_NUMBER_PATTERN.test(text) && number >= min && (max === undefined || number <= max);
  if (isValid) return undefined;
  return max === undefined
    ? `Enter a whole number of ${min} or more.`
    : `Enter a whole number from ${min} to ${max}.`;
}

/** Only the numbers of the chosen strategy count. */
export function validateChunking({ strategy, numbers }: ChunkingDraft): ChunkingErrors {
  const errors: ChunkingErrors = Object.fromEntries(
    CHUNKING_FIELDS[strategy].map((field) => [field.id, numberError(numbers[field.id], field)]),
  );
  const { maxParentTokens, maxChildTokens } = numbers;
  if (
    strategy === 'HIERARCHICAL' &&
    !errors.maxParentTokens &&
    !errors.maxChildTokens &&
    Number(maxChildTokens) > Number(maxParentTokens)
  ) {
    errors.maxChildTokens = "A child chunk can't be larger than its parent chunk.";
  }
  return errors;
}

/** Undefined for the default chunking, which Bedrock applies when nothing is sent. */
export function toChunkingSettings({
  strategy,
  numbers,
}: ChunkingDraft): ChunkingSettings | undefined {
  switch (strategy) {
    case 'DEFAULT':
      return undefined;
    case 'FIXED_SIZE':
      return {
        strategy,
        maxTokens: Number(numbers.fixedMaxTokens),
        overlapPercentage: Number(numbers.overlapPercentage),
      };
    case 'HIERARCHICAL':
      return {
        strategy,
        maxParentTokens: Number(numbers.maxParentTokens),
        maxChildTokens: Number(numbers.maxChildTokens),
        overlapTokens: Number(numbers.overlapTokens),
      };
    case 'SEMANTIC':
      return {
        strategy,
        maxTokens: Number(numbers.semanticMaxTokens),
        bufferSize: Number(numbers.bufferSize),
        breakpointThreshold: Number(numbers.breakpointThreshold),
      };
    case 'NONE':
      return { strategy };
  }
}

/** For example "Fixed-size chunking (300 tokens, 20% overlap)". */
export function formatChunking(settings: ChunkingSettings | null): string {
  if (!settings) return 'Default chunking';
  switch (settings.strategy) {
    case 'FIXED_SIZE':
      return `Fixed-size chunking (${settings.maxTokens} tokens, ${settings.overlapPercentage}% overlap)`;
    case 'HIERARCHICAL':
      return `Hierarchical chunking (parent ${settings.maxParentTokens}, child ${settings.maxChildTokens}, overlap ${settings.overlapTokens} tokens)`;
    case 'SEMANTIC':
      return `Semantic chunking (${settings.maxTokens} tokens, buffer ${settings.bufferSize}, threshold ${settings.breakpointThreshold}%)`;
    case 'NONE':
      return 'No chunking';
  }
}
