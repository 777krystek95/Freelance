// Polska typografia w gotowej stronie (folder public/, łącznie z makietami w portfolio/).
//
// Wstawia twarde spacje (U+00A0), żeby przeglądarka nie łamała wiersza w złym miejscu:
//   - po jednoliterowych spójnikach i przyimkach (a, i, o, u, w, z) – nie zostają na końcu wiersza,
//   - między liczbą a jednostką (4 lata, 12 h, 1 200 zł) i w grupach cyfr (1 200, 000 000 000),
//   - po skrótach (np., ul., tel., ok., §),
//   - przed półpauzą/pauzą (– i —), żeby nie zaczynała nowego wiersza.
//
// Zmienia tylko tekst widoczny na stronie – nie dotyka znaczników, atrybutów, <script>, <style> itp.
// Uruchamiane automatycznie w `npm run deploy`. Źródłowe pliki HTML zostają czytelne.

const fs = require("fs");
const path = require("path");

const PUBLIC_DIR = path.join(__dirname, "..", "public");
const NBSP = " ";
const SKIP_TAGS = new Set(["script", "style", "textarea", "pre", "code", "svg"]);
// Znaczniki w środku zdania – przed nimi też nie zostawiamy samotnej litery
const INLINE_TAG = /^<(a|strong|b|em|span|small|abbr|mark|time)[\s>]/i;

const UNITS = "zł|h|min|dni|dzień|lat|lata|latach|tyg\\.?|tygodni|godzin|godz\\.|mies\\.|miesięcy|km|kB|KB|MB|GB|px|proc\\.|%";

const fixText = (text) => {
  let out = text;
  // Jednoliterowe słowa – dwa przejścia, żeby objąć sekwencje typu "i w domu"
  for (let i = 0; i < 2; i++) {
    out = out.replace(/(^|[\s(„"« ])([aiouwzAIOUWZ])[ \t\r\n]+(?=\S)/g, `$1$2${NBSP}`);
  }
  // Grupy cyfr: 1 200, 000 000 000
  out = out.replace(/(\d)[ ](?=\d{3}\b)/g, `$1${NBSP}`);
  // Liczba + jednostka
  out = out.replace(new RegExp(`(\\d)[ \\t]+(?=(?:${UNITS})(?![\\p{L}]))`, "gu"), `$1${NBSP}`);
  // Skróty
  out = out.replace(/(^|[\s(])(np\.|ul\.|tel\.|ok\.|nr|§)[ \t]+(?=\S)/g, `$1$2${NBSP}`);
  // Półpauza / pauza nie zaczyna wiersza
  out = out.replace(/[ \t]+([–—])(?=[ \t\r\n])/g, `${NBSP}$1`);
  return out;
};

const processHtml = (html) => {
  // Dzielimy na znaczniki i tekst między nimi
  const parts = html.split(/(<!--[\s\S]*?-->|<[^>]+>)/);
  const stack = [];
  let changed = 0;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;

    if (part.startsWith("<")) {
      const match = part.match(/^<\s*(\/)?\s*([a-zA-Z0-9-]+)/);
      if (!match) continue; // komentarz, doctype
      const [, closing, rawName] = match;
      const name = rawName.toLowerCase();
      if (!SKIP_TAGS.has(name)) continue;
      if (closing) {
        const idx = stack.lastIndexOf(name);
        if (idx !== -1) stack.splice(idx, 1);
      } else if (!part.endsWith("/>")) {
        stack.push(name);
      }
      continue;
    }

    if (stack.length) continue; // tekst wewnątrz <script>, <style> itp.
    let fixed = fixText(part);
    // Jednoliterowe słowo tuż przed znacznikiem w tekście (np. "i <strong>…", "w <a …>")
    if (INLINE_TAG.test(parts[i + 1] || "")) {
      fixed = fixed.replace(/(^|[\s(„"« ])([aiouwzAIOUWZ])[ \t\r\n]+$/, `$1$2${NBSP}`);
    }
    if (fixed !== part) {
      parts[i] = fixed;
      changed++;
    }
  }
  return { html: parts.join(""), changed };
};

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.endsWith(".html") ? [full] : [];
  });

let total = 0;
for (const file of walk(PUBLIC_DIR)) {
  const { html, changed } = processHtml(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, html);
  total += changed;
}
console.log(`Typografia: poprawiono ${total} fragmentów tekstu.`);

module.exports = { fixText, processHtml };
