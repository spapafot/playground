import { Hono } from 'hono';
import type { CognitoContext } from '../cognito-context.js';
import { createIdentityProviderRoutes } from './identity-provider-routes.js';
import { createLambdaTriggerRoutes } from './lambda-trigger-routes.js';

/** Routes for social and custom identity providers and Lambda triggers. Paths are absolute under /api/cognito. */
export function createProvidersRoutes(context: CognitoContext): Hono {
  return new Hono()
    .route('/', createIdentityProviderRoutes(context))
    .route('/', createLambdaTriggerRoutes(context));
}
