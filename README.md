# Slipbox gateway

Slipbox serves bill pages and verifies uploaded payment slips. It runs on Bun and can be mounted in an Elysia API or run as a standalone service.

## Mount in an Elysia API

Install `@rayriffy/slipbox-gateway` alongside Elysia 1.4.32 or a compatible 1.x release. For local integration before publishing, install the `.tgz` produced by `bun pm pack` in place of the registry package.

```sh
bun add @rayriffy/slipbox-gateway
```

```ts
import { gateway } from "@rayriffy/slipbox-gateway";
import { Elysia } from "elysia";

const slipboxRouter = new Elysia({ prefix: "/slipbox-gateway" }).use(gateway);

new Elysia().use(slipboxRouter).listen(3000);
```

With this prefix, the bill URL is `/slipbox-gateway/bills/:billId`. Set the variables from [`.env.example`](.env.example) in the host environment before starting the API.

## Standalone and Docker

```sh
bun install --frozen-lockfile
bun run dev
```

`bun run dev`, `bun start`, and the [Dockerfile](Dockerfile) run [`src/serve.ts`](src/serve.ts). It serves the routes from [`src/index.ts`](src/index.ts) at `/bills/:billId` on port 3000 by default. Use `.env` locally or inject the same variables into the container environment.

## Verify and pack

```sh
bun run typecheck
bun test
bun pm pack
```

Packing runs tsdown to build the ESM entry point and TypeScript declarations. The tarball bundles the HTML renderer from JSR so consumers can install it using the standard npm registry. Elysia is a peer dependency supplied by the host.
