// Locks the viewport (no accidental pinch-zoom over the map UI) in the exported web/Capacitor shell.
const fs = require("fs");
const f = "dist/index.html";
let html = fs.readFileSync(f, "utf8");
html = html.replace(
  /<meta name="viewport"[^>]*>/,
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover" />'
);
fs.writeFileSync(f, html);
console.log("viewport locked in", f);
