import { z } from 'zod';

/** "<region>_<id>", for example us-east-1_0080eb409. */
export const USER_POOL_ID_PATTERN = /^[\w-]+_[0-9a-zA-Z]+$/;

export const userPoolIdSchema = z
  .string()
  .regex(USER_POOL_ID_PATTERN, 'Expected a user pool ID such as us-east-1_AbC123');

const MAX_CLIENT_ID_LENGTH = 128;

export const appClientIdSchema = z
  .string()
  .max(MAX_CLIENT_ID_LENGTH)
  .regex(/^[\w+]+$/, 'Expected an app client ID');

/** The route param every /user-pools/:poolId/... path shares. */
export const poolParamSchema = z.object({ poolId: userPoolIdSchema });
