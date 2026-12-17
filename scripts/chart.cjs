const fs = require("fs");
const code = fs.readFileSync(
  "node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js",
  "utf8",
);
fs.writeFileSync("src/chartBundle.json", JSON.stringify({ code }));
