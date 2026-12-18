/** Sends an archive as a file download named "<name>.zip". */
export function zipResponse(archive: Uint8Array, name: string): Response {
  return new Response(new Uint8Array(archive), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}.zip`,
    },
  });
}
