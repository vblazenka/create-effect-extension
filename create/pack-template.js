import { packTemplate, removePackedTemplate } from "./template.js";

if (process.argv.includes("--remove")) removePackedTemplate();
else packTemplate();
