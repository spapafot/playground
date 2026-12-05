import type { AttributeValue as SdkAttributeValue } from '@aws-sdk/client-dynamodb';
import { z } from 'zod';

/**
 * DynamoDB JSON as the API sends and receives it ("wire" format): the SDK shape, except that
 * binary values (B, BS) are base64 strings. Numbers stay strings, so no precision is lost.
 * @aws-sdk/util-dynamodb is not used because it turns sets into arrays and numbers into floats.
 */
export type WireAttributeValue =
  | { S: string }
  | { N: string }
  | { B: string }
  | { BOOL: boolean }
  | { NULL: true }
  | { SS: string[] }
  | { NS: string[] }
  | { BS: string[] }
  | { L: WireAttributeValue[] }
  | { M: Record<string, WireAttributeValue> };

export type WireItem = Record<string, WireAttributeValue>;
export type SdkItem = Record<string, SdkAttributeValue>;

// DynamoDB checks the 38 digit precision itself; this only rejects text that is not a number
const NUMBER_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

const numberTextSchema = z.string().regex(NUMBER_PATTERN, 'must be a number');
const base64Schema = z.string().regex(BASE64_PATTERN, 'must be base64');

export const attributeValueSchema: z.ZodType<WireAttributeValue> = z.union([
  z.strictObject({ S: z.string() }),
  z.strictObject({ N: numberTextSchema }),
  z.strictObject({ B: base64Schema }),
  z.strictObject({ BOOL: z.boolean() }),
  z.strictObject({ NULL: z.literal(true) }),
  z.strictObject({ SS: z.array(z.string()).min(1) }),
  z.strictObject({ NS: z.array(numberTextSchema).min(1) }),
  z.strictObject({ BS: z.array(base64Schema).min(1) }),
  z.strictObject({
    get L() {
      return z.array(attributeValueSchema);
    },
  }),
  z.strictObject({
    get M() {
      return z.record(z.string(), attributeValueSchema);
    },
  }),
]);

export const itemSchema = z.record(z.string().min(1), attributeValueSchema);

export function isNumberText(text: string): boolean {
  return NUMBER_PATTERN.test(text);
}

export function isBase64Text(text: string): boolean {
  return BASE64_PATTERN.test(text);
}

function decodeBase64(text: string): Uint8Array {
  return new Uint8Array(Buffer.from(text, 'base64'));
}

function encodeBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

export function toSdkValue(value: WireAttributeValue): SdkAttributeValue {
  if ('S' in value) return { S: value.S };
  if ('N' in value) return { N: value.N };
  if ('B' in value) return { B: decodeBase64(value.B) };
  if ('BOOL' in value) return { BOOL: value.BOOL };
  if ('NULL' in value) return { NULL: true };
  if ('SS' in value) return { SS: [...value.SS] };
  if ('NS' in value) return { NS: [...value.NS] };
  if ('BS' in value) return { BS: value.BS.map(decodeBase64) };
  if ('L' in value) return { L: value.L.map(toSdkValue) };
  return { M: toSdkItem(value.M) };
}

export function fromSdkValue(value: SdkAttributeValue): WireAttributeValue {
  if (value.S !== undefined) return { S: value.S };
  if (value.N !== undefined) return { N: value.N };
  if (value.B !== undefined) return { B: encodeBase64(value.B) };
  if (value.BOOL !== undefined) return { BOOL: value.BOOL };
  if (value.NULL !== undefined) return { NULL: true };
  if (value.SS !== undefined) return { SS: [...value.SS] };
  if (value.NS !== undefined) return { NS: [...value.NS] };
  if (value.BS !== undefined) return { BS: value.BS.map(encodeBase64) };
  if (value.L !== undefined) return { L: value.L.map(fromSdkValue) };
  if (value.M !== undefined) return { M: fromSdkItem(value.M) };
  throw new Error(`Unsupported attribute value: ${JSON.stringify(value)}`);
}

export function toSdkItem(item: WireItem): SdkItem {
  return Object.fromEntries(Object.entries(item).map(([name, value]) => [name, toSdkValue(value)]));
}

export function fromSdkItem(item: SdkItem): WireItem {
  return Object.fromEntries(
    Object.entries(item).map(([name, value]) => [name, fromSdkValue(value)]),
  );
}
