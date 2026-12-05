import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import type { HttpStage } from '../apigateway-types';

/** The URL a client calls to reach the stage through the emulator, with a copy button. */
export function StageInvokeUrl({ stage }: { stage: HttpStage }) {
  if (!stage.invokeUrl) return <>{EMPTY_VALUE}</>;
  return <CopyableValue label="Invoke URL" value={stage.invokeUrl} />;
}
