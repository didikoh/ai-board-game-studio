import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { initialSettings, parseSettings, ProviderError, type Settings } from "./settings";

const file = path.join(process.env.STUDIO_DATA_DIR || path.join(process.cwd(), "data"), "providers.json");

export async function readSettings(): Promise<Settings> {
  try {
    return parseSettings(JSON.parse(await readFile(file, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return initialSettings();
    throw new ProviderError("无法读取 data/providers.json，请检查文件内容和访问权限。");
  }
}

export async function saveSettings(settings: Settings) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  await mkdir(path.dirname(file), { recursive: true });
  try {
    await writeFile(tmp, JSON.stringify(settings, null, 2), { mode: 0o600, flag: "wx" });
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true });
  }
}
