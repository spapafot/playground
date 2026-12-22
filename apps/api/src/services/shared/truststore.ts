import { X509Certificate } from 'node:crypto';
import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';

/** API Gateway's own limits for a mutual TLS truststore. */
const MAX_TRUSTSTORE_BYTES = 1024 * 1024;
const MAX_TRUSTSTORE_CERTIFICATES = 1000;
const PEM_CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----([^-]*)-----END CERTIFICATE-----/g;
const BASE64_BODY = /^[A-Za-z0-9+/=\s]+$/;
const S3_URI = /^s3:\/\/([^/]+)\/(.+)$/;
const NOT_FOUND_ERRORS = new Set(['NoSuchKey', 'NoSuchBucket', 'NotFound', 'NoSuchVersion']);

/**
 * A truststore that API Gateway cannot use. The name is the error code the forms look for, so
 * they show the message on the Truststore URI field.
 */
export class InvalidTruststoreError extends Error {
  override readonly name = 'InvalidTruststore';
  readonly $metadata = { httpStatusCode: 400 };
}

/**
 * The certificates of a PEM truststore: certificate blocks with nothing but whitespace around
 * them. A malformed certificate can stall the emulator when a client connects, so a truststore
 * is only used when every block is the base64 of a certificate that node:crypto parses.
 */
export function parseTruststore(text: string): X509Certificate[] {
  if (text.replace(PEM_CERTIFICATE_BLOCK, '').trim() !== '') {
    throw new InvalidTruststoreError(
      'The truststore must hold only PEM certificates (-----BEGIN CERTIFICATE----- blocks).',
    );
  }
  const blocks = [...text.matchAll(PEM_CERTIFICATE_BLOCK)];
  if (blocks.length === 0) {
    throw new InvalidTruststoreError('The truststore holds no PEM certificates.');
  }
  if (blocks.length > MAX_TRUSTSTORE_CERTIFICATES) {
    throw new InvalidTruststoreError(
      `A truststore can hold up to ${MAX_TRUSTSTORE_CERTIFICATES} certificates.`,
    );
  }
  return blocks.map(([block, body = ''], index) => {
    const certificate = BASE64_BODY.test(body) ? tryParse(block) : null;
    // A block with extra bytes after the certificate parses too, so compare the DER
    if (certificate?.raw.toString('base64') !== body.replace(/\s/g, '')) {
      throw new InvalidTruststoreError(
        `Certificate ${index + 1} of the truststore is not a valid PEM certificate.`,
      );
    }
    return certificate;
  });
}

function tryParse(block: string): X509Certificate | null {
  try {
    return new X509Certificate(block);
  } catch {
    return null;
  }
}

/** Reads the truststore from S3 and checks it, before a custom domain name uses it. */
export async function checkTruststore(
  s3: S3Client,
  truststoreUri: string,
  truststoreVersion: string | null | undefined,
): Promise<void> {
  const [, bucket, key] = S3_URI.exec(truststoreUri) ?? [];
  if (!bucket || !key) throw new InvalidTruststoreError('Enter an S3 URI such as s3://bucket/key.');
  let text: string;
  try {
    const object = await s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: key, VersionId: truststoreVersion || undefined }),
    );
    if ((object.ContentLength ?? 0) > MAX_TRUSTSTORE_BYTES) {
      object.Body?.transformToWebStream()
        .cancel()
        .catch(() => undefined);
      throw new InvalidTruststoreError('A truststore can be up to 1 MB.');
    }
    text = (await object.Body?.transformToString()) ?? '';
  } catch (error) {
    if (error instanceof InvalidTruststoreError) throw error;
    const name = (error as { name?: string }).name ?? '';
    if (NOT_FOUND_ERRORS.has(name)) {
      throw new InvalidTruststoreError(`The truststore ${truststoreUri} does not exist.`);
    }
    throw error;
  }
  parseTruststore(text);
}
