import { X509Certificate } from 'node:crypto';
import type { S3Client } from '@aws-sdk/client-s3';
import { readS3Text } from './s3-text.js';

/** API Gateway's own limits for a mutual TLS truststore. */
const MAX_TRUSTSTORE_BYTES = 1024 * 1024;
const MAX_TRUSTSTORE_CERTIFICATES = 1000;
const PEM_CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----([^-]*)-----END CERTIFICATE-----/g;
const BASE64_BODY = /^[A-Za-z0-9+/=\s]+$/;
const S3_URI = /^s3:\/\/([^/]+)\/(.+)$/;
/** What the messages call it; Elastic Load Balancing says "CA bundle". */
const DEFAULT_LABEL = 'truststore';

/**
 * A truststore that API Gateway or a trust store cannot use. The name is the error code the forms look for, so
 * they show the message on the Truststore URI field.
 */
export class InvalidTruststoreError extends Error {
  override readonly name = 'InvalidTruststore';
  readonly $metadata = { httpStatusCode: 400 };
  /** Whether the object is there, but not in the version that the form names. */
  readonly isAboutVersion: boolean;

  constructor(message: string, { isAboutVersion = false } = {}) {
    super(message);
    this.isAboutVersion = isAboutVersion;
  }
}

/**
 * The certificates of a PEM truststore: certificate blocks with nothing but whitespace around
 * them. A malformed certificate can stall the emulator when a client connects, so a truststore
 * is only used when every block is the base64 of a certificate that node:crypto parses.
 */
export function parseTruststore(text: string, label = DEFAULT_LABEL): X509Certificate[] {
  if (text.replace(PEM_CERTIFICATE_BLOCK, '').trim() !== '') {
    throw new InvalidTruststoreError(
      `The ${label} must hold only PEM certificates (-----BEGIN CERTIFICATE----- blocks).`,
    );
  }
  const blocks = [...text.matchAll(PEM_CERTIFICATE_BLOCK)];
  if (blocks.length === 0) {
    throw new InvalidTruststoreError(`The ${label} holds no PEM certificates.`);
  }
  if (blocks.length > MAX_TRUSTSTORE_CERTIFICATES) {
    throw new InvalidTruststoreError(
      `A ${label} can hold up to ${MAX_TRUSTSTORE_CERTIFICATES} certificates.`,
    );
  }
  return blocks.map(([block, body = ''], index) => {
    const certificate = BASE64_BODY.test(body) ? tryParse(block) : null;
    // A block with extra bytes after the certificate parses too, so compare the DER
    if (certificate?.raw.toString('base64') !== body.replace(/\s/g, '')) {
      throw new InvalidTruststoreError(
        `Certificate ${index + 1} of the ${label} is not a valid PEM certificate.`,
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

/**
 * Reads the truststore from S3 and checks it, before a custom domain name or a trust store uses
 * it. Answers the version that was checked, when the bucket keeps versions.
 */
export async function checkTruststore(
  s3: S3Client,
  truststoreUri: string,
  truststoreVersion: string | null | undefined,
  label = DEFAULT_LABEL,
): Promise<string | undefined> {
  const [, bucket, key] = S3_URI.exec(truststoreUri) ?? [];
  if (!bucket || !key) throw new InvalidTruststoreError('Enter an S3 URI such as s3://bucket/key.');
  const object = await readS3Text(
    s3,
    { bucket, key, versionId: truststoreVersion ?? undefined },
    MAX_TRUSTSTORE_BYTES,
  );
  if (object.status === 'too-large') {
    throw new InvalidTruststoreError(`A ${label} can be up to 1 MB.`);
  }
  if (object.status === 'missing') {
    throw new InvalidTruststoreError(`The ${label} ${truststoreUri} does not exist.`);
  }
  if (object.status === 'missing-version') {
    throw new InvalidTruststoreError(
      `The ${label} ${truststoreUri} has no version ${truststoreVersion}.`,
      { isAboutVersion: true },
    );
  }
  parseTruststore(object.text, label);
  return object.versionId;
}
