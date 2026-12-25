import { Hono } from 'hono';
import type { CognitoContext } from '../cognito-context.js';
import { createAppClientRoutes } from './app-client-routes.js';
import { createBrandingRoutes } from './branding-routes.js';
import { createCustomDomainRoutes } from './custom-domain-routes.js';
import { createHostedUiLogoRoutes } from './hosted-ui-logo-routes.js';
import { createResourceServerRoutes } from './resource-server-routes.js';
import { createStyleEditorRoutes } from './style-editor-routes.js';

/** Routes for app clients, resource servers, the domain and managed login. Paths are absolute under /api/cognito. */
export function createApplicationsRoutes(context: CognitoContext): Hono {
  return new Hono()
    .route('/', createAppClientRoutes(context))
    .route('/', createResourceServerRoutes(context))
    .route('/', createBrandingRoutes(context))
    .route('/', createCustomDomainRoutes(context))
    .route('/', createHostedUiLogoRoutes(context))
    .route('/', createStyleEditorRoutes(context));
}
