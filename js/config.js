/**
 * Central configuration for Fake1Doge's Orbital Drift portfolio.
 * Edit this file to update identity copy, focus bullets, repository rules,
 * comms channels, and orbital timeline waypoints.
 */
export const SITE_CONFIG = {
  githubUsername: "Fake1Doge",
  displayName: "Fake1Doge",
  role: "Developer & Builder",
  timezone: "Asia/Singapore",
  timezoneLabel: "UTC+8",
  statusText: "IN ORBIT · BUILDING",
  tagline: "Small, sharp software for desktop, systems, and the web.",

  aboutParagraphs: [
    "Independent developer building lightweight utilities, concurrency experiments, and dependable tooling designed to stay fast and out of the way.",
    "Drawn to systems programming in Rust and Python alongside clean web interfaces—shipping focused projects from early sketch to daily driver.",
  ],

  focusItems: [
    "Rust desktop & CLI utilities engineered for low overhead",
    "Python & Rust concurrency and systems projects",
    "Interactive web visuals & personal tooling",
  ],

  repos: {
    excludeForks: true,
    excludeArchived: true,
    featuredNames: ["agy-quota-tray"],
    hiddenNames: [],
    cacheMinutes: 10,
    fallbackJsonPath: "./data/repos.json",
  },

  commsLead:
    "Open to thoughtful collaborations, systems talk, and sharp ideas. Follow active builds or connect directly through GitHub.",

  comms: [
    {
      label: "GITHUB",
      value: "github.com/Fake1Doge",
      href: "https://github.com/Fake1Doge",
      external: true,
    },
    // {
    //   label: "EMAIL",
    //   value: "you@example.com",
    //   href: "mailto:you@example.com",
    //   copyValue: "you@example.com",
    // },
  ],

  footerText: "ORBITAL DRIFT · FAKE1DOGE",

  timeline: {
    pureViewEnd: 0.08,
    flightStart: 0.06,
    flightEnd: 0.96,
    sunriseStart: 0.66,
    sunriseEnd: 1.0,
  },

  waypoints: [
    {
      id: "orbit",
      code: "00",
      label: "Orbit",
      target: 0.0,
      captureRadius: 0.08,
      altKm: 408.2,
      velKms: 7.66,
      sectionId: null,
    },
    {
      id: "identity",
      code: "01",
      label: "Identity",
      target: 0.31,
      captureRadius: 0.10,
      altKm: 424.8,
      velKms: 7.65,
      sectionId: "section-identity",
      fadeInStart: 0.16,
      holdStart: 0.24,
      holdEnd: 0.37,
      fadeOutEnd: 0.45,
    },
    {
      id: "repos",
      code: "02",
      label: "Repos",
      target: 0.64,
      captureRadius: 0.10,
      altKm: 448.6,
      velKms: 7.63,
      sectionId: "section-repos",
      fadeInStart: 0.49,
      holdStart: 0.57,
      holdEnd: 0.70,
      fadeOutEnd: 0.78,
    },
    {
      id: "comms",
      code: "03",
      label: "Comms",
      target: 0.97,
      captureRadius: 0.11,
      altKm: 472.0,
      velKms: 7.61,
      sectionId: "section-comms",
      fadeInStart: 0.82,
      holdStart: 0.90,
      holdEnd: 1.0,
      fadeOutEnd: 1.05,
    },
  ],
};
