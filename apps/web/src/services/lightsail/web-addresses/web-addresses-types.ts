// DTOs of apps/api/src/services/lightsail/web-addresses.

export interface WebAddressResource {
  arn: string | null;
  name: string;
}

export interface WebAddressSummary {
  /** "mysite", or "blog.mysite" for a child web address. */
  name: string;
  /** mysite.amazonlightsail.com */
  webAddress: string;
  /** The name of the web address above a child one. */
  parentName: string | null;
  /**
   * CREATING, CREATE_FAILED, UNATTACHED, ATTACHING, ATTACHED, DETACHING, TRANSFERRING, or IMPLICIT
   * for the parent of a child web address that was not created itself.
   */
  state: string;
  createdAt: string | null;
  attachedResource: WebAddressResource | null;
  /** The distribution that it is being attached or transferred to. */
  attachingResource: WebAddressResource | null;
}

export interface WebAddressAvailability {
  name: string;
  isAvailable: boolean;
}

export interface CreateWebAddressInput {
  name: string;
  /** Refuses a child web address when its parent was deleted meanwhile. */
  needsParent: boolean;
}

export interface AttachWebAddressInput {
  name: string;
  distributionName: string;
}

/** The resource that the page showed as attached; null for none. */
export interface LoadedAttachment {
  resourceArn: string | null;
}

export interface TransferWebAddressInput extends AttachWebAddressInput {
  loaded: LoadedAttachment;
}

export interface DetachWebAddressInput {
  name: string;
  loaded: LoadedAttachment;
}
