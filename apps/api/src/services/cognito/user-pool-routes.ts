import {
  DescribeUserPoolCommand,
  paginateListUserPools,
} from '@aws-sdk/client-cognito-identity-provider';
import { Hono } from 'hono';
import { validate } from '../../validation.js';
import type { CognitoContext } from './cognito-context.js';
import { poolParamSchema } from './cognito-params.js';
import { toUserPoolDetail, type UserPoolDetail } from './user-pool-mappers.js';

/** ListUserPools takes at most 60 per page. */
const LIST_PAGE_SIZE = 60;

export async function getUserPoolDetail(
  context: CognitoContext,
  userPoolId: string,
): Promise<UserPoolDetail> {
  const { UserPool } = await context
    .cognito()
    .send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  if (!UserPool) throw new Error(`DescribeUserPool returned no pool for ${userPoolId}.`);
  return toUserPoolDetail(UserPool, context.emulatorEndpoint);
}

export async function countUserPools(context: CognitoContext): Promise<number> {
  let count = 0;
  const pages = paginateListUserPools(
    { client: context.cognito(), pageSize: LIST_PAGE_SIZE },
    { MaxResults: LIST_PAGE_SIZE },
  );
  for await (const page of pages) count += page.UserPools?.length ?? 0;
  return count;
}

/**
 * The pool detail every pool page reads (side navigation, overview and each settings section),
 * so it is shared instead of belonging to one area.
 */
export function createUserPoolRoutes(context: CognitoContext): Hono {
  return new Hono().get('/user-pools/:poolId', validate('param', poolParamSchema), async (c) =>
    c.json({ userPool: await getUserPoolDetail(context, c.req.valid('param').poolId) }),
  );
}
