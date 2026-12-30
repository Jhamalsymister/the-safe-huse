// Copyright (C) 2026 Jhamal Symister
// Licensed under the GNU General Public License v2.0.

import "./globals.css";

export const metadata = {
  title: "Jhamal Symister — Next.js",
  description:
    "Works by Jhamal Symister, Ajax: GEO Satellite QKD Lab, Volcanic Ash Forecast, and Foundry by Jhamal Symister.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en-CA">
      <body>{children}</body>
    </html>
  );
}
