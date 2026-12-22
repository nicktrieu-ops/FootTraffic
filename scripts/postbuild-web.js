// Post-build step for Expo web & Capacitor shell:
// 1. Locks viewport (prevents accidental pinch-zoom over the map UI).
// 2. Updates HTML head, SEO, Open Graph, Twitter Card, and Apple PWA meta tags for Stillspot.
// 3. Ensures manifest.json and icon.png are present in dist/.
const fs = require("fs");
const path = require("path");

const distDir = "dist";
const f = path.join(distDir, "index.html");
let html = fs.readFileSync(f, "utf8");

html = html.replace(
  /<meta name="viewport"[^>]*>/,
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover" />'
);

html = html.replace(
  /<title>[^<]*<\/title>/,
  "<title>Stillspot — Quiet Places Map</title>"
);

const seoTags = `
    <meta name="description" content="Stillspot uses live foot traffic data to help you avoid crowds and find quiet cafés, parks, and study spots near you." />
    <meta name="apple-mobile-web-app-title" content="Stillspot" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="theme-color" content="#ffffff" />
    <meta property="og:title" content="Stillspot — Quiet Places Map" />
    <meta property="og:description" content="Stillspot uses live foot traffic data to help you avoid crowds and find quiet cafés, parks, and study spots near you." />
    <meta property="og:site_name" content="Stillspot" />
    <meta property="og:url" content="https://stillspot.vercel.app" />
    <meta property="og:type" content="website" />
    <link rel="canonical" href="https://stillspot.vercel.app" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Stillspot — Quiet Places Map" />
    <meta name="twitter:description" content="Stillspot uses live foot traffic data to help you avoid crowds and find quiet cafés, parks, and study spots near you." />
    <link rel="manifest" href="/manifest.json" />
    <link rel="apple-touch-icon" href="/icon.png" />`;

if (!html.includes('property="og:site_name"')) {
  html = html.replace("</head>", `${seoTags}\n  </head>`);
}

fs.writeFileSync(f, html);

// Copy manifest and icon into dist/
if (fs.existsSync("public/manifest.json")) {
  fs.copyFileSync("public/manifest.json", path.join(distDir, "manifest.json"));
}
if (fs.existsSync("assets/icon.png")) {
  fs.copyFileSync("assets/icon.png", path.join(distDir, "icon.png"));
}

console.log("Updated Stillspot metadata, manifest, and viewport in", f);
