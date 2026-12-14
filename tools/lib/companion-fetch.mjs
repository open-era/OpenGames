// Read only the requested data, with a limit even if the response is compressed or chunked.
export async function readBytes(url, limit, request = fetch, timeout = 20_000) {
  const response = await request(url, { redirect: 'error', signal: AbortSignal.timeout(timeout) });
  if (!response.ok || !response.body) throw new Error(`${url} returned HTTP ${response.status}`);
  const chunks = [];
  let received = 0;
  for await (const chunk of response.body) {
    received += chunk.length;
    if (received > limit) throw new Error(`Response from ${url} exceeded ${limit} bytes`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, received);
}

export async function readJson(url, limit, request) {
  return JSON.parse((await readBytes(url, limit, request)).toString('utf8'));
}
