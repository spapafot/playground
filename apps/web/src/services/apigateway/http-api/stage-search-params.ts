import { useSearchParams } from 'react-router-dom';

import type { HttpStage } from '../apigateway-types';

const STAGE_PARAM = 'stage';
const ROUTE_PARAM = 'route';
const DEFAULT_STAGE_NAME = '$default';

export interface StageSelection {
  /** The stage in the URL, or null when none is chosen. */
  stageName: string | null;
  /** The route whose settings are open, or null. */
  routeKey: string | null;
  selectStage: (stageName: string | null) => void;
  selectRoute: (routeKey: string | null) => void;
}

/**
 * The stage (and route) a page shows, kept in the URL so the header's stage control, the
 * page content and a reload agree. Choosing another stage closes the open route, whose
 * settings belong to the old stage.
 */
export function useStageSelection(): StageSelection {
  const [searchParams, setSearchParams] = useSearchParams();

  function update(changes: Record<string, string | null>): void {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [name, value] of Object.entries(changes)) {
          if (value === null) next.delete(name);
          else next.set(name, value);
        }
        return next;
      },
      { replace: true },
    );
  }

  return {
    stageName: searchParams.get(STAGE_PARAM),
    routeKey: searchParams.get(ROUTE_PARAM),
    selectStage: (stageName) => update({ [STAGE_PARAM]: stageName, [ROUTE_PARAM]: null }),
    selectRoute: (routeKey) => update({ [ROUTE_PARAM]: routeKey }),
  };
}

/** The console opens stage settings on $default, so Playground falls back to it, then the first. */
export function findShownStage<Stage extends Pick<HttpStage, 'name'>>(
  stages: readonly Stage[],
  stageName: string | null,
): Stage | undefined {
  if (stageName !== null) return stages.find((stage) => stage.name === stageName);
  return stages.find((stage) => stage.name === DEFAULT_STAGE_NAME) ?? stages[0];
}
