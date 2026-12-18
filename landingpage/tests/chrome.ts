import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

export function launch() {
  const local = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  return chromium.launch({
    executablePath: process.env.CHROME_BIN || (existsSync(local) ? local : undefined),
  });
}
