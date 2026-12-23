
const crypto = require("crypto");

function verifyWebhookSignature(rawBody, headers, signingSecret) {
  if (!signingSecret) {
    throw new Error("Webhook signing secret is not configured");
  }

  const timestamp = headers["x-webhook-timestamp"];
  const signatureHeader = headers["x-webhook-signature"];

  if (!timestamp || !signatureHeader) {
    return false;
  }

  // Extract timestamp and v1 signature
  const parts = {};

  signatureHeader.split(",").forEach(part => {
    const [key, value] = part.trim().split("=");
    if (key && value) {
      parts[key] = value;
    }
  });

  // Both timestamps must match
  if (parts.t !== timestamp) {
    return false;
  }

  // Validate timestamp format
  if (!/^\d+$/.test(timestamp)) {
    return false;
  }

  // HMAC-SHA256 produces a 64-character hexadecimal signature
  if (!parts.v1 || !/^[a-fA-F0-9]{64}$/.test(parts.v1)) {
    return false;
  }

  // Calculate expected signature using the unchanged request body
  const signedPayload = `${timestamp}.${rawBody.toString("utf8")}`;

  const expectedSignature = crypto
    .createHmac("sha256", signingSecret)
    .update(signedPayload, "utf8")
    .digest();

  const receivedSignature = Buffer.from(parts.v1, "hex");

  // Timing-safe comparison prevents timing attacks
  return crypto.timingSafeEqual(
    expectedSignature,
    receivedSignature
  );
}

module.exports = verifyWebhookSignature;
