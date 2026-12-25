import { functionNameFromArn } from './lambda-trigger-options';

/** Playground adds this statement with a trigger; one covers every trigger with the function. */
function invokeStatementId(poolId: string): string {
  return `playground-cognito-${poolId}`;
}

/** What stays on a function that a trigger no longer invokes. */
export function KeptPermissionNote({ poolId, lambdaArn }: { poolId: string; lambdaArn: string }) {
  return (
    <span>
      <b>{functionNameFromArn(lambdaArn)}</b> keeps the permission that lets this user pool invoke
      it. If Playground added it, it is the statement <b>{invokeStatementId(poolId)}</b> of the
      function&apos;s resource-based policy. When no other trigger of this user pool uses the
      function, you can delete the statement on the function&apos;s Configuration tab, under
      Permissions.
    </span>
  );
}
