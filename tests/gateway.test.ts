import { expect, test } from "bun:test";
import { Elysia } from "elysia";
import { slipVerify } from "promptparse/generate";

test("mounted Slipbox serves bills and keeps the mount prefix after verification", async () => {
  const transRef = "fixture-slip";
  const verificationPayload = slipVerify({ sendingBank: "004", transRef });
  const account = "0812345678";
  const bill = {
    id: [1],
    payer: ["Test payer"],
    description: ["Test invoice"],
    details: ["Test details"],
    amount: [100.25],
    status: ["unpaid"],
  };
  const statuses: string[] = [];
  const upstream = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      if (request.method === "POST" && url.pathname === "/verify") {
        expect(await request.json()).toEqual({ data: verificationPayload });
        return Response.json({
          data: {
            success: true,
            transRef,
            amount: bill.amount[0],
            receiver: { name: "Test owner", proxy: { value: account } },
          },
        });
      }
      if (url.pathname !== "/api/docs/test-doc/tables/Bills/data") {
        return new Response(null, { status: 404 });
      }
      if (request.method === "PATCH") {
        const updates = (await request.json()) as { status?: string[] };
        if (updates.status) {
          bill.status = updates.status;
          statuses.push(...updates.status);
        }
        return Response.json(null);
      }
      const filter = JSON.parse(url.searchParams.get("filter") ?? "{}");
      return Response.json(filter.billId?.[0] === "invoice" ? bill : { id: [] });
    },
  });
  const settings = {
    GRIST_DOC_URL: new URL("/doc/test-doc", upstream.url).href,
    GRIST_API_KEY: "test-key",
    GRIST_CF_ID: "test-id",
    GRIST_CF_SECRET: "test-secret",
    PROMPTPAY_ID: account,
    OWNER_ACCOUNT_NAME: "Test owner",
    OWNER_ACCOUNT_NO: account,
    SLIP_VERIFY_API_URL: new URL("/verify", upstream.url).href,
    SLIP_VERIFY_AUTHORIZATION: "test-token",
  };
  const previousEnv = Object.keys(settings).map((key) => [key, Bun.env[key]] as const);
  Object.assign(Bun.env, settings);

  try {
    const { gateway } = await import("../src/gateway");
    const router = new Elysia({ prefix: "/slipbox-gateway" }).use(gateway);
    const app = new Elysia().get("/ping", "pong").use(router);
    const invoiceUrl = "http://localhost/slipbox-gateway/bills/invoice";

    const invoice = await app.fetch(new Request(invoiceUrl));
    expect(invoice.status).toBe(200);
    expect(await invoice.text()).toContain("Upload Slip Image");
    expect((await app.fetch(new Request("http://localhost/bills/invoice"))).status).toBe(404);
    expect(await (await app.fetch(new Request("http://localhost/ping"))).text()).toBe("pong");

    const missing = await app.fetch(new Request(invoiceUrl.replace("/invoice", "/missing")));
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe("Bill not found");

    const submitSlip = (payload: string) => app.fetch(new Request(invoiceUrl, {
      method: "POST",
      body: new URLSearchParams({ verificationPayload: payload }),
    }));
    const invalid = await submitSlip("invalid payload");
    expect(invalid.status).toBe(400);
    expect(await invalid.text()).toBe("Invalid slip data received");

    const verification = await submitSlip(verificationPayload);
    expect(verification.status).toBe(200);
    expect(await verification.text()).toContain("window.location.replace(window.location.pathname)");
    expect(statuses).toEqual(["verificationPending", "paid"]);

    const paid = await app.fetch(new Request(invoiceUrl));
    expect(await paid.text()).toContain("Your payment has been verified");
    const duplicate = await submitSlip(verificationPayload);
    expect(duplicate.status).toBe(400);
    expect(await duplicate.text()).toBe("Bill is not unpaid");
  } finally {
    upstream.stop(true);
    for (const [key, value] of previousEnv) {
      if (value === undefined) delete Bun.env[key];
      else Bun.env[key] = value;
    }
  }
});
