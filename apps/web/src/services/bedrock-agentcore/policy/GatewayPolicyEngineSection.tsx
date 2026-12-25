import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { isNotFound } from '../../../api/client';
import { RouterLink } from '../../../components/RouterLink';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import type { Gateway, GatewayPolicyEngine } from '../tools/tools-types';
import { DisassociateGatewayModal } from './DisassociateGatewayModal';
import { formatPolicyEngineMode, policyEngineId } from './policy-format';
import { policyPaths } from './policy-paths';
import { usePolicyEngine } from './policy-queries';
import { PolicyLimitation } from './PolicyLimitation';

interface GatewayPolicyEngineSectionProps {
  gateway: Gateway;
  policyEngine: GatewayPolicyEngine;
}

/**
 * Built without a capture: the policy engine on the page of its gateway. A gateway goes on naming
 * one that was deleted, and only from here can it be taken away then.
 */
export function GatewayPolicyEngineSection({
  gateway,
  policyEngine,
}: GatewayPolicyEngineSectionProps) {
  const id = policyEngineId(policyEngine.arn);
  const { data: engine, error } = usePolicyEngine(id);
  const [isDisassociating, setIsDisassociating] = useState(false);
  const isDeleted = isNotFound(error);
  const isBusy = isSettling(gateway.status);
  const name = engine?.name ?? id;

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button
              disabled={isBusy}
              disabledReason={isBusy ? NO_CHANGE_WHILE_SETTLING : undefined}
              onClick={() => setIsDisassociating(true)}
            >
              Disassociate
            </Button>
          }
        >
          Policy engine
        </Header>
      }
    >
      <SpaceBetween size="l">
        <PolicyLimitation />
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'Policy engine',
              value: isDeleted ? (
                `${id} (deleted)`
              ) : (
                <RouterLink href={policyPaths.engine(id)}>{id}</RouterLink>
              ),
            },
            {
              label: 'Policy enforcement mode',
              value: formatPolicyEngineMode(policyEngine.mode),
            },
          ]}
        />
      </SpaceBetween>
      {isDisassociating && (
        <DisassociateGatewayModal
          engine={{ arn: policyEngine.arn, name, isDeleted }}
          gateway={gateway}
          onDismiss={() => setIsDisassociating(false)}
        />
      )}
    </Container>
  );
}
