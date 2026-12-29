import { randomUUID } from 'node:crypto';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { templateTooLargeError } from './cloudformation-errors.js';

/** A request can hold this much of a template; a longer one has to be in Amazon S3. */
export const MAX_TEMPLATE_BODY_BYTES = 51_200;
const MAX_TEMPLATE_BYTES = 1_048_576;

const TEMPLATE_CONTENT_TYPE = 'text/plain; charset=utf-8';
const KEY_SUFFIX_LENGTH = 6;
const FALLBACK_FILE_NAME = 'template';

export type TemplateInput =
  | { kind: 'body'; body: string }
  | { kind: 'url'; url: string }
  /** The template that the stack has now. */
  | { kind: 'previous' };

export interface StoredTemplateDto {
  url: string;
  bucket: string;
  key: string;
}

interface TemplateBucketDependencies {
  getS3: () => S3Client;
  getAccountId: () => Promise<string>;
  region: string;
}

/** The three ways in which CloudFormation takes a template. */
export function toAwsTemplate(template: TemplateInput) {
  if (template.kind === 'body') return { TemplateBody: template.body };
  if (template.kind === 'url') return { TemplateURL: template.url };
  return { UsePreviousTemplate: true };
}

export function templateBucketName(accountId: string, region: string): string {
  return `playground-cf-templates-${accountId}-${region}`;
}

function objectKey(fileName: string): string {
  const safeName = fileName.replace(/[^A-Za-z0-9._-]+/g, '-') || FALLBACK_FILE_NAME;
  const time = new Date().toISOString().replace(/:/g, '');
  return `${time}-${randomUUID().slice(0, KEY_SUFFIX_LENGTH)}-${safeName}`;
}

/** Keeps templates that are too long for a request, as the console does. */
export function createTemplateStore({ getS3, getAccountId, region }: TemplateBucketDependencies) {
  /** A new bucket of the emulator blocks public access. */
  async function ensureBucket(bucket: string): Promise<void> {
    try {
      await getS3().send(new HeadBucketCommand({ Bucket: bucket }));
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'NotFound') throw error;
      await getS3().send(new CreateBucketCommand({ Bucket: bucket }));
    }
  }

  async function storeTemplate(input: {
    fileName: string;
    body: string;
  }): Promise<StoredTemplateDto> {
    if (Buffer.byteLength(input.body) > MAX_TEMPLATE_BYTES) throw templateTooLargeError();
    const bucket = templateBucketName(await getAccountId(), region);
    const key = objectKey(input.fileName);
    await ensureBucket(bucket);
    await getS3().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: input.body,
        ContentType: TEMPLATE_CONTENT_TYPE,
      }),
    );
    return { url: `https://${bucket}.s3.${region}.amazonaws.com/${key}`, bucket, key };
  }

  return { storeTemplate };
}

export type TemplateStore = ReturnType<typeof createTemplateStore>;
