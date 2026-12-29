import type { ResponseBody, ResponseContentType } from '../waf-types';

export const CONTENT_TYPE_LABELS: Readonly<Record<ResponseContentType, string>> = {
  APPLICATION_JSON: 'JSON',
  TEXT_HTML: 'HTML',
  TEXT_PLAIN: 'Plain text',
};

const BODY_SIZE_MAX = 4096;
const NAME_PATTERN = /^[\w-]{1,128}$/;

export interface ResponseBodyDraft {
  name: string;
  contentType: ResponseContentType;
  content: string;
}

export function toResponseBodyDraft(name: string, body: ResponseBody | null): ResponseBodyDraft {
  return {
    name,
    contentType: body?.ContentType ?? 'APPLICATION_JSON',
    content: body?.Content ?? '',
  };
}

export function toResponseBody({ contentType, content }: ResponseBodyDraft): ResponseBody {
  return { ContentType: contentType, Content: content };
}

export interface ResponseBodyErrors {
  name?: string;
  content?: string;
}

export function findResponseBodyErrors({ name, content }: ResponseBodyDraft): ResponseBodyErrors {
  const errors: ResponseBodyErrors = {};
  if (!NAME_PATTERN.test(name)) {
    errors.name =
      'Enter 1-128 characters. Valid characters: A-Z, a-z, 0-9, hyphen (-), and underscore (_).';
  }
  if (!content) {
    errors.content = 'Enter the response body.';
  } else if (new TextEncoder().encode(content).length > BODY_SIZE_MAX) {
    errors.content = 'Response body cannot exceed 4 KB in size.';
  }
  return errors;
}
