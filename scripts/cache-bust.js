// Wersjonowanie plików CSS i JS w gotowej stronie (folder public/).
//
// Do adresów dist/output.css, dist/main.css, js/main.js i img/icons.svg w plikach HTML dopisuje
// ?v=<skrót treści pliku>, np. js/main.js?v=3f9a1c2b. Gdy plik się zmieni, zmienia się
// też jego adres – przeglądarka od razu pobiera nową wersję zamiast tej z pamięci podręcznej.
// Niezmienione pliki zachowują ten sam adres, więc mogą być trzymane w cache długo.
//
// Uruchamiane automatycznie w `npm run deploy` (po skopiowaniu plików do public/).

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PUBLIC_DIR = path.join(__dirname, "..", "public");
// icons.svg to plik z ikonami (<use href="img/icons.svg#nazwa">) – po dodaniu nowej ikony
// też musi dostać nowy adres, inaczej przeglądarka pokaże starą wersję bez tej ikony.
const ASSETS = ["dist/output.css", "dist/main.css", "js/main.js", "img/icons.svg"];

const versions = Object.fromEntries(
  ASSETS.map((asset) => {
    const content = fs.readFileSync(path.join(PUBLIC_DIR, asset));
    return [asset, crypto.createHash("sha256").update(content).digest("hex").slice(0, 8)];
  })
);

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const htmlFiles = fs.readdirSync(PUBLIC_DIR).filter((file) => file.endsWith(".html"));

for (const file of htmlFiles) {
  const fullPath = path.join(PUBLIC_DIR, file);
  let html = fs.readFileSync(fullPath, "utf8");

  for (const [asset, version] of Object.entries(versions)) {
    // Ścieżka względna ("dist/main.css") i bezwzględna ("/dist/main.css", strona 404)
    const pattern = new RegExp(`((?:href|src)="/?${escapeRegExp(asset)})(?:\\?v=[^"#]*)?("|#)`, "g");
    html = html.replace(pattern, `$1?v=${version}$2`);
  }

  fs.writeFileSync(fullPath, html);
}

console.log(`Wersje plików (${htmlFiles.length} stron):`, versions);
