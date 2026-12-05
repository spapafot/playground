import { useEffect, useRef, useState } from 'react';

import { useLaunchTemplate } from '../launch-templates/launch-templates-queries';
import type { LaunchTemplateVersionSummary } from '../launch-templates/launch-templates-types';
import type { SourceTemplateSelection } from './SourceTemplateFields';

/**
 * The template and version a form starts from. A chosen template moves to its default version,
 * and each chosen version is handed to onApply once, when ready is true (the AMIs are loaded).
 * Pass a stable onApply (useCallback).
 */
export function useSourceTemplate(
  initial: SourceTemplateSelection,
  onApply: (version: LaunchTemplateVersionSummary) => void,
  ready: boolean,
) {
  const [source, setSource] = useState<SourceTemplateSelection>(initial);
  const template = useLaunchTemplate(source.launchTemplateId ?? '');
  const appliedKey = useRef<string | null>(null);
  const defaultVersion = template.data?.defaultVersionNumber ?? null;

  useEffect(() => {
    if (source.launchTemplateId && source.version === null && defaultVersion !== null) {
      setSource((current) => ({ ...current, version: String(defaultVersion) }));
    }
  }, [source.launchTemplateId, source.version, defaultVersion]);

  useEffect(() => {
    const version = template.data?.versions.find(
      (item) => String(item.versionNumber) === source.version,
    );
    const key = `${source.launchTemplateId}:${source.version}`;
    if (!version || !ready || appliedKey.current === key) return;
    appliedKey.current = key;
    onApply(version);
  }, [template.data, source, ready, onApply]);

  return { source, setSource, template };
}
