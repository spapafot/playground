import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { downloadTextFile } from '../../../utils/download-text-file';
import { getGoneReason } from '../components/gone-resource';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { useFormFlash } from '../../../shell/use-form-flash';
import { clientVpnEndpointPaths } from '../vpc-paths';
import { clientVpnApi, type ClientVpnEndpointSummary } from './client-vpn-api';
import { AVAILABLE, MODIFY_SEGMENT, MODIFY_TITLE } from './client-vpn-pages';
import { useDeleteClientVpnEndpoint } from './client-vpn-queries';

const CONFIGURATION_FILE_NAME = 'downloaded-client-config.ovpn';
const CONFIGURATION_MIME_TYPE = 'application/x-openvpn-profile';

function useConfigurationDownload() {
  const flash = useFormFlash('vpc-client-vpn-configuration');
  return useMutation<string, ApiError, string>({
    mutationFn: clientVpnApi.getConfiguration,
    onSuccess: (configuration) =>
      downloadTextFile(CONFIGURATION_FILE_NAME, configuration, CONFIGURATION_MIME_TYPE),
    onError: (error, endpointId) =>
      flash.reportFailure(error, `Failed to download the client configuration of ${endpointId}`),
  });
}

export function useClientVpnActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<ClientVpnEndpointSummary>> {
  const navigate = useNavigate();
  const download = useConfigurationDownload();
  const deletion = useDeleteClientVpnEndpoint();
  return [
    {
      id: 'modify',
      text: MODIFY_TITLE,
      getDisabledReason: getGoneReason,
      onSelect: ({ clientVpnEndpointId }) =>
        navigate(clientVpnEndpointPaths.subpage(clientVpnEndpointId, MODIFY_SEGMENT)),
    },
    {
      id: 'download',
      text: 'Download client configuration',
      getDisabledReason: getGoneReason,
      onSelect: ({ clientVpnEndpointId }) => download.mutate(clientVpnEndpointId),
    },
    {
      ...manageTagsAction<ClientVpnEndpointSummary>(
        (endpoint) => endpoint.clientVpnEndpointId,
        ['client-vpn-endpoints'],
      ),
      getDisabledReason: getGoneReason,
    },
    {
      id: 'delete',
      text: 'Delete Client VPN endpoint',
      getDisabledReason: (endpoint) =>
        getGoneReason(endpoint) ??
        (endpoint.state === AVAILABLE ? 'Disassociate the target networks first.' : undefined),
      renderDialog: ({ clientVpnEndpointId }, close) => (
        <DeleteResourceModal
          resourceType="Client VPN endpoint"
          name={clientVpnEndpointId}
          deletion={deletion}
          variables={clientVpnEndpointId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
