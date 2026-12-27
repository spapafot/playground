import { type LoadedState, useLoadedState } from '../../../api/use-loaded-state';
import { lightsailQueryKeys } from '../lightsail-queries';
import type { WebAddressResource, WebAddressSummary } from './web-addresses-types';

interface OpenedAttachment extends Pick<
  LoadedState<WebAddressSummary[]>,
  'hasChanged' | 'reloadAfter'
> {
  /** The resource that the dialog names, and that the API compares with the current one. */
  resource: WebAddressResource | null;
}

/** What a web address was attached to when its dialog was opened, or after a refused save. */
export function useOpenedAttachment(
  webAddresses: WebAddressSummary[],
  name: string,
): OpenedAttachment {
  const { state, hasChanged, reloadAfter } = useLoadedState(
    lightsailQueryKeys.webAddresses,
    webAddresses,
  );
  return {
    resource: state.find((webAddress) => webAddress.name === name)?.attachedResource ?? null,
    hasChanged,
    reloadAfter,
  };
}
