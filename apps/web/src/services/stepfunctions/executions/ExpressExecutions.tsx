import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { StartExecutionModal, type StartExecutionTarget } from './StartExecutionModal';

/** In place of the list, which Step Functions keeps only for Standard state machines. */
export function ExpressExecutions({ target }: { target: StartExecutionTarget }) {
  const [isStarting, setIsStarting] = useState(false);
  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button variant="primary" onClick={() => setIsStarting(true)}>
                Start execution
              </Button>
            }
          >
            Executions
          </Header>
        }
      >
        <SpaceBetween size="s">
          <Box>
            Step Functions keeps no list of the executions of an Express state machine. Start one
            here to see its result.
          </Box>
          {target.logGroupName ? (
            <Box>
              Past executions are in the log group{' '}
              <RouterLink href={cloudwatchPaths.logGroup(target.logGroupName)}>
                {target.logGroupName}
              </RouterLink>
              , as far as the log level covers them.
            </Box>
          ) : (
            <Box>Turn on logging to find the events of each execution in CloudWatch Logs.</Box>
          )}
        </SpaceBetween>
      </Container>
      {isStarting && <StartExecutionModal target={target} onDismiss={() => setIsStarting(false)} />}
    </>
  );
}
