import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { countUtf8Bytes } from '../../../utils/format';
import { useStoreTemplate, useSummarizeTemplate } from '../cloudformation-queries';
import type {
  TemplateInput,
  TemplateSummary,
  TemplateSummarySource,
} from '../cloudformation-types';

export type TemplateSource = 'previous' | 'url' | 'file';

/** What the user chose as the template. A new object stands for a new choice. */
export interface TemplateDraft {
  source: TemplateSource;
  url: string;
  file: File | null;
}

/** The answer of CloudFormation about a template, which the later steps build on. */
export interface PreparedTemplate {
  draft: TemplateDraft;
  input: TemplateInput;
  summary: TemplateSummary;
  /** The object in Amazon S3, or null for a template that goes with the request. */
  url: string | null;
}

/** The limit of the TemplateBody of a request. A larger template has to be in Amazon S3. */
export const MAX_TEMPLATE_BODY_BYTES = 51_200;
const MAX_TEMPLATE_BYTES = 1_000_000;
const HTTPS_URL = /^https:\/\/\S+$/;

export function emptyTemplateDraft(source: TemplateSource): TemplateDraft {
  return { source, url: '', file: null };
}

export function validateTemplateDraft({ source, url, file }: TemplateDraft): string | null {
  if (source === 'url') {
    if (!url.trim()) return 'Enter the Amazon S3 URL of a template.';
    return HTTPS_URL.test(url.trim())
      ? null
      : 'Enter a URL that begins with https://, for example the object URL on its page in Amazon S3.';
  }
  if (source === 'previous') return null;
  if (!file) return 'Choose a template file.';
  if (file.size === 0) return 'The file is empty.';
  return file.size > MAX_TEMPLATE_BYTES ? 'A template can have up to 1 MB.' : null;
}

interface TemplatePreparation {
  /** Null until "Next", and again once the user has changed the choice. */
  prepared: PreparedTemplate | null;
  isPreparing: boolean;
  /** Why the file could not be stored or the template is not valid. */
  error: ApiError | null;
  prepare: (onPrepared: () => void) => Promise<void>;
}

/**
 * Asks CloudFormation what a template needs, such as its parameters and capabilities. A large file
 * goes to Amazon S3 first. `stackId` is the stack whose template can be used again.
 */
export function usePreparedTemplate(
  draft: TemplateDraft,
  stackId: string | null,
): TemplatePreparation {
  const summarize = useSummarizeTemplate();
  const store = useStoreTemplate();
  const [prepared, setPrepared] = useState<PreparedTemplate | null>(null);
  const [failure, setFailure] = useState<{ draft: TemplateDraft; error: ApiError } | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const isCurrent = prepared?.draft === draft;

  async function readSource(): Promise<{ source: TemplateSummarySource; url: string | null }> {
    if (draft.source === 'previous') {
      return { source: { kind: 'stack', stackId: stackId ?? '' }, url: null };
    }
    if (draft.source === 'url') {
      const url = draft.url.trim();
      return { source: { kind: 'url', url }, url };
    }
    const body = (await draft.file?.text()) ?? '';
    if (countUtf8Bytes(body) <= MAX_TEMPLATE_BODY_BYTES) {
      return { source: { kind: 'body', body }, url: null };
    }
    const { url } = await store.mutateAsync({ fileName: draft.file?.name ?? '', body });
    return { source: { kind: 'url', url }, url };
  }

  return {
    prepared: isCurrent ? prepared : null,
    isPreparing,
    error: failure?.draft === draft ? failure.error : null,
    prepare: async (onPrepared) => {
      if (isPreparing) return;
      if (isCurrent) {
        onPrepared();
        return;
      }
      setIsPreparing(true);
      setFailure(null);
      try {
        const { source, url } = await readSource();
        const summary = await summarize.mutateAsync(source);
        setPrepared({
          draft,
          input: source.kind === 'stack' ? { kind: 'previous' } : source,
          summary,
          url,
        });
        onPrepared();
      } catch (error) {
        setFailure({ draft, error: error as ApiError });
      } finally {
        setIsPreparing(false);
      }
    },
  };
}
