/**
 * The customer managed policies only this role uses: Playground's Lambda API makes one when it
 * creates an execution role, and deleting the role only detaches it.
 */
async function ownCustomerManagedPolicyArns(api, roleName) {
  const response = await api('GET', `/iam/roles/${encodeURIComponent(roleName)}/policies`).catch(
    () => null,
  );
  const body = response?.ok ? await response.json().catch(() => null) : null;
  return (body?.policies ?? [])
    .filter(
      (policy) =>
        policy.type === 'Customer managed' && policy.attachmentCount === 1 && policy.policyArn,
    )
    .map((policy) => policy.policyArn);
}

/** Deletes a role a smoke step made for a Lambda function, and the managed policy made with it. */
export async function deleteRoleWithOwnPolicies(api, roleName) {
  const policyArns = await ownCustomerManagedPolicyArns(api, roleName);
  // Deleting the role detaches its policies first, so the policies can be deleted after it
  await api('DELETE', `/iam/roles/${encodeURIComponent(roleName)}`).catch(() => {});
  for (const policyArn of policyArns) {
    await api('DELETE', `/iam/policies/${encodeURIComponent(policyArn)}`).catch(() => {});
  }
}
