export default async (request) => {
  const url = new URL(request.url);
  url.hostname = "generativelanguage.googleapis.com";
  const headers = new Headers(request.headers);
  headers.delete("host");
  const auth = headers.get("authorization");
  if (auth) { url.searchParams.set("key", auth.replace(/^Bearer\s+/i, "").trim()); headers.delete("authorization"); }
  return fetch(url.toString(), { method: request.method, headers, body: request.body });
};
export const config = { path: "/*" };
