/// <reference lib="webworker" />
/** Packs the land somewhere else, so nobody has to wait for it. */
self.onmessage = async ({ data }: MessageEvent<Uint8Array>) => {
  try {
    const small = await new Response(
      new Blob([data as BlobPart])
        .stream()
        .pipeThrough(new CompressionStream("deflate-raw")),
    ).arrayBuffer();
    self.postMessage(small, { transfer: [small] });
  } catch {
    // Whoever asked has to do it alone.
    self.postMessage(null);
  }
};
