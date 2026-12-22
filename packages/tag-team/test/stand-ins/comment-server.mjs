// Answers for the workers.dev address that tool.mjs says it deployed to.
globalThis.fetch = async (url) => {
  const { hostname, pathname } = new URL(url);
  const isUp = hostname.endsWith(".example.workers.dev") && pathname.endsWith("/previews");
  return isUp ? Response.json([]) : new Response("", { status: 404 });
};
