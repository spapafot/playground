import { cloudwatchPaths } from '../cloudwatch-paths';

const LIST_PATH = cloudwatchPaths.metricStreams;

function streamPath(name: string): string {
  return `${LIST_PATH}/${encodeURIComponent(name)}`;
}

export const metricStreamPaths = {
  list: LIST_PATH,
  create: `${LIST_PATH}/create`,
  stream: streamPath,
  edit: (name: string) => `${streamPath(name)}/edit`,
};
