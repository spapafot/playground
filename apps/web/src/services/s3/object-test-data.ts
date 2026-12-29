import type { FileRow, ObjectDetail, ObjectRow } from './s3-types';

export const OBJECT_KEY = 'docs/hello.txt';
export const OBJECT_ROUTE = 'GET /api/s3/buckets/demo/object?key=docs%2Fhello.txt';

export function createObject(overrides: Partial<ObjectDetail> = {}): ObjectDetail {
  return {
    key: OBJECT_KEY,
    size: 17,
    contentType: 'text/plain',
    lastModified: '2026-11-14T08:49:58.000Z',
    etag: '"5d2bff1f8cbdebc3f7b899f01b182894"',
    storageClass: null,
    versionId: null,
    metadata: { owner: 'me' },
    systemMetadata: { 'Content-Type': 'text/plain' },
    tags: { team: 'docs' },
    encryption: { type: 'AES256', kmsKeyId: null, bucketKeyEnabled: false },
    checksum: { algorithm: 'CRC32', type: 'FULL_OBJECT', value: 'DUoRhQ==' },
    owner: 'owner-id',
    restore: null,
    replicationStatus: null,
    expiration: null,
    legalHold: false,
    retention: null,
    ...overrides,
  };
}

export const FILE_ROW: FileRow = {
  kind: 'file',
  key: OBJECT_KEY,
  name: 'hello.txt',
  size: 17,
  lastModified: null,
  storageClass: null,
  restore: null,
};

export const FOLDER_ROW: ObjectRow = { kind: 'folder', key: 'docs/img/', name: 'img/' };
