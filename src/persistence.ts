/*
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";
import { isThemeMode, type ThemeMode } from "./types.js";

let temporaryFileSequence = 0;

export function readPersistedMode(filePath: string): ThemeMode | null {
  try {
    if (!existsSync(filePath)) {
      return null;
    }

    const mode: unknown = JSON.parse(readFileSync(filePath, "utf-8"))?.mode;
    return isThemeMode(mode) ? mode : null;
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
    fileName.includes("\0") ||
    fileName === "." ||
    fileName === ".." ||
    isAbsolute(fileName) ||
    basename(fileName) !== fileName ||
    fileName.includes("/") ||
    fileName.includes("\\")
  ) {
    throw new TypeError(
      "electron-theme-sync: fileName must be a file name without directory segments or null characters."
    );
  }

  return join(persistPath, fileName);
}

export function writePersistedMode(filePath: string, mode: ThemeMode): void {
  const temporaryFilePath = `${filePath}.${process.pid}.${temporaryFileSequence++}.tmp`;
  let createdTemporaryFile = false;

  try {
    mkdirSync(dirname(filePath), { recursive: true });
    const descriptor = openSync(temporaryFilePath, "wx");
    createdTemporaryFile = true;
    try {
      writeFileSync(descriptor, JSON.stringify({ mode }), "utf-8");
    } finally {
      closeSync(descriptor);
    }
    renameSync(temporaryFilePath, filePath);
  } catch {
    // Keep the in-memory theme active if persistence fails. A failed
    // exclusive open can mean the temporary path belongs to someone else.
    if (!createdTemporaryFile) {
      return;
    }
    try {
      unlinkSync(temporaryFilePath);
    } catch {
      // Cleanup is best effort if the file or directory is no longer accessible.
    }
  }
}
