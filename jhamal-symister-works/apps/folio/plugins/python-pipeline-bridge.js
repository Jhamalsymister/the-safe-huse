/**
 * Copyright (C) 2026 Jhamal Symister
 * Licensed under the GNU General Public License v2.0.
 *
 * Python Folder ETL Bridge.
 * Uses FolioPlugins.pythonBridge from corporate-loaders.js.
 */
(function (global) {
  "use strict";
  if (!global.FolioPlugins || !global.FolioPlugins.pythonBridge) {
    throw new Error("Load corporate-loaders.js before python-pipeline-bridge.js");
  }
})(window);
