import {
  CreateKeyPairCommand,
  DeleteKeyPairCommand,
  DownloadDefaultKeyPairCommand,
  GetKeyPairCommand,
  GetKeyPairsCommand,
  ImportKeyPairCommand,
  type KeyPair,
} from '@aws-sdk/client-lightsail';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailTag,
  type LightsailTagInput,
  toIso,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';
import { LightsailRequestError } from './lightsail-request-error.js';

/** The key pair Lightsail creates on first use; DownloadDefaultKeyPair returns its keys. */
export const DEFAULT_KEY_PAIR_NAME = 'LightsailDefaultKeyPair';

const SSH_RSA_KEY_TYPE = 'ssh-rsa';
const PEM_PREFIX = '-----BEGIN';
// An OpenSSH public key line: "<type> <base64 key> [comment]"
const OPENSSH_LINE = /^(\S+)\s+(\S+)(?:\s+.*)?$/s;
const BASE64_TEXT = /^[A-Za-z0-9+/]+={0,2}$/;
const KEY_TYPE_LENGTH_BYTES = 4;

export interface KeyPairSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  fingerprint: string | null;
  isDefault: boolean;
  tags: LightsailTag[];
}

/** A key pair and its private key, which is returned once and never stored by Playground. */
export interface KeyPairWithPrivateKey {
  keyPair: KeyPairSummary;
  /** PEM text, for a <name>.pem download. */
  privateKey: string;
}

export function toKeyPairSummary(keyPair: KeyPair): KeyPairSummary {
  const name = keyPair.name ?? '';
  return {
    name,
    arn: keyPair.arn ?? null,
    createdAt: toIso(keyPair.createdAt),
    fingerprint: keyPair.fingerprint ?? null,
    isDefault: name === DEFAULT_KEY_PAIR_NAME,
    tags: toTags(keyPair.tags),
  };
}

/**
 * The private key as PEM text. Despite its name, privateKeyBase64 holds the PEM text itself
 * (emulator and AWS); a base64-encoded PEM is decoded in case a release ever sends one.
 */
export function toPrivateKeyPem(privateKeyBase64: string | undefined): string {
  const value = (privateKeyBase64 ?? '').trim();
  if (!value || value.startsWith(PEM_PREFIX)) return value;
  const decoded = Buffer.from(value, 'base64').toString('utf8');
  return decoded.startsWith(PEM_PREFIX) ? decoded : value;
}

function keyTypeOf(keyBytes: Buffer): string | null {
  if (keyBytes.length < KEY_TYPE_LENGTH_BYTES) return null;
  const typeLength = keyBytes.readUInt32BE(0);
  const typeEnd = KEY_TYPE_LENGTH_BYTES + typeLength;
  if (typeEnd > keyBytes.length) return null;
  return keyBytes.subarray(KEY_TYPE_LENGTH_BYTES, typeEnd).toString('latin1');
}

/**
 * The base64 key that ImportKeyPair takes, from an OpenSSH line ("ssh-rsa AAAA... comment") or
 * the base64 key alone. Only ssh-rsa keys are accepted, as Lightsail does; null when the text is
 * not one.
 */
export function toImportablePublicKey(publicKey: string): string | null {
  const text = publicKey.trim();
  const line = OPENSSH_LINE.exec(text);
  if (line && line[1] !== SSH_RSA_KEY_TYPE) return null;
  const base64Key = line ? (line[2] ?? '') : text;
  if (!BASE64_TEXT.test(base64Key)) return null;
  return keyTypeOf(Buffer.from(base64Key, 'base64')) === SSH_RSA_KEY_TYPE ? base64Key : null;
}

/** Every key pair, the default one included once DownloadDefaultKeyPair has created it. */
export async function listKeyPairs(context: LightsailContext): Promise<KeyPairSummary[]> {
  const keyPairs = await collectPages(async (pageToken) => {
    const output = await context
      .lightsail()
      .send(new GetKeyPairsCommand({ pageToken, includeDefaultKeyPair: true }));
    return { items: output.keyPairs, nextPageToken: output.nextPageToken };
  });
  return keyPairs.map(toKeyPairSummary);
}

async function getKeyPair(context: LightsailContext, keyPairName: string): Promise<KeyPairSummary> {
  const output = await context.lightsail().send(new GetKeyPairCommand({ keyPairName }));
  return toKeyPairSummary(output.keyPair ?? {});
}

export async function createKeyPair(
  context: LightsailContext,
  keyPairName: string,
  tags: readonly LightsailTagInput[],
): Promise<KeyPairWithPrivateKey> {
  const output = await context
    .lightsail()
    .send(new CreateKeyPairCommand({ keyPairName, tags: toSdkTags(tags) }));
  return {
    keyPair: toKeyPairSummary(output.keyPair ?? { name: keyPairName }),
    privateKey: toPrivateKeyPem(output.privateKeyBase64),
  };
}

/** Imports an ssh-rsa public key; ImportKeyPair takes no tags. */
export async function importKeyPair(
  context: LightsailContext,
  keyPairName: string,
  publicKey: string,
): Promise<KeyPairSummary> {
  const publicKeyBase64 = toImportablePublicKey(publicKey);
  if (!publicKeyBase64) {
    throw new LightsailRequestError(
      'InvalidInputException',
      'Paste an ssh-rsa public key, for example the contents of id_rsa.pub ("ssh-rsa AAAA...").',
    );
  }
  await context.lightsail().send(new ImportKeyPairCommand({ keyPairName, publicKeyBase64 }));
  return getKeyPair(context, keyPairName);
}

/** Creates the default key pair on first use, then returns the same keys every time. */
export async function downloadDefaultKeyPair(
  context: LightsailContext,
): Promise<KeyPairWithPrivateKey> {
  const output = await context.lightsail().send(new DownloadDefaultKeyPairCommand({}));
  return {
    keyPair: await getKeyPair(context, DEFAULT_KEY_PAIR_NAME),
    privateKey: toPrivateKeyPem(output.privateKeyBase64),
  };
}

/** The default key pair is only deleted with its current fingerprint, which is looked up here. */
export async function deleteKeyPair(context: LightsailContext, keyPairName: string): Promise<void> {
  const expectedFingerprint =
    keyPairName === DEFAULT_KEY_PAIR_NAME
      ? ((await getKeyPair(context, keyPairName)).fingerprint ?? undefined)
      : undefined;
  await context.lightsail().send(new DeleteKeyPairCommand({ keyPairName, expectedFingerprint }));
}
