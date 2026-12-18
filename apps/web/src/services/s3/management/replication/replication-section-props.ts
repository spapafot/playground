import type { ReplicationDraft, ReplicationErrors } from './replication-draft';

/** Every container of the replication rule form edits a part of the same draft. */
export interface ReplicationSectionProps {
  draft: ReplicationDraft;
  onChange: (change: Partial<ReplicationDraft>) => void;
  /** Undefined until the form was submitted once. */
  errors: ReplicationErrors | undefined;
}
