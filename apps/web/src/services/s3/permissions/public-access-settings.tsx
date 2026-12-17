import type { ReactNode } from 'react';

import type { PublicAccessBlock } from '../s3-types';

export interface PublicAccessSetting {
  id: keyof PublicAccessBlock;
  /** Bold label with one word in italics, as the console prints it. */
  label: ReactNode;
  description: string;
}

export const BLOCK_ALL_PUBLIC_ACCESS_LABEL: ReactNode = (
  <strong>
    Block <em>all</em> public access
  </strong>
);

/** A bucket without a configuration blocks nothing. */
export const BLOCK_NOTHING: PublicAccessBlock = {
  blockPublicAcls: false,
  ignorePublicAcls: false,
  blockPublicPolicy: false,
  restrictPublicBuckets: false,
};

/** What a new bucket gets. */
export const BLOCK_EVERYTHING: PublicAccessBlock = {
  blockPublicAcls: true,
  ignorePublicAcls: true,
  blockPublicPolicy: true,
  restrictPublicBuckets: true,
};

/** The four individual Block Public Access settings, in the console's order. */
export const PUBLIC_ACCESS_SETTINGS: ReadonlyArray<PublicAccessSetting> = [
  {
    id: 'blockPublicAcls',
    label: (
      <strong>
        Block public access to buckets and objects granted through <em>new</em> access control lists
        (ACLs)
      </strong>
    ),
    description:
      'S3 will block public access permissions applied to newly added buckets or objects, and ' +
      'prevent the creation of new public access ACLs for existing buckets and objects. This ' +
      "setting doesn't change any existing permissions that allow public access to S3 resources " +
      'using ACLs.',
  },
  {
    id: 'ignorePublicAcls',
    label: (
      <strong>
        Block public access to buckets and objects granted through <em>any</em> access control lists
        (ACLs)
      </strong>
    ),
    description: 'S3 will ignore all ACLs that grant public access to buckets and objects.',
  },
  {
    id: 'blockPublicPolicy',
    label: (
      <strong>
        Block public access to buckets and objects granted through <em>new</em> public bucket or
        access point policies
      </strong>
    ),
    description:
      'S3 will block new bucket and access point policies that grant public access to buckets ' +
      "and objects. This setting doesn't change any existing policies that allow public access " +
      'to S3 resources.',
  },
  {
    id: 'restrictPublicBuckets',
    label: (
      <strong>
        Block public and cross-account access to buckets and objects through <em>any</em> public
        bucket or access point policies
      </strong>
    ),
    description:
      'S3 will ignore public and cross-account access for buckets or access points with ' +
      'policies that grant public access to buckets and objects.',
  },
];

export function blocksAllPublicAccess(settings: PublicAccessBlock): boolean {
  return PUBLIC_ACCESS_SETTINGS.every((setting) => settings[setting.id]);
}
