import type { S3Client } from '@aws-sdk/client-s3';
import { singlePemLabel } from '../../shared/pem.js';
import { readS3Text, type S3ObjectLocation } from '../../shared/s3-text.js';
import { LoadBalancingRequestError } from '../load-balancers/load-balancing-helpers.js';

const REVOCATION_LIST_LABEL = 'X509 CRL';
export const MAX_REVOCATION_LIST_BYTES = 10 * 1024 * 1024;

// The few DER rules needed to walk a revocation list (X.690, 8.1)
const SEQUENCE = 0x30;
const BIT_STRING = 0x03;
const CONSTRUCTED_BIT = 0x20;
const TAG_NUMBER_BITS = 0x1f;
const LONG_LENGTH = 0x80;
const MAX_LENGTH_BYTES = 4;
/** Deeper than any extension of a real list, and far from the end of the call stack. */
const MAX_DEPTH = 32;

interface DerElement {
  tag: number;
  content: Buffer;
  end: number;
}

function readElement(bytes: Buffer, offset: number): DerElement | null {
  const tag = bytes[offset];
  const firstLengthByte = bytes[offset + 1];
  if (tag === undefined || firstLengthByte === undefined) return null;
  if ((tag & TAG_NUMBER_BITS) === TAG_NUMBER_BITS) return null;
  let start = offset + 2;
  let length = firstLengthByte;
  if (firstLengthByte >= LONG_LENGTH) {
    const lengthBytes = firstLengthByte - LONG_LENGTH;
    // Zero is the indefinite form, which DER does not allow
    if (lengthBytes === 0 || lengthBytes > MAX_LENGTH_BYTES) return null;
    if (start + lengthBytes > bytes.length) return null;
    length = bytes.readUIntBE(start, lengthBytes);
    start += lengthBytes;
  }
  const end = start + length;
  return end > bytes.length ? null : { tag, content: bytes.subarray(start, end), end };
}

/** The elements directly inside the bytes, or null when their lengths do not add up. */
function readElements(bytes: Buffer): DerElement[] | null {
  const elements: DerElement[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    const element = readElement(bytes, offset);
    if (!element) return null;
    elements.push(element);
    offset = element.end;
  }
  return elements;
}

function isWellFormed(bytes: Buffer, depth = 0): boolean {
  const elements = depth > MAX_DEPTH ? null : readElements(bytes);
  return (
    elements !== null &&
    elements.every(
      ({ tag, content }) => (tag & CONSTRUCTED_BIT) === 0 || isWellFormed(content, depth + 1),
    )
  );
}

/**
 * Whether the text is one PEM revocation list whose DER is whole: a signed sequence with every
 * inner length adding up. Node has no parser for revocation lists, and the emulator can hang on
 * a PEM block that is cut off, so this is checked before the emulator reads the list.
 */
export function isRevocationList(text: string): boolean {
  if (singlePemLabel(text) !== REVOCATION_LIST_LABEL) return false;
  const body = text.trim().split(/\r?\n/).slice(1, -1).join('');
  const der = Buffer.from(body, 'base64');
  if (der.toString('base64') !== body) return false;
  const [list, ...rest] = readElements(der) ?? [];
  if (list?.tag !== SEQUENCE || rest.length > 0) return false;
  const parts = readElements(list.content)?.map(({ tag }) => tag);
  return parts?.join() === [SEQUENCE, SEQUENCE, BIT_STRING].join() && isWellFormed(der);
}

/** The fields of the form that name a PEM file. */
type PemFileField = 's3Uri' | 'objectVersion';

/**
 * What is wrong with a file, as a validation error of the field that names it. The path leads to
 * the file when the request names several.
 */
export function pemFileError(
  path: string,
  field: PemFileField,
  message: string,
): LoadBalancingRequestError {
  return new LoadBalancingRequestError('VALIDATION_ERROR', `${path}${field}: ${message}`);
}

/**
 * Reads the list from S3 and checks it. Answers the version that was checked, when the bucket
 * keeps versions.
 */
export async function checkRevocationList(
  s3: S3Client,
  location: S3ObjectLocation,
  path = '',
): Promise<string | undefined> {
  const list = `The certificate revocation list s3://${location.bucket}/${location.key}`;
  const object = await readS3Text(s3, location, MAX_REVOCATION_LIST_BYTES);
  if (object.status === 'missing') throw pemFileError(path, 's3Uri', `${list} does not exist.`);
  if (object.status === 'missing-version') {
    throw pemFileError(path, 'objectVersion', `${list} has no version ${location.versionId}.`);
  }
  if (object.status === 'too-large') {
    throw pemFileError(path, 's3Uri', 'A certificate revocation list can be up to 10 MB.');
  }
  if (!isRevocationList(object.text)) {
    throw pemFileError(
      path,
      's3Uri',
      `${list} must hold one PEM-encoded list, from -----BEGIN X509 CRL----- to -----END X509 CRL-----, and nothing else.`,
    );
  }
  return object.versionId;
}
