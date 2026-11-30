import { createApp } from "./app.js";
import { readEnv } from "./config/env.js";
const env = readEnv();
const server = createApp(env).listen(env.PORT, () => console.info("CollabAI API listening on port",env.PORT));
server.requestTimeout = 65_000;
server.headersTimeout = 15_000;
for (const signal of ["SIGINT","SIGTERM"]) process.once(signal, () => server.close());
