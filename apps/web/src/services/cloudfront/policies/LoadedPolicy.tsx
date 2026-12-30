import type { ReactNode } from 'react';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { PolicyBase, PolicyDetail, PolicyKind } from '../cloudfront-types';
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
  const { label } = POLICY_KINDS[kind];
  const query = usePolicy(kind, policyId);
  const { error, refetch } = query;
  const policy = isForm ? freshData(query) : query.data;

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title={`${label.charAt(0).toUpperCase()}${label.slice(1)} not found`}
        message={`The ${label} ${policyId} does not exist.`}
        backHref={cloudFrontPaths.policies(kind)}
        backText="View all policies"
      />
    );
  }
  if (error && !policy) {
    return (
      <ResourceErrorAlert error={error} resourceLabel={label} onRetry={() => void refetch()} />
    );
  }
  if (!policy) return <LoadingState text={`Loading ${label}`} />;
  if (!isForm) return children(policy);
  return <OpenedForm openedWith={policy}>{children}</OpenedForm>;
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
