import fs from "node:fs";
import { cmsConfig } from "./collections.js";

const config = JSON.parse(fs.readFileSync("sites.config.json", "utf8"));
const preview = process.env.LUCID_PREVIEW === "1";

export default {
  site: "hq",
  preview,
  cms: cmsConfig(config, preview),
};
