interface WorkerConfigOptions {
  name: string;
  projectKey: string;
}

// What Wrangler needs to put the comment server on an account. Durable Objects
// with SQLite are part of Cloudflare's free plan.
export const createWorkerConfig = ({ name, projectKey }: WorkerConfigOptions) => ({
  name,
  main: "worker.js",
  compatibility_date: "2026-12-01",
  compatibility_flags: ["nodejs_compat"],
  workers_dev: true,
  preview_urls: false,
  vars: { PROJECT_KEY: projectKey },
  durable_objects: { bindings: [{ name: "COMMENTS", class_name: "ProjectComments" }] },
  migrations: [{ tag: "v1", new_sqlite_classes: ["ProjectComments"] }],
});
