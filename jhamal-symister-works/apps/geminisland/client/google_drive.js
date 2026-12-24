/**
 * Copyright (C) 2026 Jhamal Symister
 * Licensed under the GNU General Public License v2.0.
 */
// Google Drive OAuth + REST v3 Client (Firebase Auth + In-Memory Token Cache)
import { getApp, getApps, initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import trackedFirebaseConfig from "../firebase-applet-config.json";

const localFirebaseModules = import.meta.glob("../firebase-applet-config.local.json", {
  eager: true,
});
const localFirebaseConfig = localFirebaseModules["../firebase-applet-config.local.json"]?.default;
const firebaseConfig =
  localFirebaseConfig && localFirebaseConfig.apiKey ? localFirebaseConfig : trackedFirebaseConfig;

export const SCOPES = [
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/drive.activity",
  "https://www.googleapis.com/auth/drive.activity.readonly",
  "https://www.googleapis.com/auth/drive.appdata",
  "https://www.googleapis.com/auth/drive.apps.readonly",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.install",
  "https://www.googleapis.com/auth/drive.meet.readonly",
  "https://www.googleapis.com/auth/drive.metadata",
  "https://www.googleapis.com/auth/drive.metadata.readonly",
  "https://www.googleapis.com/auth/drive.photos.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/drive.scripts",
];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  include_granted_scopes: "true",
});

// Strict in-memory token cache (never stored in localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken = null;
let currentUser = null;

export class DriveAuthError extends Error {
  constructor(message = "Google Drive sign-in is required.") {
    super(message);
    this.name = "DriveAuthError";
  }
}

export function initDriveAuth(onAuthSuccess, onAuthFailure) {
  return onAuthStateChanged(auth, (user) => {
    currentUser = user;
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleDriveSignIn() {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Could not obtain Google Drive access token.");
    }
    cachedAccessToken = credential.accessToken;
    currentUser = result.user;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getDriveAccessToken() {
  return cachedAccessToken;
}

export function getDriveCurrentUser() {
  return currentUser;
}

export async function googleDriveSignOut() {
  cachedAccessToken = null;
  currentUser = null;
  await signOut(auth);
}

async function requireToken() {
  if (!cachedAccessToken) {
    throw new DriveAuthError("Please sign in with Google to access Google Drive.");
  }
  return cachedAccessToken;
}

async function driveFetch(url, options = {}) {
  const token = await requireToken();
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthError("Your Google Drive session expired. Please sign in again.");
  }
  return res;
}

async function parseDriveError(res) {
  try {
    const data = await res.json();
    return data?.error?.message || `Google Drive request failed (${res.status}).`;
  } catch {
    return `Google Drive request failed (${res.status}).`;
  }
}

export async function getDriveAccountInfo() {
  const res = await driveFetch(
    "https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink),storageQuota(limit,usage)",
  );
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}

export async function listDriveFiles({ query = "", filter = "all", folderId = "", pageSize = 40 } = {}) {
  const clauses = ["trashed = false"];

  if (folderId) {
    const safeFolder = String(folderId).replace(/['\\]/g, "");
    clauses.push(`'${safeFolder}' in parents`);
  }

  const trimmed = String(query || "").trim();
  if (trimmed) {
    const escaped = trimmed.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    clauses.push(`name contains '${escaped}'`);
  }

  if (filter === "images") {
    clauses.push("mimeType contains 'image/'");
  } else if (filter === "docs") {
    clauses.push(
      "(mimeType = 'application/json' or mimeType = 'text/plain' or mimeType = 'text/markdown' or mimeType = 'application/vnd.google-apps.document')",
    );
  } else if (filter === "folders") {
    clauses.push("mimeType = 'application/vnd.google-apps.folder'");
  }

  const params = new URLSearchParams({
    q: clauses.join(" and "),
    pageSize: String(Math.min(100, Math.max(5, pageSize))),
    orderBy: "folder,modifiedTime desc",
    fields: "files(id,name,mimeType,size,modifiedTime,thumbnailLink,iconLink,webViewLink,parents)",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });

  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  const data = await res.json();
  return Array.isArray(data.files) ? data.files : [];
}

function resizeBlobToJpegDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unsupported or unreadable image format from Google Drive."));
    };
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxSide = 960;
      let { width, height } = img;
      if (width > maxSide || height > maxSide) {
        if (width >= height) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
      }
      const c = document.createElement("canvas");
      c.width = Math.max(1, width);
      c.height = Math.max(1, height);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.86));
    };
    img.src = objectUrl;
  });
}

export async function downloadDriveImageAsDataUrl(fileId) {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
  );
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  const blob = await res.blob();
  return resizeBlobToJpegDataUrl(blob);
}

export async function readDriveFileText(file) {
  const id = encodeURIComponent(file.id);
  const isGoogleDoc = file.mimeType === "application/vnd.google-apps.document";
  const url = isGoogleDoc
    ? `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=text/plain`
    : `https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`;
  const res = await driveFetch(url);
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.text();
}

export async function createDriveFile({
  name,
  mimeType = "application/json",
  content,
  description = "",
  parentId = "",
}) {
  const metadata = {
    name,
    mimeType,
    ...(description ? { description } : {}),
    ...(parentId ? { parents: [parentId] } : {}),
  };

  const form = new FormData();
  form.append(
    "metadata",
    new Blob([JSON.stringify(metadata)], { type: "application/json; charset=utf-8" }),
  );
  const bodyBlob =
    content instanceof Blob ? content : new Blob([String(content)], { type: mimeType });
  form.append("file", bodyBlob);

  const res = await driveFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink",
    {
      method: "POST",
      body: form,
    },
  );
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}

export async function updateDriveFileContent({ fileId, mimeType = "application/json", content }) {
  const bodyBlob =
    content instanceof Blob ? content : new Blob([String(content)], { type: mimeType });
  const res = await driveFetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,mimeType,size,modifiedTime,webViewLink&supportsAllDrives=true`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": mimeType,
      },
      body: bodyBlob,
    },
  );
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}

export async function renameDriveFile(fileId, newName) {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime,webViewLink&supportsAllDrives=true`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({ name: newName }),
    },
  );
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}

export async function trashDriveFile(fileId) {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({ trashed: true }),
    },
  );
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}

export async function createDriveFolder(name, parentId = "") {
  const metadata = {
    name,
    mimeType: "application/vnd.google-apps.folder",
    ...(parentId ? { parents: [parentId] } : {}),
  };
  const res = await driveFetch(
    "https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,modifiedTime,webViewLink",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(metadata),
    },
  );
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}
