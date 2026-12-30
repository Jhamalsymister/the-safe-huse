// Copyright (C) 2026 Jhamal Symister
// Licensed under the GNU General Public License v2.0.

import SplitText from "../components/SplitText";
const FOUNDRY_HUB =
  "https://muse.ai/s/install-jhamal-s-apps-xpxa6xexrpxhncxrxd/HGoxIQhqBnZhCbaF-fMyFCCz282nJ9QZUG5DuHXFpE8";
const GITHUB_WORKS =
  "https://github.com/Jhamalsymister/the-safe-huse/tree/master/jhamal-symister-works";
const GUMROAD = "https://jhamalsymister.gumroad.com";

const works = [
  {
    tag: "Satellite · QKD",
    title: "GEO Satellite QKD Lab",
    body: "Live ISS pass and GOES-19 link model with real local key generation, photon-energy X-ray view, and weather scan. Receive/model only — no uplink.",
    href: FOUNDRY_HUB,
  },
  {
    tag: "Satellite · Live monitor",
    title: "Volcanic Ash Forecast",
    body: "Live operational-style monitor: USGS alert levels, NOAA ash SIGMETs, GOES-19 infrared bands, and a frequency-sensor alert engine.",
    href: FOUNDRY_HUB,
  },
  {
    tag: "26 published apps",
    title: "Foundry by Jhamal Symister",
    body: "Free webapps with home-screen installs — Flashwise, TruckSpot TO, Robot Factory, God Creation World, and more.",
    href: FOUNDRY_HUB,
  },
  {
    tag: "Open source · GPL",
    title: "Jhamal Symister Works on GitHub",
    body: "The works collection, free under the GNU GPL, with paid packs and commercial licences beside it.",
    href: GITHUB_WORKS,
  },
];

export default function Home() {
  return (
    <main>
      <p className="kicker">Ajax · Ontario · Canada</p>
      <h1><SplitText text="Jhamal Symister" delay={60} duration={0.8} /></h1>
      <p className="lede">
        Journalist and app builder shipping real, legal, honestly labelled
        tools — satellite link models, live monitors, and free webapps.
      </p>

      <section className="grid" aria-label="Works">
        {works.map((work) => (
          <a key={work.title} className="card" href={work.href}>
            <p className="tag">{work.tag}</p>
            <h2>{work.title}</h2>
            <p>{work.body}</p>
          </a>
        ))}
      </section>

      <footer>
        <p>
          Drawn by Jhamal Symister, Ajax ·{" "}
          <a href="mailto:jhamalsymister@gmail.com">jhamalsymister@gmail.com</a>{" "}
          · <a href={GUMROAD}>Gumroad</a> · <a href={GITHUB_WORKS}>GitHub</a>
        </p>
        <p>Free under the GNU GPL; paid packs and commercial licences available.</p>
      </footer>
    </main>
  );
}
