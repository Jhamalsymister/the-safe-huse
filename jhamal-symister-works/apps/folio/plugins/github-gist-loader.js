/**
 * Copyright (C) 2026 Jhamal Symister
 * Licensed under the GNU General Public License v2.0.
 *
 * GitHub Raw & Gist Dataset Loader.
 * Uses FolioPlugins.githubGistLoader from corporate-loaders.js.
 */
(function (global) {
  "use strict";
  if (!global.FolioPlugins || !global.FolioPlugins.githubGistLoader) {
    throw new Error("Load corporate-loaders.js before github-gist-loader.js");
  }
})(window);
