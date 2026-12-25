export type ReplicaStatus = 'ACTIVE' | 'INACTIVE' | 'CREATING' | 'DELETING';

export interface UserPoolReplica {
  regionName: string;
  status: ReplicaStatus | null;
  role: 'PRIMARY' | 'SECONDARY' | null;
  userPoolArn: string | null;
}

/** The two that a user sets; Cognito sets the others. */
export type SettableReplicaStatus = 'ACTIVE' | 'INACTIVE';
