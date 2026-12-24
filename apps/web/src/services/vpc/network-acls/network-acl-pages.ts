import type { NetworkAclRuleDirection } from './network-acls-api';

/** The form pages under one network ACL, for their routes and the links to them. */
export const EDIT_RULES_PAGES: Readonly<
  Record<NetworkAclRuleDirection, { segment: string; title: string; tab: string }>
> = {
  inbound: {
    segment: 'edit-inbound-rules',
    title: 'Edit inbound rules',
    tab: 'inbound-rules',
  },
  outbound: {
    segment: 'edit-outbound-rules',
    title: 'Edit outbound rules',
    tab: 'outbound-rules',
  },
};

export const EDIT_SUBNETS_PAGE = {
  segment: 'edit-subnet-associations',
  title: 'Edit subnet associations',
  tab: 'subnet-associations',
} as const;
