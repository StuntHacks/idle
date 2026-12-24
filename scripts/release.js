const fs = require("fs");
const { execFileSync } = require("child_process");

const MAIN_BRANCH = "master";
const REMOTE = "origin";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

const abort = (message) => {
  console.error(`Abort: ${message}`);
  process.exit(1);
};

const { version } = JSON.parse(fs.readFileSync("package.json", "utf8"));
const branch = `releases/v${version}`;

try {
  const current = git("rev-parse", "--abbrev-ref", "HEAD");
  if (current !== MAIN_BRANCH) abort(`you are on ${current}, switch to ${MAIN_BRANCH} first`);
  if (git("status", "--porcelain")) abort("you have uncommitted changes.");

  git("fetch", REMOTE, MAIN_BRANCH);
  if (git("rev-parse", "HEAD") !== git("rev-parse", "FETCH_HEAD")) {
    abort(`${MAIN_BRANCH} is not in sync with ${REMOTE}/${MAIN_BRANCH}`);
  }

  if (git("branch", "--list", branch) || git("ls-remote", "--heads", REMOTE, `refs/heads/${branch}`)) {
    abort(`${branch} already exists`);
  }

  git("push", REMOTE, `HEAD:refs/heads/${branch}`);
  git("branch", "--track", branch, `${REMOTE}/${branch}`);
} catch (error) {
  abort(error.message.split("\n")[0]);
}

console.log(`Successfully pushed ${branch}`);
