import fs from "node:fs/promises";
import path from "node:path";

export function slugify(value) {
  const slug = String(value)
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (slug) {
    return slug;
  }

  return `persona_${Date.now()}`;
}

export function canonicalizeUrl(rawUrl) {
  const value = String(rawUrl ?? "").trim();
  if (!value) {
    return value;
  }

  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") {
      url.protocol = "https:";
    }
    url.hash = "";
    if (url.pathname !== "/") {
      url.pathname = url.pathname.replace(/\/+$/, "");
    }
    url.searchParams.sort();
    return url.toString();
  } catch {
    return value.replace(/\/+$/, "");
  }
}

export async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readText(filePath) {
  return fs.readFile(filePath, "utf8");
}

export async function writeText(filePath, content) {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, content, "utf8");
}

export async function readJson(filePath, fallback = null) {
  try {
    const content = await fs.readFile(filePath, "utf8");
    return JSON.parse(content);
  } catch {
    return fallback;
  }
}

export async function writeJson(filePath, data) {
  await writeText(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

export function toIsoString(date = new Date()) {
  return date.toISOString();
}

export function trimExcerpt(content, maxLength = 1600) {
  const normalized = String(content).trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength).trim()}\n...`;
}

export function normalizeWhitespace(content) {
  return String(content).replace(/\r\n/g, "\n");
}

export function containsCjk(content) {
  return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(
    String(content)
  );
}

export async function loadEnvFile(startDir = process.cwd()) {
  let currentDir = path.resolve(startDir);

  while (true) {
    const envPath = path.join(currentDir, ".env");
    if (await fileExists(envPath)) {
      const envContent = await readText(envPath);
      for (const rawLine of envContent.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#") || !line.includes("=")) {
          continue;
        }

        const delimiterIndex = line.indexOf("=");
        const key = line.slice(0, delimiterIndex).trim();
        const value = line.slice(delimiterIndex + 1).trim().replace(/^"(.*)"$/, "$1");
        if (key && !process.env[key]) {
          process.env[key] = value;
        }
      }
      return envPath;
    }

    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      return null;
    }
    currentDir = parentDir;
  }
}
