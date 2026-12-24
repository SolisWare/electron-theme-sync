/*
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";
import type { ThemeMode } from "./types.js";

let temporaryFileSequence = 0;

export function readPersistedMode(filePath: string): ThemeMode | null {
  try {
    if (!existsSync(filePath)) {
      return null;
    }

    const raw = JSON.parse(readFileSync(filePath, "utf-8"));
    if (raw?.mode === "system" || raw?.mode === "light" || raw?.mode === "dark") {
      return raw.mode;
    }
    return null;
  } catch {
    // Corrupt or unreadable file — fall back to system default rather than throwing.
    return null;
  }
}

export function resolvePersistedFilePath(
  persistPath: string,
  fileName: unknown = "theme-sync.json"
): string {
  if (
    typeof fileName !== "string" ||
    fileName.length === 0 ||
    fileName === "." ||
    fileName === ".." ||
    isAbsolute(fileName) ||
    basename(fileName) !== fileName ||
    fileName.includes("/") ||
    fileName.includes("\\")
  ) {
    throw new TypeError(
      "electron-theme-sync: fileName must be a file name without directory segments."
    );
  }

  return join(persistPath, fileName);
}

export function writePersistedMode(filePath: string, mode: ThemeMode): void {
  const temporaryFilePath = `${filePath}.${process.pid}.${temporaryFileSequence++}.tmp`;

  try {
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(temporaryFilePath, JSON.stringify({ mode }), "utf-8");
    renameSync(temporaryFilePath, filePath);
  } catch {
    // Persistence is a nice-to-have, not a correctness requirement — swallow write errors
    // rather than crashing the main process over a settings file.
    try {
      unlinkSync(temporaryFilePath);
    } catch {
      // The temporary file may not have been created or may already have been moved.
    }
  }
}
