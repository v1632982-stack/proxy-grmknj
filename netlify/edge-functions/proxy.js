export default async (request) => {
  const url = new URL(request.url);
 url.hostname = "generativelanguage.googleapis.com";
  
  const headers = new Headers(request.headers);
  headers.delete("host");

  return fetch(url.toString(), {
    method: request.method,
    headers,
    body: request.body,
  });
};

export const config = { path: "/*" };
