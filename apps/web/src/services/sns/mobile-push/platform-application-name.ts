/** arn:aws:sns:<region>:<account>:app/<platform>/<name> */
export function platformApplicationName(applicationArn: string): string {
  return applicationArn.slice(applicationArn.lastIndexOf('/') + 1);
}
