import { GetUserCommand, type IAMClient, type User } from '@aws-sdk/client-iam';

/** Helpers shared by the IAM areas. */

export function hasTags(tags: Record<string, string> | undefined): tags is Record<string, string> {
  return tags !== undefined && Object.keys(tags).length > 0;
}

/** IAM always answers with the entity; a missing one means the emulator broke its contract. */
export function expectEntity<Entity>(entity: Entity | undefined, entityName: string): Entity {
  if (entity === undefined) throw new Error(`The emulator answered without a ${entityName}.`);
  return entity;
}

/** Users and access keys both read a user's tags this way. */
export async function getSdkUser(client: IAMClient, userName: string): Promise<User> {
  const response = await client.send(new GetUserCommand({ UserName: userName }));
  return expectEntity(response.User, 'User');
}

/** IAM answers a missing entity, alias or password policy with NoSuchEntity. */
export function isNoSuchEntity(error: unknown): boolean {
  return error instanceof Error && error.name === 'NoSuchEntityException';
}
