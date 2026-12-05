import { cognitoPaths } from '../cognito-paths';

const PROVIDERS_PATTERN = cognitoPaths.sectionPattern('providers');
const EXTENSIONS_PATTERN = cognitoPaths.sectionPattern('extensions');

const ADD_PROVIDER_SEGMENT = 'add';
// Under their own segment: "add" is itself a valid OIDC or SAML provider name
const PROVIDER_DETAILS_SEGMENT = 'details';
const EDIT_SEGMENT = 'edit';
// The console's own path for Add Lambda trigger is ".../extensions/lambda/create"
const ADD_TRIGGER_SEGMENT = 'lambda/create';
const TRIGGER_SEGMENT = 'lambda';

function providerPath(poolId: string, providerName: string): string {
  return `${cognitoPaths.section(poolId, 'providers')}/${PROVIDER_DETAILS_SEGMENT}/${encodeURIComponent(providerName)}`;
}

/** Paths of the providers area's pages; the section pages come from cognitoPaths.section. */
export const providersPaths = {
  providers: (poolId: string) => cognitoPaths.section(poolId, 'providers'),
  addProviderPattern: `${PROVIDERS_PATTERN}/${ADD_PROVIDER_SEGMENT}`,
  addProvider: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'providers')}/${ADD_PROVIDER_SEGMENT}`,
  providerPattern: `${PROVIDERS_PATTERN}/${PROVIDER_DETAILS_SEGMENT}/:providerName`,
  /** Names can hold a slash ("my/oidc"), so they are encoded as one segment. */
  provider: providerPath,
  editProviderPattern: `${PROVIDERS_PATTERN}/${PROVIDER_DETAILS_SEGMENT}/:providerName/${EDIT_SEGMENT}`,
  editProvider: (poolId: string, providerName: string) =>
    `${providerPath(poolId, providerName)}/${EDIT_SEGMENT}`,

  extensions: (poolId: string) => cognitoPaths.section(poolId, 'extensions'),
  addTriggerPattern: `${EXTENSIONS_PATTERN}/${ADD_TRIGGER_SEGMENT}`,
  addTrigger: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'extensions')}/${ADD_TRIGGER_SEGMENT}`,
  editTriggerPattern: `${EXTENSIONS_PATTERN}/${TRIGGER_SEGMENT}/:trigger/${EDIT_SEGMENT}`,
  editTrigger: (poolId: string, trigger: string) =>
    `${cognitoPaths.section(poolId, 'extensions')}/${TRIGGER_SEGMENT}/${encodeURIComponent(trigger)}/${EDIT_SEGMENT}`,
};

const LAMBDA_FUNCTIONS_PATH = '/lambda/functions';

/** Playground's Lambda pages, linked by path only (as lambdaPaths builds them). */
export const lambdaPagePaths = {
  function: (functionName: string) =>
    `${LAMBDA_FUNCTIONS_PATH}/${encodeURIComponent(functionName)}`,
  createFunction: `${LAMBDA_FUNCTIONS_PATH}/create`,
};
