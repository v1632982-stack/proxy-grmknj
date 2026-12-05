export const config = { runtime: 'edge' };

export default async function handler(req) {
  const url = new URL(req.url);
  url.hostname = 'https://googleapis.com';
  url.pathname = url.pathname.replace(/^\/api\/proxy/, '');

  const headers = new Headers(req.headers);
  headers.delete('host');

  return fetch(url.toString(), {
    method: req.method,
    headers,
    body: req.body,
  });
}
