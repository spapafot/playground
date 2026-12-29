import { describe, expect, it } from 'vitest';

import { emptyTemplateDraft, validateTemplateDraft } from './template-draft';

const URL_DRAFT = emptyTemplateDraft('url');
const FILE_DRAFT = emptyTemplateDraft('file');

describe('validateTemplateDraft', () => {
  it('should accept the template that the stack has', () => {
    expect(validateTemplateDraft(emptyTemplateDraft('previous'))).toBeNull();
  });

  it('should accept only an https address', () => {
    const url = 'https://templates.s3.us-east-1.amazonaws.com/shop.yaml';

    expect(validateTemplateDraft({ ...URL_DRAFT, url: ` ${url} ` })).toBeNull();
    expect(validateTemplateDraft(URL_DRAFT)).toBe('Enter the Amazon S3 URL of a template.');
    expect(validateTemplateDraft({ ...URL_DRAFT, url: 's3://templates/shop.yaml' })).toContain(
      'begins with https://',
    );
  });

  it('should accept a file with a text of up to 1 MB', () => {
    const file = (size: number) => new File(['x'.repeat(size)], 'shop.yaml');

    expect(validateTemplateDraft({ ...FILE_DRAFT, file: file(10) })).toBeNull();
    expect(validateTemplateDraft(FILE_DRAFT)).toBe('Choose a template file.');
    expect(validateTemplateDraft({ ...FILE_DRAFT, file: file(0) })).toBe('The file is empty.');
    expect(validateTemplateDraft({ ...FILE_DRAFT, file: file(1_000_001) })).toBe(
      'A template can have up to 1 MB.',
    );
  });
});
