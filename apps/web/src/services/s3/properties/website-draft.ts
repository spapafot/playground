import { formatJsonDocument, parseJsonRules } from '../json-document';
import type { StaticWebsite, StaticWebsiteInput, WebsiteProtocol } from '../s3-types';

const RULES_NAME = 'redirection rules';

export type HostingType = StaticWebsiteInput['hostingType'];

/** Both hosting types' fields, so switching between them loses nothing. */
export interface WebsiteDraft {
  hostingType: HostingType;
  indexDocument: string;
  errorDocument: string;
  redirectionRules: string;
  hostName: string;
  protocol: WebsiteProtocol | null;
}

export interface WebsiteErrors {
  indexDocument?: string;
  redirectionRules?: string;
  hostName?: string;
}

const EMPTY_DRAFT: WebsiteDraft = {
  hostingType: 'host',
  indexDocument: '',
  errorDocument: '',
  redirectionRules: '',
  hostName: '',
  protocol: null,
};

export function toWebsiteDraft(website: StaticWebsite | null): WebsiteDraft {
  if (!website) return EMPTY_DRAFT;
  if (website.hostingType === 'redirect') {
    const { hostName, protocol } = website;
    return { ...EMPTY_DRAFT, hostingType: 'redirect', hostName, protocol };
  }
  const { redirectionRules } = website;
  return {
    ...EMPTY_DRAFT,
    indexDocument: website.indexDocument,
    errorDocument: website.errorDocument ?? '',
    redirectionRules:
      redirectionRules.length > 0 ? formatJsonDocument(JSON.stringify(redirectionRules)) : '',
  };
}

export function getWebsiteErrors(draft: WebsiteDraft): WebsiteErrors {
  if (draft.hostingType === 'redirect') {
    return draft.hostName.trim() ? {} : { hostName: 'Enter a host name.' };
  }
  const errors: WebsiteErrors = {};
  const indexDocument = draft.indexDocument.trim();
  if (!indexDocument) {
    errors.indexDocument = 'Enter an index document.';
  } else if (indexDocument.includes('/')) {
    errors.indexDocument = "The index document's name can't contain a slash (/).";
  }
  const { errorText } = parseJsonRules(draft.redirectionRules, RULES_NAME);
  if (errorText) errors.redirectionRules = errorText;
  return errors;
}

export function toWebsiteInput(draft: WebsiteDraft): StaticWebsiteInput {
  if (draft.hostingType === 'redirect') {
    return { hostingType: 'redirect', hostName: draft.hostName.trim(), protocol: draft.protocol };
  }
  return {
    hostingType: 'host',
    indexDocument: draft.indexDocument.trim(),
    errorDocument: draft.errorDocument.trim() || null,
    redirectionRules: parseJsonRules(draft.redirectionRules, RULES_NAME).rules,
  };
}
