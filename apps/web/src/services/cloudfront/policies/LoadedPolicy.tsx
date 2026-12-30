import type { ReactNode } from 'react';

import { NotFoundState } from '../../../components/NotFoundState';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { PolicyBase, PolicyDetail, PolicyKind } from '../cloudfront-types';
import { LoadedResource } from '../forms/LoadedResource';
import { POLICY_KINDS } from './policy-kinds';
import { usePolicy } from './policy-queries';

interface LoadedPolicyProps {
  kind: PolicyKind;
  policyId: string;
  /** For a form: waits for a fresh read, and then keeps the policy as it was then. */
  isForm?: boolean;
  children: (policy: PolicyDetail<PolicyBase>) => ReactNode;
}

/** The policy of the address, or what the page shows while there is none. */
export function LoadedPolicy({ kind, policyId, isForm = false, children }: LoadedPolicyProps) {
  return (
    <LoadedResource
      query={usePolicy(kind, policyId)}
      label={POLICY_KINDS[kind].label}
      id={policyId}
      backHref={cloudFrontPaths.policies(kind)}
      backText="View all policies"
      isForm={isForm}
    >
      {children}
    </LoadedResource>
  );
}

/** For an address with another word in place of the kind. */
export function UnknownPolicyKind() {
  return (
    <NotFoundState
      title="Page not found"
      message="CloudFront has no such kind of policy."
      backHref={cloudFrontPaths.policies()}
      backText="View all policies"
    />
  );
}
