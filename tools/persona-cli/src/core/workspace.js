import fs from "node:fs/promises";
import path from "node:path";

export async function resolveWorkspaceRoot(startDir = process.cwd()) {
  let currentDir = path.resolve(startDir);

  while (true) {
    const hasGit = await pathExists(path.join(currentDir, ".git"));
    const hasCodex = await pathExists(path.join(currentDir, ".codex"));
    const hasPackage = await pathExists(path.join(currentDir, "package.json"));

    if (hasGit || hasCodex || hasPackage) {
      return currentDir;
    }

    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      return path.resolve(startDir);
    }
    currentDir = parentDir;
  }
}

export async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export function resolvePersonasRoot(workspaceRoot, overridePath) {
  return overridePath ? path.resolve(overridePath) : path.join(workspaceRoot, "personas");
}
