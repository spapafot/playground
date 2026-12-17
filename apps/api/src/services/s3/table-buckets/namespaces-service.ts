import {
  CreateNamespaceCommand,
  DeleteNamespaceCommand,
  ListNamespacesCommand,
} from '@aws-sdk/client-s3tables';
import { collectPages, toIso } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import { tableBucketArn } from './table-buckets-service.js';

export interface NamespaceSummary {
  name: string;
  creationDate: string | null;
}

/** S3 Tables sends a namespace as a list, but allows one level only. */
export function toNamespaceName(levels: readonly string[] | undefined): string {
  return (levels ?? []).join('.');
}

export async function listNamespaces(
  context: S3AreaContext,
  bucketName: string,
): Promise<NamespaceSummary[]> {
  const tableBucketARN = await tableBucketArn(context, bucketName);
  const namespaces = await collectPages(async (continuationToken) => {
    const page = await context
      .s3Tables()
      .send(new ListNamespacesCommand({ tableBucketARN, continuationToken }));
    return { items: page.namespaces, nextToken: page.continuationToken };
  });
  return namespaces.map(({ namespace, createdAt }) => ({
    name: toNamespaceName(namespace),
    creationDate: toIso(createdAt),
  }));
}

export async function createNamespace(
  context: S3AreaContext,
  bucketName: string,
  name: string,
): Promise<void> {
  const tableBucketARN = await tableBucketArn(context, bucketName);
  await context.s3Tables().send(new CreateNamespaceCommand({ tableBucketARN, namespace: [name] }));
}

export async function deleteNamespace(
  context: S3AreaContext,
  bucketName: string,
  namespace: string,
): Promise<void> {
  const tableBucketARN = await tableBucketArn(context, bucketName);
  await context.s3Tables().send(new DeleteNamespaceCommand({ tableBucketARN, namespace }));
}
