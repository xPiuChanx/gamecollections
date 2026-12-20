import { cp, copyFile, mkdir, rm } from "node:fs/promises";

await mkdir("_site", { recursive: true });
await cp(".output/public", "_site", { recursive: true });
await copyFile("_site/_shell.html", "_site/index.html");
await copyFile("_site/_shell.html", "_site/404.html");
await rm("_site/_shell.html");
await rm("_site/_headers", { force: true });
