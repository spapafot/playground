import { useEffect, useRef, useState } from 'react';

import { isNotFound, type ApiError } from '../../../api/client';
import type { ImageSummary } from '../images/images-types';
import { useLaunchTemplate } from '../launch-templates/launch-templates-queries';
import type {
  LaunchTemplateDetail,
  LaunchTemplateVersionSummary,
} from '../launch-templates/launch-templates-types';
import type { SourceTemplateSelection } from './SourceTemplateFields';
import { useLaunchImage } from './use-launch-image';

/** Why the form has no settings of the chosen template: a link can name one that is gone. */
interface SourceTemplateProblem {
  template?: string;
  version?: string;
}

function problemOf(
  { launchTemplateId, version }: SourceTemplateSelection,
  template: { data: LaunchTemplateDetail | undefined; error: ApiError | null },
): SourceTemplateProblem {
  if (!launchTemplateId) return {};
  if (template.error) {
    return {
      template: isNotFound(template.error)
        ? `The launch template ${launchTemplateId} does not exist in this Region. Select another one.`
        : `The launch template ${launchTemplateId} could not be loaded: ${template.error.message}`,
    };
  }
  const versions = template.data?.versions;
  return !version || !versions || versions.some((item) => String(item.versionNumber) === version)
    ? {}
    : { version: `Version ${version} of the launch template does not exist. Select another one.` };
}

/**
 * The template and version a form starts from. A chosen template moves to its default version,
 * and each chosen version is handed to onApply once, with its AMI when that exists.
 * Pass a stable onApply (useCallback).
 */
export function useSourceTemplate(
  initial: SourceTemplateSelection,
  onApply: (version: LaunchTemplateVersionSummary, image: ImageSummary | undefined) => void,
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

  const version = template.data?.versions.find(
    (item) => String(item.versionNumber) === source.version,
  );
  const { image, isReady } = useLaunchImage(version?.data.imageId);

  useEffect(() => {
    const key = `${source.launchTemplateId}:${source.version}`;
    if (!version || !isReady || appliedKey.current === key) return;
    appliedKey.current = key;
    onApply(version, image);
  }, [version, source, image, isReady, onApply]);

  return { source, setSource, template, problem: problemOf(source, template) };
}
