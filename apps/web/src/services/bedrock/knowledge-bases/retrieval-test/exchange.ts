import { EMPTY_VALUE } from '../../../../config';
import type { RetrievalSettings } from '../../bedrock-types';
import type {
  AgenticMessage,
  AgenticStep,
  GeneratedResponse,
  RetrievedChunk,
} from '../knowledge-bases-types';

const S3_OBJECT_URI = /^s3:\/\/([^/]+)\/(.+)$/;
const SCORE_DIGITS = 4;

/** A Knowledge Base that was searched together with the one of the page. */
export interface AddedSearch {
  id: string;
  name: string;
  settings: RetrievalSettings;
}

/** One question with its answer, and the settings it was asked with. */
export interface Exchange {
  id: number;
  question: string;
  settings: RetrievalSettings;
  added?: AddedSearch[];
  /** `steps` only for agentic retrieval. */
  answer:
    | { kind: 'chunks'; chunks: RetrievedChunk[]; steps?: AgenticStep[] }
    | {
        kind: 'response';
        modelName: string;
        response: GeneratedResponse;
        steps?: AgenticStep[];
      };
}

/** A piece of a generated response with the numbers of the sources that it rests on. */
export interface CitedPart {
  text: string;
  footnotes: number[];
}

/**
 * Cuts a response after each cited part. It looks the parts up instead of using their offsets,
 * which count characters in a way that Bedrock does not document. Footnote 1 is the first source.
 */
export function citeResponse({ text, citations }: GeneratedResponse): {
  parts: CitedPart[];
  sources: RetrievedChunk[];
} {
  const parts: CitedPart[] = [];
  const sources: RetrievedChunk[] = [];
  let position = 0;
  for (const citation of citations) {
    const start = text.indexOf(citation.text, position);
    const end = start === -1 ? position : start + citation.text.length;
    const footnotes = citation.sources.map((_source, index) => sources.length + index + 1);
    sources.push(...citation.sources);
    parts.push({ text: text.slice(position, end), footnotes });
    position = end;
  }
  if (position < text.length) parts.push({ text: text.slice(position), footnotes: [] });
  return { parts, sources };
}

export function sourcesOf({ answer }: Exchange): RetrievedChunk[] {
  return answer.kind === 'chunks' ? answer.chunks : citeResponse(answer.response).sources;
}

/** The session that the next question goes on with. Answers of other APIs have none. */
export function lastSessionId(exchanges: readonly Exchange[]): string | undefined {
  return exchanges
    .flatMap(({ answer }) => (answer.kind === 'response' ? answer.response.sessionId || [] : []))
    .at(-1);
}

/**
 * The generated answers with their questions, for a model that keeps no session. A question with an
 * empty answer is left out, because a message needs a text.
 */
export function conversationMessages(exchanges: readonly Exchange[]): AgenticMessage[] {
  return exchanges.flatMap(({ question, answer }): AgenticMessage[] =>
    answer.kind === 'response' && answer.response.text.trim()
      ? [
          { role: 'user', text: question },
          { role: 'assistant', text: answer.response.text },
        ]
      : [],
  );
}

/** An answer as plain text, without the name of its model. */
export function answerText({ answer }: Exchange): string {
  if (answer.kind === 'response') return answer.response.text;
  return answer.chunks
    .map(({ text, source }, index) => `[${index + 1}] ${text}\n${source ?? EMPTY_VALUE}`)
    .join('\n\n');
}

function namedAnswerText(exchange: Exchange): string {
  const { answer } = exchange;
  const text = answerText(exchange);
  return answer.kind === 'response' ? `${answer.modelName}: ${text}` : text;
}

/** The whole chat window as plain text. */
export function conversationText(exchanges: readonly Exchange[]): string {
  return exchanges
    .map((exchange) => `User: ${exchange.question}\n\n${namedAnswerText(exchange)}`)
    .join('\n\n');
}

/** Null when the source is not an object in S3. */
export function s3ObjectOf(source: string | null): { bucketName: string; key: string } | null {
  const [, bucketName, key] = S3_OBJECT_URI.exec(source ?? '') ?? [];
  return bucketName && key ? { bucketName, key } : null;
}

export function formatScore(score: number | null): string {
  return score === null ? EMPTY_VALUE : score.toFixed(SCORE_DIGITS);
}

export function formatSearchType({ searchType }: RetrievalSettings): string {
  if (!searchType) return 'Default';
  return searchType === 'HYBRID' ? 'Hybrid search (semantic & text)' : 'Semantic search only';
}

/** For example `team equals "hr"`. */
export function formatFilter({ filter }: RetrievalSettings): string {
  return filter ? `${filter.key} ${filter.operator} ${JSON.stringify(filter.value)}` : EMPTY_VALUE;
}
