/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import React from "react";
import ReactDOM from "react-dom/client";

import { ThemeSwitcher } from "./ThemeSwitcher.jsx";
import "./styles.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Could not find the renderer root element.");
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ThemeSwitcher />
  </React.StrictMode>
);
