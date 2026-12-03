import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  inspectWorktree,
  removeBranch,
  removeWorktree,
  sweep,
} from "../../infra/worktree-cleanup.ts";
import { linkWorktree } from "../../infra/worktree-link.ts";

function fixture(t: { after: (fn: () => void) => void }) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "banking-worktree-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const main = join(dir, "main");
  const target = join(dir, "task");
  mkdirSync(main);
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  git(main, "init", "-q", "-b", "main");
  git(main, "config", "user.name", "Test");
  git(main, "config", "user.email", "test@example.com");
  writeFileSync(
    join(main, ".gitignore"),
    ".env\ndata\nrules\nnode_modules\ndata.local\n*.key\n",
  );
  writeFileSync(join(main, "tracked"), "initial");
  mkdirSync(join(main, "data"));
  mkdirSync(join(main, "rules"));
  writeFileSync(join(main, ".env"), "");
  git(main, "add", ".");
  git(main, "commit", "-qm", "initial");
  git(main, "worktree", "add", "-qb", "task", target);
  writeFileSync(join(target, "tracked"), "change");
  git(target, "commit", "-qam", "change");
  const head = git(target, "rev-parse", "HEAD");
  git(main, "merge", "--no-ff", "task", "-m", "merge");
  const merge = git(main, "rev-parse", "HEAD");
  git(main, "update-ref", "refs/remotes/origin/main", merge);
  git(main, "init", "--bare", "-q", join(dir, "origin.git"));
  git(main, "remote", "add", "origin", join(dir, "origin.git"));
  git(main, "push", "-q", "origin", "main");
  const pr = {
    state: "MERGED",
    baseRefName: "main",
    headRefName: "task",
    headRefOid: head,
    mergeCommit: { oid: merge },
    url: "https://example.com/pr/1",
  };
  return { main, target, pr, git };
}

test("setup links ignored files and remains safe on repeated runs", (t) => {
  const { main, target } = fixture(t);
  linkWorktree(target);
  linkWorktree(target);
  for (const name of [".env", "data", "rules"])
    assert.equal(readlinkSync(join(target, name)), join(main, name));
  assert.throws(() => linkWorktree(main), /linked worktree/);
});

test("setup preserves local data and creates no partial links", (t) => {
  const { target } = fixture(t);
  mkdirSync(join(target, "data"));
  assert.throws(() => linkWorktree(target), /Preserve/);
  assert.equal(lstatSync(join(target, "data")).isDirectory(), true);
  assert.equal(existsSync(join(target, ".env")), false);
});

test("setup preserves an incorrect symlink", (t) => {
  const { target } = fixture(t);
  symlinkSync("/missing", join(target, "rules"));
  assert.throws(() => linkWorktree(target), /Preserve/);
  assert.equal(readlinkSync(join(target, "rules")), "/missing");
});

function nestedRules(t: { after: (fn: () => void) => void }) {
  const result = fixture(t);
  const { main, target, git } = result;
  const rules = join(main, "rules");
  git(rules, "init", "-q", "-b", "main");
  git(rules, "config", "user.name", "Test");
  git(rules, "config", "user.email", "test@example.com");
  writeFileSync(join(rules, "categories.json"), "{}");
  git(rules, "add", ".");
  git(rules, "commit", "-qm", "initial");
  git(rules, "worktree", "add", "-qb", "t3/task", join(target, "rules"));
  return { ...result, rules };
}

test("setup replaces a clean nested rules worktree with the link", (t) => {
  const { main, target, rules, git } = nestedRules(t);
  linkWorktree(target);
  assert.equal(readlinkSync(join(target, "rules")), join(main, "rules"));
  assert.equal(git(rules, "branch", "--list", "t3/task"), "");
  assert.equal(git(rules, "worktree", "list").split("\n").length, 1);
});

test("setup preserves a nested rules worktree with new commits", (t) => {
  const { target, rules, git } = nestedRules(t);
  writeFileSync(join(target, "rules", "categories.json"), "[]");
  git(join(target, "rules"), "commit", "-qam", "edit");
  assert.throws(() => linkWorktree(target), /Preserve/);
  assert.equal(lstatSync(join(target, "rules")).isDirectory(), true);
  assert.notEqual(git(rules, "branch", "--list", "t3/task"), "");
});

test("cleanup removes a merged worktree with a clean nested rules worktree", (t) => {
  const { main, target, rules, pr, git } = nestedRules(t);
  removeWorktree(main, target, pr);
  assert.equal(existsSync(target), false);
  assert.equal(git(rules, "branch", "--list", "t3/task"), "");
  assert.equal(git(rules, "worktree", "list").split("\n").length, 1);
});

test("cleanup removes only the merged worktree and local branch", (t) => {
  const { main, target, pr, git } = fixture(t);
  linkWorktree(target);
  mkdirSync(join(target, "node_modules"));
  writeFileSync(join(target, "node_modules", "dependency"), "replaceable");
  mkdirSync(join(target, "data.local"));
  writeFileSync(join(target, "data.local", "banking.db"), "replaceable");
  const inspection = inspectWorktree(main, target, pr);
  assert.equal(inspection.head, pr.headRefOid);
  assert.equal(existsSync(target), true);
  removeWorktree(main, target, pr);
  assert.equal(existsSync(target), false);
  assert.equal(existsSync(join(main, "data")), true);
  assert.equal(existsSync(join(main, "rules")), true);
  assert.equal(git(main, "branch", "--list", "task"), "");
  assert.equal(git(main, "rev-parse", "HEAD"), pr.mergeCommit.oid);
});

for (const name of ["tracked", "untracked", "private.key"]) {
  test(`cleanup preserves ${name}`, (t) => {
    const { main, target, pr } = fixture(t);
    writeFileSync(join(target, name), "keep");
    assert.throws(() => removeWorktree(main, target, pr), /Preserve/);
    assert.equal(existsSync(join(target, name)), true);
  });
}

test("cleanup refuses active, locked, and main worktrees", (t) => {
  const { main, target, pr, git } = fixture(t);
  assert.throws(() => inspectWorktree(target, target, pr), /another checkout/);
  assert.throws(() => inspectWorktree(target, main, pr), /main checkout/);
  git(main, "worktree", "lock", target);
  assert.throws(() => removeWorktree(main, target, pr), /locked/);
});

test("cleanup refuses a closed PR or mismatched branch", (t) => {
  const { main, target, pr } = fixture(t);
  for (const change of [
    { state: "CLOSED" },
    { headRefName: "another" },
    { baseRefName: "other" },
    { mergeCommit: null },
  ])
    assert.throws(
      () => removeWorktree(main, target, { ...pr, ...change }),
      /merged PR/,
    );
});

test("cleanup preserves commits after the PR merge", (t) => {
  const { main, target, pr, git } = fixture(t);
  writeFileSync(join(target, "tracked"), "later");
  git(target, "commit", "-qam", "later");
  assert.throws(() => removeWorktree(main, target, pr), /merged PR/);
  assert.equal(existsSync(target), true);
});

test("cleanup requires the branch and merge commit in origin main", (t) => {
  const { main, target, pr, git } = fixture(t);
  git(main, "update-ref", "refs/remotes/origin/main", "HEAD^1");
  assert.throws(() => removeWorktree(main, target, pr));
  git(main, "update-ref", "refs/remotes/origin/main", pr.headRefOid);
  assert.throws(() => removeWorktree(main, target, pr));
  assert.equal(existsSync(target), true);
});

test("branch cleanup preserves local data and supports later worktree removal", (t) => {
  const { main, target, pr, git } = fixture(t);
  writeFileSync(join(target, "private.key"), "keep");
  git(target, "config", "branch.task.remote", "origin");
  git(target, "config", "branch.task.merge", "refs/heads/task");
  removeBranch(target, target, pr);
  removeBranch(target, target, pr);
  assert.equal(git(main, "branch", "--list", "task"), "");
  assert.equal(git(target, "rev-parse", "HEAD"), pr.headRefOid);
  assert.equal(git(target, "rev-parse", "--abbrev-ref", "HEAD"), "HEAD");
  assert.throws(() => git(main, "config", "--get", "branch.task.remote"));
  assert.equal(existsSync(join(target, "private.key")), true);
  assert.throws(() => removeWorktree(main, target, pr), /Preserve/);
  rmSync(join(target, "private.key"));
  removeWorktree(main, target, pr);
  assert.equal(existsSync(target), false);
});

test("branch cleanup waits for remote deletion", (t) => {
  const { main, target, pr, git } = fixture(t);
  git(main, "push", "-q", "origin", "task");
  assert.throws(
    () => removeBranch(target, target, pr),
    /remote branch deletion/,
  );
  assert.equal(git(target, "rev-parse", "--abbrev-ref", "HEAD"), "task");
});

test("branch cleanup preserves unmerged commits and changed branch references", (t) => {
  const { main, target, pr, git } = fixture(t);
  git(main, "update-ref", "refs/remotes/origin/main", "HEAD^1");
  assert.throws(() => removeBranch(target, target, pr));
  git(main, "update-ref", "refs/remotes/origin/main", pr.mergeCommit.oid);
  git(target, "switch", "--detach", pr.headRefOid);
  git(main, "update-ref", "refs/heads/task", pr.mergeCommit.oid);
  assert.throws(() => removeBranch(target, target, pr), /changed local branch/);
  assert.equal(git(main, "rev-parse", "task"), pr.mergeCommit.oid);
});

test("sweep cleans merged tasks and merged orphan branches only", (t) => {
  const { main, target, pr, git } = fixture(t);
  const open = join(target, "..", "open");
  git(main, "worktree", "add", "-qb", "t3/open", open);
  writeFileSync(join(open, "tracked"), "open");
  git(open, "commit", "-qam", "open");
  git(main, "branch", "t3/orphan", pr.headRefOid);
  git(main, "branch", "t3/unmerged", "t3/open");

  const branches = sweep(main, [pr], true, true);
  assert.deepEqual(branches.at(-1), { orphanBranches: ["t3/orphan"] });
  assert.equal(git(target, "rev-parse", "--abbrev-ref", "HEAD"), "HEAD");
  assert.equal(
    git(main, "branch", "--list", "task", "t3/*", "--format=%(refname:short)"),
    "t3/open\nt3/unmerged",
  );

  sweep(main, [pr], true, false);
  assert.equal(existsSync(target), false);
  assert.equal(existsSync(open), true);
});
