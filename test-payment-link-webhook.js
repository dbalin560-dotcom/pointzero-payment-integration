
const crypto = require("crypto");

const secret = process.env.POINTZERO_WEBHOOK_SECRET;

if (!secret) {
  console.error("POINTZERO_WEBHOOK_SECRET is not configured");
  process.exit(1);
}

const timestamp = Math.floor(Date.now() / 1000).toString();

const event = {
  api_version: "2026-09-02",
  id: crypto.randomUUID(),
  occurred_at: new Date().toISOString(),
  type: "payment_link.completed",
  data: {
    payment_link: {
      id: "51e6fc01-b2d7-4a1f-8a55-d63f7afafe67",
      status: "completed",
      reference: "p0test-link-001",
      amount: 1000,
      currency: "PLN",
      payer_country: "PL",
      customer_id: null,
      failed_attempts: 0,
      max_failed_attempts: 3,
      completed_payment_id: "30000000-0000-4000-8000-000000000002",
      expires_at: null,
      latest_attempt: {
        id: "20000000-0000-4000-8000-000000000002",
        sequence_number: 1,
        status: "succeeded",
        payment_id: "30000000-0000-4000-8000-000000000002",
        payment_method: "blik_pl",
        failure_code: null,
        failure_reason: null
      }
    }
  }
};

const rawBody = JSON.stringify(event);

const signature = crypto
  .createHmac("sha256", secret)
  .update(`${timestamp}.${rawBody}`, "utf8")
  .digest("hex");

async function sendWebhook() {
  const response = await fetch("http://localhost:3000/api/webhooks/pointzero", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Webhook-Event-ID": event.id,
      "X-Webhook-Delivery-ID": crypto.randomUUID(),
      "X-Webhook-Attempt": "1",
      "X-Webhook-Timestamp": timestamp,
      "X-Webhook-Signature": `t=${timestamp},v1=${signature}`
    },
    body: rawBody
  });

  console.log("HTTP status:", response.status);
  console.log("Response:", await response.json());
}

sendWebhook().catch(console.error);
