import { expect, openPreview, postComment, test } from "./fixtures.js";

test("waits for the next comment instead of polling the agent", async ({ page, site }) => {
  await openPreview(page, site.url);
  const waiting = site.runCli("comments", "--wait");
  await postComment(page, "#title", "Here you go");
  expect(await waiting).toContain("> Here you go");
});

test("an agent on another machine only needs the link", async ({ page, site, sharePreview }) => {
  await openPreview(page, site.url);
  await postComment(page, "#title", "From far away");
  const elsewhere = await sharePreview("9");
  expect(await elsewhere.runCli("comments", site.url)).toContain("> From far away");
  await elsewhere.runCli("resolve", "1", "Done from here", "--url", site.url, "--as", "Codex");
  const allComments = await site.runCli("comments", "--all");
  expect(allComments).toContain("(resolved)");
  expect(allComments).toContain("Codex replied:\n> Done from here");
});

test("explains problems without a stack trace", async ({ site }) => {
  const getError = async (...cliArguments: string[]): Promise<string> => {
    const failure = await site.runCli(...cliArguments).catch((error) => error);
    expect(failure.code).toBe(1);
    expect(failure.stderr).not.toContain("    at ");
    return failure.stderr;
  };
  expect(await getError("resolve", "9")).toContain("There is no comment 9.");
  expect(await getError("resolve")).toContain("Add the comment’s number");
  expect(await getError("reply", "1")).toContain("Add your reply");
  expect(await getError("comments", "localhost:9")).toContain("Couldn’t reach http://localhost:9");
  expect(await getError("3000", "--port", "abc")).toContain("“abc” isn’t a port");
  expect(await getError("3000", "--no-tunnel", "--port", new URL(site.url).port)).toContain(
    "is taken",
  );
  expect(await getError("comments", "--sideways")).toContain("Unknown option '--sideways'");
});
