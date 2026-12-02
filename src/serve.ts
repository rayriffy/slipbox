import gateway from "./index";

Bun.serve({
  hostname: "0.0.0.0",
  fetch: gateway.fetch,
});
