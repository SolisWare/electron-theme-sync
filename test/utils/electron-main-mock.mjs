/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { EventEmitter } from "node:events";

class NativeThemeMock extends EventEmitter {
  shouldUseDarkColors = false;
  #themeSource = "system";

  get themeSource() {
    return this.#themeSource;
  }

  set themeSource(value) {
    this.#themeSource = value;
    this.shouldUseDarkColors = value === "dark";
    this.emit("updated");
  }
}

export function createElectronMainMock() {
  const handlers = new Map();
  const sentMessages = [];
  const nativeTheme = new NativeThemeMock();

  const ipcMain = {
    handle(channel, handler) {
      if (handlers.has(channel)) {
        throw new Error(`Handler already registered for ${channel}`);
      }
      handlers.set(channel, handler);
    },
    removeHandler(channel) {
      handlers.delete(channel);
    },
  };

  const webContents = {
    getAllWebContents() {
      return [
        {
          send(channel, state) {
            sentMessages.push({ channel, state });
          },
        },
      ];
    },
  };

  return { handlers, ipcMain, nativeTheme, sentMessages, webContents };
}
