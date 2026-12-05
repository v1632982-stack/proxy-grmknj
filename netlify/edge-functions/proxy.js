export default async (request) => {
  const url = new URL(requeexport default async (request) => {
  const url = new URL(request.url);
  url.hostname = "https://googleapis.com";

  const headers = new Headers(request.headers);
  headers.delete("host");

  const auth = headers.get("authorization");
  if (auth && auth.startsWith("Bearer ")) {
    headers.set("x-goog-api-key", auth.slice(7));
    headers.delete("authorization");
  }

  return fetch(url.toString(), {
    method: request.method,
    headers,
    body: request.body,
  });
};

export const config = { path: "/*" };
  
