import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readlinkSync, symlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const run = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const isWorktree = (source: string, target: string) =>
  !!lstatSync(target, { throwIfNoEntry: false })?.isDirectory() &&
  run(source, "worktree", "list", "--porcelain")
    .split("\n")
    .includes(`worktree ${target}`);

export function nestedWorktree(source: string, target: string) {
  if (!isWorktree(source, target)) return;
  if (run(target, "status", "--porcelain", "--untracked-files=all")) return;
  try {
    run(
      target,
      "merge-base",
      "--is-ancestor",
      "HEAD",
      run(source, "rev-parse", "HEAD"),
    );
  } catch {
    return;
  }
  return { branch: run(target, "branch", "--show-current") };
}

export function releaseNestedWorktree(source: string, target: string) {
  const nested = nestedWorktree(source, target);
  if (!nested) return;
  run(source, "worktree", "remove", target);
  if (nested.branch) run(source, "branch", "-d", nested.branch);
}

export function linkWorktree(cwd = process.cwd()) {
  const git = (...args: string[]) => run(cwd, ...args);
  const root = git("rev-parse", "--show-toplevel");
  const common = git("rev-parse", "--path-format=absolute", "--git-common-dir");
  if (git("rev-parse", "--absolute-git-dir") === common)
    throw new Error("Run setup from a linked worktree.");
  const main = dirname(common);
  const links = [".env", "data", "rules"].map((name) => ({
    source: join(main, name),
    target: join(root, name),
  }));
  for (const { source, target } of links) {
    if (!existsSync(source))
      throw new Error(`The setup source is missing: ${source}`);
    git("check-ignore", "-q", target);
    if (isWorktree(source, target)) continue;
    const stat = lstatSync(target, { throwIfNoEntry: false });
    if (
      stat &&
      (!stat.isSymbolicLink() || resolve(root, readlinkSync(target)) !== source)
    )
      throw new Error(`Preserve the existing setup path: ${target}`);
  }
  for (const { source, target } of links)
    if (!lstatSync(target, { throwIfNoEntry: false }))
      symlinkSync(source, target);
  git("config", "core.hooksPath", ".githooks");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  linkWorktree();
  console.log("Worktree links are ready.");
}
