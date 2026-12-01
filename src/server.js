
import dns from "node:dns";
import http from "node:http";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { initializeSocket } from "./socket/socketServer.js";

async function start() {
  try {
    await connectDatabase();

    const httpServer = http.createServer(app);

    initializeSocket(httpServer);

    httpServer.listen(env.port, () => {
      console.log(
        `AMANAH ESTATES API listening on port ${env.port}`
      );
      console.log("AMANAH ESTATES Socket.IO server initialized.");
    });

    const shutdown = (signal) => {
      console.log(`${signal} received. Shutting down server...`);

      httpServer.close(() => {
        console.log("HTTP server closed.");
        process.exit(0);
      });

      setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

start();
