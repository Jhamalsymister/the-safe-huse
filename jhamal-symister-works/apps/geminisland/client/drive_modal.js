/**
 * Copyright (C) 2026 Jhamal Symister
 * Licensed under the GNU General Public License v2.0.
 */
// Google Drive Workspace Modal Controller for GeminIsland
// Built strictly with safe DOM APIs (textContent) and explicit confirmation dialogs for all mutating/destructive Drive calls.

import {
  DriveAuthError,
  createDriveFile,
  createDriveFolder,
  downloadDriveImageAsDataUrl,
  getDriveAccessToken,
  getDriveAccountInfo,
  getDriveCurrentUser,
  googleDriveSignIn,
  googleDriveSignOut,
  initDriveAuth,
  listDriveFiles,
  readDriveFileText,
  renameDriveFile,
  trashDriveFile,
  updateDriveFileContent,
} from "./google_drive.js";

function formatBytes(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

function getFileCategoryLabel(mimeType) {
  if (!mimeType) return "File";
  if (mimeType === "application/vnd.google-apps.folder") return "Folder";
  if (mimeType === "application/vnd.google-apps.document") return "Google Doc";
  if (mimeType === "application/vnd.google-apps.spreadsheet") return "Google Sheet";
  if (mimeType === "application/vnd.google-apps.presentation") return "Google Slides";
  if (mimeType.startsWith("image/")) return "Image";
  if (mimeType === "application/json") return "JSON";
  if (mimeType.startsWith("text/")) return "Text";
  return "File";
}

function isImageMime(mimeType) {
  return typeof mimeType === "string" && mimeType.startsWith("image/");
}

function isReadablePromptMime(mimeType, name = "") {
  if (
    mimeType === "application/vnd.google-apps.document" ||
    mimeType === "application/json" ||
    (typeof mimeType === "string" && mimeType.startsWith("text/"))
  ) {
    return true;
  }
  return /\.(txt|md|json)$/i.test(name);
}

function isWritableOverwritableMime(mimeType, name = "") {
  return mimeType === "application/json" || /\.json$/i.test(name);
}

function buildGoogleSignInButton() {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "gsi-material-button";

  const state = document.createElement("div");
  state.className = "gsi-material-button-state";
  btn.appendChild(state);

  const wrapper = document.createElement("div");
  wrapper.className = "gsi-material-button-content-wrapper";

  const iconWrap = document.createElement("div");
  iconWrap.className = "gsi-material-button-icon";
  iconWrap.innerHTML = `
    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style="display: block;">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
      <path fill="none" d="M0 0h48v48H0z"></path>
    </svg>
  `;

  const contents = document.createElement("span");
  contents.className = "gsi-material-button-contents";
  contents.textContent = "Sign in with Google";

  const sr = document.createElement("span");
  sr.style.display = "none";
  sr.textContent = "Sign in with Google";

  wrapper.appendChild(iconWrap);
  wrapper.appendChild(contents);
  wrapper.appendChild(sr);
  btn.appendChild(wrapper);
  return btn;
}

export function createDriveController({
  dialogEl = null,
  onUseImageDataUrl = null,
  onUsePromptText = null,
  getWorldSnapshotData = null,
  captureCanvasPng = null,
  onAuthStatusChange = null,
  showToast = null,
} = {}) {
  let dialog = dialogEl || document.getElementById("drive-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "drive-dialog";
    document.body.appendChild(dialog);
  }
  dialog.classList.add("drive-dialog");
  dialog.setAttribute("closedby", "any");

  let needsAuth = true;
  let isLoggingIn = false;
  let isLoadingFiles = false;
  let isBusyAction = false;
  let activeFilter = "all";
  let searchQuery = "";
  let currentFolderId = "";
  let folderTrail = []; // [{ id, name }]
  let files = [];
  let accountInfo = null;
  let errorMsg = "";
  let pendingConfirm = null; // { title, message, confirmLabel, danger, onConfirm }
  let pendingInputModal = null; // { title, label, initialValue, confirmLabel, requiresConfirmStep, onSubmit }

  const shell = document.createElement("div");
  shell.className = "drive-shell";
  dialog.appendChild(shell);

  // Light-dismiss backdrop click
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog && !pendingConfirm && !pendingInputModal) {
      dialog.close();
    }
  });

  // Hidden local file input for uploading any file directly to Google Drive
  const uploadInput = document.createElement("input");
  uploadInput.type = "file";
  uploadInput.hidden = true;
  shell.appendChild(uploadInput);

  uploadInput.addEventListener("change", async () => {
    const file = uploadInput.files?.[0];
    uploadInput.value = "";
    if (!file) return;
    await runBusy(async () => {
      await createDriveFile({
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        content: file,
        parentId: currentFolderId,
      });
      showToast?.(`Uploaded "${file.name}" to Google Drive`);
      await loadFiles();
    });
  });

  function handleDriveError(err) {
    if (err instanceof DriveAuthError) {
      needsAuth = true;
      onAuthStatusChange?.(false);
      errorMsg = err.message;
      render();
      return;
    }
    errorMsg = err?.message || "Google Drive request failed.";
    render();
  }

  async function runBusy(fn) {
    if (isBusyAction) return;
    isBusyAction = true;
    errorMsg = "";
    render();
    try {
      await fn();
    } catch (err) {
      handleDriveError(err);
    } finally {
      isBusyAction = false;
      render();
    }
  }

  async function loadAccountAndFiles() {
    if (!getDriveAccessToken()) {
      needsAuth = true;
      onAuthStatusChange?.(false);
      render();
      return;
    }
    isLoadingFiles = true;
    errorMsg = "";
    render();
    try {
      const [about, fileList] = await Promise.all([
        getDriveAccountInfo().catch(() => null),
        listDriveFiles({
          query: searchQuery,
          filter: activeFilter,
          folderId: currentFolderId,
        }),
      ]);
      accountInfo = about;
      files = fileList;
      needsAuth = false;
      onAuthStatusChange?.(true);
    } catch (err) {
      handleDriveError(err);
    } finally {
      isLoadingFiles = false;
      render();
    }
  }

  async function loadFiles() {
    if (!getDriveAccessToken()) {
      needsAuth = true;
      onAuthStatusChange?.(false);
      render();
      return;
    }
    isLoadingFiles = true;
    errorMsg = "";
    render();
    try {
      files = await listDriveFiles({
        query: searchQuery,
        filter: activeFilter,
        folderId: currentFolderId,
      });
    } catch (err) {
      handleDriveError(err);
    } finally {
      isLoadingFiles = false;
      render();
    }
  }

  async function handleSignIn() {
    if (isLoggingIn) return;
    isLoggingIn = true;
    errorMsg = "";
    render();
    try {
      await googleDriveSignIn();
      needsAuth = false;
      onAuthStatusChange?.(true);
      await loadAccountAndFiles();
    } catch (err) {
      if (err?.code !== "auth/popup-closed-by-user") {
        errorMsg = err?.message || "Could not sign in with Google.";
      }
      needsAuth = !getDriveAccessToken();
      onAuthStatusChange?.(!needsAuth);
    } finally {
      isLoggingIn = false;
      render();
    }
  }

  async function handleSignOut() {
    pendingConfirm = null;
    pendingInputModal = null;
    await googleDriveSignOut();
    files = [];
    accountInfo = null;
    currentFolderId = "";
    folderTrail = [];
    needsAuth = true;
    onAuthStatusChange?.(false);
    render();
  }

  async function handleSaveSnapshot() {
    const snapshot = getWorldSnapshotData?.();
    if (!snapshot) return;
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    const defaultName = `GeminIsland-Snapshot-${stamp}.json`;
    await runBusy(async () => {
      const jsonText = JSON.stringify(snapshot, null, 2);
      const created = await createDriveFile({
        name: defaultName,
        mimeType: "application/json",
        content: jsonText,
        description: "GeminIsland 3D world snapshot exported from GeminIsland",
        parentId: currentFolderId,
      });
      showToast?.(`Saved "${created.name}" to Google Drive`);
      await loadFiles();
    });
  }

  async function handleSavePostcard() {
    if (!captureCanvasPng) return;
    await runBusy(async () => {
      const blob = await captureCanvasPng();
      if (!blob) {
        throw new Error("Could not capture the 3D island canvas.");
      }
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
      const created = await createDriveFile({
        name: `GeminIsland-Postcard-${stamp}.png`,
        mimeType: "image/png",
        content: blob,
        description: "3D voxel island postcard captured in GeminIsland",
        parentId: currentFolderId,
      });
      showToast?.(`Saved postcard "${created.name}" to Google Drive`);
      await loadFiles();
    });
  }

  function requestOverwriteWithSnapshot(file) {
    const snapshot = getWorldSnapshotData?.();
    if (!snapshot) return;
    pendingConfirm = {
      title: "Overwrite file in Google Drive?",
      message: `This will replace the entire contents of "${file.name}" with the current GeminIsland snapshot.`,
      confirmLabel: "Overwrite file",
      danger: true,
      onConfirm: async () => {
        pendingConfirm = null;
        await runBusy(async () => {
          await updateDriveFileContent({
            fileId: file.id,
            mimeType: "application/json",
            content: JSON.stringify(snapshot, null, 2),
          });
          showToast?.(`Updated "${file.name}" in Google Drive`);
          await loadFiles();
        });
      },
    };
    render();
  }

  function requestTrashFile(file) {
    pendingConfirm = {
      title: "Move file to Google Drive Trash?",
      message: `Are you sure you want to move "${file.name}" to your Google Drive Trash? You can restore it later from Drive Trash.`,
      confirmLabel: "Move to Trash",
      danger: true,
      onConfirm: async () => {
        pendingConfirm = null;
        await runBusy(async () => {
          await trashDriveFile(file.id);
          showToast?.(`Moved "${file.name}" to Trash`);
          await loadFiles();
        });
      },
    };
    render();
  }

  function requestRenameFile(file) {
    pendingInputModal = {
      title: "Rename file",
      label: `New name for "${file.name}"`,
      initialValue: file.name,
      confirmLabel: "Continue",
      onSubmit: (nextName) => {
        const cleaned = nextName.trim();
        pendingInputModal = null;
        if (!cleaned || cleaned === file.name) {
          render();
          return;
        }
        pendingConfirm = {
          title: "Confirm file rename",
          message: `Rename "${file.name}" to "${cleaned}" in Google Drive?`,
          confirmLabel: "Rename",
          danger: false,
          onConfirm: async () => {
            pendingConfirm = null;
            await runBusy(async () => {
              await renameDriveFile(file.id, cleaned);
              showToast?.(`Renamed to "${cleaned}"`);
              await loadFiles();
            });
          },
        };
        render();
      },
    };
    render();
  }

  function requestNewFolder() {
    pendingInputModal = {
      title: "Create Google Drive folder",
      label: "Folder name",
      initialValue: "GeminIsland Saves",
      confirmLabel: "Create Folder",
      onSubmit: async (folderName) => {
        const cleaned = folderName.trim();
        pendingInputModal = null;
        if (!cleaned) {
          render();
          return;
        }
        await runBusy(async () => {
          await createDriveFolder(cleaned, currentFolderId);
          showToast?.(`Created folder "${cleaned}"`);
          await loadFiles();
        });
      },
    };
    render();
  }

  async function handleUseImage(file) {
    await runBusy(async () => {
      const dataUrl = await downloadDriveImageAsDataUrl(file.id);
      dialog.close();
      onUseImageDataUrl?.(dataUrl, file.name);
      showToast?.(`Loaded "${file.name}" into builder`);
    });
  }

  async function handleUsePrompt(file) {
    await runBusy(async () => {
      const raw = await readDriveFileText(file);
      let promptText = raw.trim();
      if (file.mimeType === "application/json" || /\.json$/i.test(file.name)) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed?.name && parsed?.description) {
            promptText = `${parsed.name}: ${parsed.description}`;
          } else if (Array.isArray(parsed?.creations) && parsed.creations[0]) {
            const first = parsed.creations[0];
            promptText = first.creatorPrompt || `${first.name} — ${first.description}`;
          }
        } catch {
          // Use raw text slice below
        }
      }
      const clipped = promptText.replace(/\s+/g, " ").trim().slice(0, 460);
      if (!clipped) {
        throw new Error(`"${file.name}" does not contain readable text.`);
      }
      dialog.close();
      onUsePromptText?.(clipped, file.name);
      showToast?.(`Imported prompt from "${file.name}"`);
    });
  }

  function renderHeader() {
    const header = document.createElement("div");
    header.className = "drive-header";

    const titleGroup = document.createElement("div");
    titleGroup.className = "drive-title-group";

    const badge = document.createElement("span");
    badge.className = "drive-logo-badge";
    badge.innerHTML = `
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path fill="#0F9D58" d="M8.5 3.5L1.8 15.1l3.4 5.9L11.9 9.4z"/>
        <path fill="#4285F4" d="M5.2 21h13.6l3.4-5.9H8.6z"/>
        <path fill="#F4B400" d="M15.5 3.5H8.5l6.7 11.6h7z"/>
      </svg>
    `;

    const title = document.createElement("h2");
    title.className = "drive-title";
    title.textContent = "Google Drive";

    titleGroup.appendChild(badge);
    titleGroup.appendChild(title);
    header.appendChild(titleGroup);

    const rightActions = document.createElement("div");
    rightActions.className = "drive-header-actions";

    if (!needsAuth) {
      const signOutBtn = document.createElement("button");
      signOutBtn.type = "button";
      signOutBtn.className = "drive-text-btn";
      signOutBtn.textContent = "Sign out";
      signOutBtn.addEventListener("click", handleSignOut);
      rightActions.appendChild(signOutBtn);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "cb-close-btn";
    closeBtn.setAttribute("aria-label", "Close Google Drive");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => dialog.close());
    rightActions.appendChild(closeBtn);

    header.appendChild(rightActions);
    return header;
  }

  function renderAuthView() {
    const wrap = document.createElement("div");
    wrap.className = "drive-auth-wrap";

    const card = document.createElement("div");
    card.className = "drive-auth-card";

    const heading = document.createElement("h3");
    heading.className = "drive-auth-heading";
    heading.textContent = "Connect your Google Drive";

    const desc = document.createElement("p");
    desc.className = "drive-auth-desc";
    desc.textContent =
      "Import reference photos or descriptions straight into the 3D builder, save island snapshots, and capture 3D postcards to Drive.";

    const gsiBtn = buildGoogleSignInButton();
    gsiBtn.disabled = isLoggingIn;
    gsiBtn.addEventListener("click", handleSignIn);

    card.appendChild(heading);
    card.appendChild(desc);
    card.appendChild(gsiBtn);

    if (errorMsg) {
      const err = document.createElement("p");
      err.className = "drive-error";
      err.textContent = errorMsg;
      card.appendChild(err);
    }

    wrap.appendChild(card);
    return wrap;
  }

  function renderMainView() {
    const body = document.createElement("div");
    body.className = "drive-main";

    // Account bar + quick export actions
    const accountBar = document.createElement("div");
    accountBar.className = "drive-account-bar";

    const userMeta = document.createElement("div");
    userMeta.className = "drive-user-meta";
    const userObj = accountInfo?.user || getDriveCurrentUser();
    const displayName = userObj?.displayName || userObj?.emailAddress || userObj?.email || "Connected";
    const email = userObj?.emailAddress || userObj?.email || "";
    const quota = accountInfo?.storageQuota;
    const quotaStr =
      quota?.usage && quota?.limit
        ? `${formatBytes(quota.usage)} of ${formatBytes(quota.limit)} used`
        : email;

    const nameEl = document.createElement("div");
    nameEl.className = "drive-user-name";
    nameEl.textContent = displayName;
    const subEl = document.createElement("div");
    subEl.className = "drive-user-sub";
    subEl.textContent = quotaStr;
    userMeta.appendChild(nameEl);
    if (quotaStr) userMeta.appendChild(subEl);
    accountBar.appendChild(userMeta);

    const exportGroup = document.createElement("div");
    exportGroup.className = "drive-export-group";

    const postcardBtn = document.createElement("button");
    postcardBtn.type = "button";
    postcardBtn.className = "drive-action-pill";
    postcardBtn.disabled = isBusyAction;
    postcardBtn.textContent = "Save 3D Postcard";
    postcardBtn.addEventListener("click", handleSavePostcard);

    const snapshotBtn = document.createElement("button");
    snapshotBtn.type = "button";
    snapshotBtn.className = "drive-action-pill drive-action-primary";
    snapshotBtn.disabled = isBusyAction;
    snapshotBtn.textContent = "Save Island JSON";
    snapshotBtn.addEventListener("click", handleSaveSnapshot);

    const uploadBtn = document.createElement("button");
    uploadBtn.type = "button";
    uploadBtn.className = "drive-action-pill";
    uploadBtn.disabled = isBusyAction;
    uploadBtn.textContent = "Upload";
    uploadBtn.addEventListener("click", () => uploadInput.click());

    const folderBtn = document.createElement("button");
    folderBtn.type = "button";
    folderBtn.className = "drive-action-pill";
    folderBtn.disabled = isBusyAction;
    folderBtn.textContent = "+ Folder";
    folderBtn.addEventListener("click", requestNewFolder);

    exportGroup.appendChild(postcardBtn);
    exportGroup.appendChild(snapshotBtn);
    exportGroup.appendChild(uploadBtn);
    exportGroup.appendChild(folderBtn);
    accountBar.appendChild(exportGroup);
    body.appendChild(accountBar);

    // Search & Filters
    const toolbar = document.createElement("div");
    toolbar.className = "drive-toolbar";

    const searchForm = document.createElement("form");
    searchForm.className = "drive-search-form";
    searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      loadFiles();
    });

    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.className = "drive-search-input";
    searchInput.placeholder = "Search Google Drive…";
    searchInput.value = searchQuery;
    searchInput.setAttribute("aria-label", "Search Google Drive");
    searchInput.addEventListener("input", (e) => {
      searchQuery = e.target.value;
    });

    const searchBtn = document.createElement("button");
    searchBtn.type = "submit";
    searchBtn.className = "drive-chip-btn";
    searchBtn.textContent = "Search";

    searchForm.appendChild(searchInput);
    searchForm.appendChild(searchBtn);
    toolbar.appendChild(searchForm);

    const filterRow = document.createElement("div");
    filterRow.className = "drive-filters";
    const filterDefs = [
      { id: "all", label: "All" },
      { id: "images", label: "Images" },
      { id: "docs", label: "Docs & JSON" },
      { id: "folders", label: "Folders" },
    ];
    for (const f of filterDefs) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `drive-chip-btn${activeFilter === f.id ? " is-active" : ""}`;
      chip.textContent = f.label;
      chip.addEventListener("click", () => {
        activeFilter = f.id;
        loadFiles();
      });
      filterRow.appendChild(chip);
    }

    const refreshBtn = document.createElement("button");
    refreshBtn.type = "button";
    refreshBtn.className = "drive-chip-btn";
    refreshBtn.textContent = "Refresh";
    refreshBtn.addEventListener("click", () => loadFiles());
    filterRow.appendChild(refreshBtn);
    toolbar.appendChild(filterRow);
    body.appendChild(toolbar);

    // Breadcrumbs when inside a folder
    if (folderTrail.length > 0) {
      const crumbs = document.createElement("div");
      crumbs.className = "drive-breadcrumbs";

      const rootBtn = document.createElement("button");
      rootBtn.type = "button";
      rootBtn.className = "drive-crumb-btn";
      rootBtn.textContent = "My Drive";
      rootBtn.addEventListener("click", () => {
        currentFolderId = "";
        folderTrail = [];
        loadFiles();
      });
      crumbs.appendChild(rootBtn);

      folderTrail.forEach((folder, idx) => {
        const sep = document.createElement("span");
        sep.className = "drive-crumb-sep";
        sep.textContent = "/";
        crumbs.appendChild(sep);

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "drive-crumb-btn";
        btn.textContent = folder.name;
        btn.addEventListener("click", () => {
          currentFolderId = folder.id;
          folderTrail = folderTrail.slice(0, idx + 1);
          loadFiles();
        });
        crumbs.appendChild(btn);
      });

      body.appendChild(crumbs);
    }

    if (errorMsg) {
      const err = document.createElement("div");
      err.className = "drive-error-banner";
      err.textContent = errorMsg;
      body.appendChild(err);
    }

    // File list
    const listWrap = document.createElement("div");
    listWrap.className = "drive-file-list";

    if (isLoadingFiles) {
      const loading = document.createElement("div");
      loading.className = "drive-empty-state";
      loading.textContent = "Loading Google Drive files…";
      listWrap.appendChild(loading);
    } else if (files.length === 0) {
      const empty = document.createElement("div");
      empty.className = "drive-empty-state";
      empty.textContent = "No matching files found in this view.";
      listWrap.appendChild(empty);
    } else {
      for (const file of files) {
        const row = document.createElement("div");
        row.className = "drive-file-row";

        const info = document.createElement("div");
        info.className = "drive-file-info";

        const titleRow = document.createElement("div");
        titleRow.className = "drive-file-name-row";

        const badge = document.createElement("span");
        badge.className = "drive-type-tag";
        badge.textContent = getFileCategoryLabel(file.mimeType);
        titleRow.appendChild(badge);

        const isFolder = file.mimeType === "application/vnd.google-apps.folder";
        if (isFolder) {
          const folderLink = document.createElement("button");
          folderLink.type = "button";
          folderLink.className = "drive-folder-link";
          folderLink.textContent = file.name;
          folderLink.addEventListener("click", () => {
            currentFolderId = file.id;
            folderTrail = [...folderTrail, { id: file.id, name: file.name }];
            activeFilter = "all";
            loadFiles();
          });
          titleRow.appendChild(folderLink);
        } else {
          const nameSpan = document.createElement("span");
          nameSpan.className = "drive-file-name";
          nameSpan.textContent = file.name;
          titleRow.appendChild(nameSpan);
        }

        info.appendChild(titleRow);

        const meta = document.createElement("div");
        meta.className = "drive-file-meta";
        const parts = [formatDate(file.modifiedTime), formatBytes(file.size)].filter(Boolean);
        meta.textContent = parts.join(" · ");
        info.appendChild(meta);

        row.appendChild(info);

        const actions = document.createElement("div");
        actions.className = "drive-file-actions";

        if (isImageMime(file.mimeType)) {
          const useImgBtn = document.createElement("button");
          useImgBtn.type = "button";
          useImgBtn.className = "drive-row-btn drive-row-primary";
          useImgBtn.disabled = isBusyAction;
          useImgBtn.textContent = "Use Photo";
          useImgBtn.addEventListener("click", () => handleUseImage(file));
          actions.appendChild(useImgBtn);
        } else if (isReadablePromptMime(file.mimeType, file.name)) {
          const useTextBtn = document.createElement("button");
          useTextBtn.type = "button";
          useTextBtn.className = "drive-row-btn drive-row-primary";
          useTextBtn.disabled = isBusyAction;
          useTextBtn.textContent = "Use Prompt";
          useTextBtn.addEventListener("click", () => handleUsePrompt(file));
          actions.appendChild(useTextBtn);
        }

        if (isWritableOverwritableMime(file.mimeType, file.name)) {
          const overwriteBtn = document.createElement("button");
          overwriteBtn.type = "button";
          overwriteBtn.className = "drive-row-btn";
          overwriteBtn.disabled = isBusyAction;
          overwriteBtn.textContent = "Update";
          overwriteBtn.addEventListener("click", () => requestOverwriteWithSnapshot(file));
          actions.appendChild(overwriteBtn);
        }

        const renameBtn = document.createElement("button");
        renameBtn.type = "button";
        renameBtn.className = "drive-row-btn";
        renameBtn.disabled = isBusyAction;
        renameBtn.textContent = "Rename";
        renameBtn.addEventListener("click", () => requestRenameFile(file));
        actions.appendChild(renameBtn);

        const trashBtn = document.createElement("button");
        trashBtn.type = "button";
        trashBtn.className = "drive-row-btn drive-row-danger";
        trashBtn.disabled = isBusyAction;
        trashBtn.textContent = "Trash";
        trashBtn.addEventListener("click", () => requestTrashFile(file));
        actions.appendChild(trashBtn);

        if (file.webViewLink && /^https:\/\//i.test(file.webViewLink)) {
          const openLink = document.createElement("a");
          openLink.className = "drive-row-btn";
          openLink.href = file.webViewLink;
          openLink.target = "_blank";
          openLink.rel = "noopener noreferrer";
          openLink.textContent = "Open";
          actions.appendChild(openLink);
        }

        row.appendChild(actions);
        listWrap.appendChild(row);
      }
    }

    body.appendChild(listWrap);
    return body;
  }

  function renderOverlays() {
    if (pendingConfirm) {
      const backdrop = document.createElement("div");
      backdrop.className = "drive-confirm-overlay";

      const box = document.createElement("div");
      box.className = "drive-confirm-box";
      box.setAttribute("role", "alertdialog");
      box.setAttribute("aria-modal", "true");

      const h = document.createElement("h3");
      h.className = "drive-confirm-title";
      h.textContent = pendingConfirm.title;

      const p = document.createElement("p");
      p.className = "drive-confirm-msg";
      p.textContent = pendingConfirm.message;

      const btns = document.createElement("div");
      btns.className = "drive-confirm-btns";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "drive-action-pill";
      cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", () => {
        pendingConfirm = null;
        render();
      });

      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = pendingConfirm.danger
        ? "drive-action-pill drive-action-danger"
        : "drive-action-pill drive-action-primary";
      okBtn.textContent = pendingConfirm.confirmLabel || "Confirm";
      okBtn.addEventListener("click", () => pendingConfirm.onConfirm?.());

      btns.appendChild(cancelBtn);
      btns.appendChild(okBtn);

      box.appendChild(h);
      box.appendChild(p);
      box.appendChild(btns);
      backdrop.appendChild(box);
      return backdrop;
    }

    if (pendingInputModal) {
      const backdrop = document.createElement("div");
      backdrop.className = "drive-confirm-overlay";

      const form = document.createElement("form");
      form.className = "drive-confirm-box";

      const h = document.createElement("h3");
      h.className = "drive-confirm-title";
      h.textContent = pendingInputModal.title;

      const lbl = document.createElement("label");
      lbl.className = "drive-confirm-msg";
      lbl.textContent = pendingInputModal.label;

      const input = document.createElement("input");
      input.type = "text";
      input.className = "drive-modal-input";
      input.value = pendingInputModal.initialValue || "";
      input.maxLength = 120;
      input.required = true;

      const btns = document.createElement("div");
      btns.className = "drive-confirm-btns";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "drive-action-pill";
      cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", () => {
        pendingInputModal = null;
        render();
      });

      const okBtn = document.createElement("button");
      okBtn.type = "submit";
      okBtn.className = "drive-action-pill drive-action-primary";
      okBtn.textContent = pendingInputModal.confirmLabel || "Save";

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        pendingInputModal.onSubmit?.(input.value);
      });

      btns.appendChild(cancelBtn);
      btns.appendChild(okBtn);

      form.appendChild(h);
      form.appendChild(lbl);
      form.appendChild(input);
      form.appendChild(btns);
      backdrop.appendChild(form);
      queueMicrotask(() => {
        input.focus();
        input.select();
      });
      return backdrop;
    }

    return null;
  }

  function render() {
    shell.innerHTML = "";
    shell.appendChild(uploadInput);
    shell.appendChild(renderHeader());
    if (needsAuth) {
      shell.appendChild(renderAuthView());
    } else {
      shell.appendChild(renderMainView());
    }
    const overlay = renderOverlays();
    if (overlay) {
      shell.appendChild(overlay);
    }
  }

  initDriveAuth(
    () => {
      needsAuth = false;
      onAuthStatusChange?.(true);
      if (dialog.open) {
        loadAccountAndFiles();
      } else {
        render();
      }
    },
    () => {
      needsAuth = true;
      onAuthStatusChange?.(false);
      render();
    },
  );

  render();

  return {
    open(initialFilter = "all") {
      if (initialFilter && initialFilter !== activeFilter) {
        activeFilter = initialFilter;
      }
      pendingConfirm = null;
      pendingInputModal = null;
      errorMsg = "";
      if (!dialog.open) {
        dialog.showModal();
      }
      if (getDriveAccessToken()) {
        needsAuth = false;
        loadAccountAndFiles();
      } else {
        needsAuth = true;
        render();
      }
    },
    close() {
      if (dialog.open) {
        dialog.close();
      }
    },
    isOpen: () => dialog.open,
    isSignedIn: () => Boolean(getDriveAccessToken()),
  };
}
