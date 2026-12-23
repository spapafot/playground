import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { DescriptionField, isDescriptionValid } from '../components/DescriptionField';
import { trafficMirrorFilterPaths } from '../vpc-paths';
import type { TrafficMirrorFilterSettings } from './filters-api';
import { useCreateTrafficMirrorFilter } from './filters-queries';
import { type MirrorRuleDraft, toRules } from './mirror-rules';
import { MirrorRulesEditor } from './MirrorRulesEditor';
import { NetworkServicesField } from './NetworkServicesField';

export function CreateTrafficMirrorFilterPage() {
  const [description, setDescription] = useState('');
  const [mirrorsAmazonDns, setMirrorsAmazonDns] = useState(false);
  const [inbound, setInbound] = useState<MirrorRuleDraft[]>([]);
  const [outbound, setOutbound] = useState<MirrorRuleDraft[]>([]);

  function toSettings(): TrafficMirrorFilterSettings | null {
    const [inboundRules, outboundRules] = [toRules(inbound), toRules(outbound)];
    if (!inboundRules || !outboundRules || !isDescriptionValid(description)) return null;
    return {
      description: description.trim() || undefined,
      mirrorsAmazonDns,
      inboundRules,
      outboundRules,
    };
  }

  return (
    <CreateResourceForm
      resourceType="traffic mirror filter"
      description="A traffic mirror filter decides which traffic of the mirror source is copied to the mirror target."
      paths={trafficMirrorFilterPaths}
      namePlaceholder="my-traffic-mirror-filter-01"
      creation={useCreateTrafficMirrorFilter()}
      toSettings={toSettings}
      getId={(filter) => filter.trafficMirrorFilterId}
      renderSections={(showErrors) => [
        <MirrorRulesEditor
          key="inbound"
          direction="Inbound"
          drafts={inbound}
          showErrors={showErrors}
          onChange={setInbound}
        />,
        <MirrorRulesEditor
          key="outbound"
          direction="Outbound"
          drafts={outbound}
          showErrors={showErrors}
          onChange={setOutbound}
        />,
      ]}
    >
      {(showErrors) => [
        <DescriptionField
          key="description"
          value={description}
          showErrors={showErrors}
          onChange={setDescription}
        />,
        <NetworkServicesField
          key="network-services"
          mirrorsAmazonDns={mirrorsAmazonDns}
          onChange={setMirrorsAmazonDns}
        />,
      ]}
    </CreateResourceForm>
  );
}
