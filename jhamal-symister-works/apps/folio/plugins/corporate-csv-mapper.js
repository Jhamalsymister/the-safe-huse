/**
 * Copyright (C) 2026 Jhamal Symister
 * Licensed under the GNU General Public License v2.0.
 *
 * Corporate CSV & Spreadsheet Mapper.
 * Uses FolioPlugins.corporateCsvMapper from corporate-loaders.js.
 */
(function (global) {
  "use strict";
  if (!global.FolioPlugins || !global.FolioPlugins.corporateCsvMapper) {
    throw new Error("Load corporate-loaders.js before corporate-csv-mapper.js");
  }
})(window);
