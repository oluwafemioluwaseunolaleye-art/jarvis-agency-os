import type { JarvisSystem } from "../../src/bootstrap.js";
import { createApp } from "../../src/api/app.js";

export function startTestServer(system: JarvisSystem): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const app = createApp(system);
    const server = app.listen(0, () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}
