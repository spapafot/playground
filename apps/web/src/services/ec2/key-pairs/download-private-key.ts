import { downloadTextFile } from '../../../utils/download-text-file';
import type { KeyFormat } from './key-pair-types';

const MIME_TYPES: Record<KeyFormat, string> = {
  pem: 'application/x-pem-file',
  ppk: 'application/octet-stream',
};

/** Saves the new private key as <name>.pem or <name>.ppk, as the console does after create. */
export function downloadPrivateKey(keyName: string, format: KeyFormat, keyMaterial: string): void {
  downloadTextFile(`${keyName}.${format}`, keyMaterial, MIME_TYPES[format]);
}
