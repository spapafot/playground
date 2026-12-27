import { useState } from 'react';

import { findDefaultRdsKey, isSameKey, withDefaultRdsKey } from './backups-format';
import { useKmsKeys } from './backups-queries';
import type { Snapshot } from './backups-types';

export interface SnapshotEncryption {
  isEncrypted: boolean;
  setIsEncrypted: (isEncrypted: boolean) => void;
  /** RDS keeps what it makes from an encrypted snapshot encrypted. */
  isFixed: boolean;
  keyArn: string | null;
  setKeyArn: (keyArn: string) => void;
  isKeyMissing: boolean;
  /** The source's key can't be used, so aws/rds is preselected instead. */
  isSourceKeyReplaced: boolean;
  /** The key for the request; undefined without encryption. */
  requestedKey: string | undefined;
}

/** The encryption of a copy or a cluster that is made from a snapshot. */
export function useSnapshotEncryption(snapshot: Snapshot): SnapshotEncryption {
  const { data } = useKmsKeys();
  const [isEncrypted, setIsEncrypted] = useState(snapshot.encrypted);
  const [chosenKeyArn, setKeyArn] = useState<string | null>(null);

  // Until a key is chosen, the source's key (or aws/rds) is preselected. Not before the list is
  // there, or a snapshot with its own key would get aws/rds.
  const keys = data ? withDefaultRdsKey(data) : [];
  const sourceKey = keys.find((key) => isSameKey(key, snapshot.kmsKeyId));
  const defaultKey = sourceKey ?? findDefaultRdsKey(keys);
  const keyArn = chosenKeyArn ?? defaultKey?.arn ?? null;
  return {
    isEncrypted,
    setIsEncrypted,
    isFixed: snapshot.encrypted,
    keyArn,
    setKeyArn,
    isKeyMissing: isEncrypted && !keyArn,
    isSourceKeyReplaced:
      data !== undefined && snapshot.kmsKeyId !== null && !sourceKey && chosenKeyArn === null,
    requestedKey: isEncrypted ? (keyArn ?? undefined) : undefined,
  };
}
