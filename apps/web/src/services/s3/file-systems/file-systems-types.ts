import type { TagMap } from '../s3-types';

export interface FileSystemSummary {
  id: string;
  arn: string;
  /** The "Name" tag, or null. */
  name: string | null;
  bucketName: string;
  /** For example "available", "creating" or "misconfigured". */
  status: string;
  statusMessage: string | null;
  creationDate: string | null;
}

export type ImportTrigger = 'ON_DIRECTORY_FIRST_ACCESS' | 'ON_FILE_ACCESS';

export interface ImportRule {
  prefix: string;
  trigger: ImportTrigger;
  sizeLessThan: number;
}

export interface Synchronization {
  importRules: ImportRule[];
  expirationDays: number;
}

export interface StoredSynchronization extends Synchronization {
  /** Changes with every save; S3 Files refuses a save that names an older one. */
  version: number | null;
}

/** Loaded holds the rules as the page last read them, null while the default rules applied. */
export interface SynchronizationChange extends Synchronization {
  loaded: StoredSynchronization | null;
}

export interface SecurityGroupsChange {
  securityGroupIds: string[];
  /** The groups that the dialog was opened with. */
  loaded: string[];
}

export interface FileSystemDetail extends FileSystemSummary {
  prefix: string;
  roleArn: string;
  kmsKeyId: string | null;
  policy: string | null;
  /** Null while the default rules apply. */
  synchronization: StoredSynchronization | null;
  tags: TagMap;
}

export interface CreateFileSystemInput {
  bucketName: string;
  prefix?: string;
  roleArn: string;
  subnetIds: string[];
  tags?: TagMap;
}

export interface CreatedFileSystem {
  fileSystem: FileSystemDetail;
  warnings: string[];
}

export interface PosixUser {
  uid: number;
  gid: number;
  secondaryGids?: number[];
}

export interface RootDirectory {
  path: string;
  /** The owner and permissions of the directory when the access point creates it. */
  creation?: { ownerUid: number; ownerGid: number; permissions: string };
}

export interface FileSystemAccessPoint {
  id: string;
  arn: string;
  name: string | null;
  status: string;
  posixUser: PosixUser | null;
  rootDirectory: RootDirectory | null;
}

export interface FileSystemAccessPointDetail extends FileSystemAccessPoint {
  fileSystemId: string;
  ownerId: string | null;
  clientToken: string | null;
  tags: TagMap;
}

export interface CreateFileSystemAccessPointInput {
  posixUser?: PosixUser;
  rootDirectory?: RootDirectory;
  tags?: TagMap;
}

export interface MountTarget {
  id: string;
  status: string;
  availabilityZoneId: string | null;
  vpcId: string | null;
  subnetId: string;
  ipAddress: string | null;
  networkInterfaceId: string | null;
  securityGroupIds: string[];
}

export interface CreateMountTargetInput {
  subnetId: string;
  securityGroupIds?: string[];
}
