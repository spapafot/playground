import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { isNotFound } from '../../../api/client';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import type { Gateway, GatewayPolicyEngine } from '../tools/tools-types';
import { DisassociateGatewayModal } from './DisassociateGatewayModal';
import { POLICY_LIMITATION, policyEngineId } from './policy-format';
import { usePolicyEngine } from './policy-queries';

interface GatewayPolicyEngineAlertProps {
  gateway: Gateway;
  policyEngine: GatewayPolicyEngine;
}

/**
 * On the page of a gateway that has a policy engine: nothing is enforced. A policy engine that was
 * deleted can only be taken away from here.
 */
export function GatewayPolicyEngineAlert({ gateway, policyEngine }: GatewayPolicyEngineAlertProps) {
  const id = policyEngineId(policyEngine.arn);
  const { data: engine, error } = usePolicyEngine(id);
  const [isDisassociating, setIsDisassociating] = useState(false);
  const isBusy = isSettling(gateway.status);

  return (
    <>
      <Alert
        type="info"
        action={
          <Button
            disabled={isBusy}
            disabledReason={isBusy ? NO_CHANGE_WHILE_SETTLING : undefined}
            onClick={() => setIsDisassociating(true)}
          >
            Disassociate policy engine
          </Button>
        }
      >
        {POLICY_LIMITATION}
      </Alert>
      {isDisassociating && (
        <DisassociateGatewayModal
          engine={{ arn: policyEngine.arn, name: engine?.name ?? id, isDeleted: isNotFound(error) }}
          gateway={gateway}
          onDismiss={() => setIsDisassociating(false)}
        />
      )}
    </>
  );
}
