
const BASE_URL = process.env.POINTZERO_BASE_URL;
const CLIENT_ID = process.env.POINTZERO_CLIENT_ID;
const CLIENT_SECRET = process.env.POINTZERO_CLIENT_SECRET;
const API_VERSION = process.env.POINTZERO_API_VERSION;

async function pointzeroRequest(endpoint, options = {}) {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new Error("PointZero credentials are not configured");
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      "X-Client-Id": CLIENT_ID,
      "X-Client-Secret": CLIENT_SECRET,
      "X-API-Version": API_VERSION,
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  const responseText = await response.text();

  let data;

  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error("PointZero returned an invalid JSON response");
  }

  if (!response.ok) {
    const error = new Error(
      `PointZero API error: HTTP ${response.status}`
    );

    error.status = response.status;
    error.details = data;

    throw error;
  }

  return data;
}

// Get available currencies
async function getCurrencies() {
  return pointzeroRequest("/api/v1/currencies");
}

// Create a payment
async function createPayment(paymentData, idempotencyKey) {
  return pointzeroRequest("/api/v1/payments", {
    method: "POST",
    headers: {
      "Idempotency-Key": idempotencyKey
    },
    body: JSON.stringify(paymentData)
  });
}

// Get payment status
async function getPayment(paymentId) {
  return pointzeroRequest(`/api/v1/payments/${paymentId}`);
}

// Submit additional payment data (for example, UPI UTR)
async function submitPaymentData(
  paymentId,
  actionId,
  actionData,
  idempotencyKey
) {
  return pointzeroRequest(
    `/api/v1/payments/${paymentId}/actions/${actionId}/submit`,
    {
      method: "POST",
      headers: {
        "Idempotency-Key": idempotencyKey
      },
      body: JSON.stringify(actionData)
    }
  );
}


async function createPaymentLink(linkData, idempotencyKey) {
  return pointzeroRequest("/api/v1/payment-links", {
    method: "POST",
    headers: {
      "Idempotency-Key": idempotencyKey
    },
    body: JSON.stringify(linkData)
  });
}

async function getPaymentLink(linkId) {
  return pointzeroRequest(`/api/v1/payment-links/${linkId}`);
}

async function cancelPaymentLink(linkId) {
  return pointzeroRequest(
    `/api/v1/payment-links/${linkId}/cancel`,
    {
      method: "POST"
    }
  );
}

module.exports = {
    pointzeroRequest,
    getCurrencies,
    createPayment,
    getPayment,
    submitPaymentData,
    createPaymentLink,
    getPaymentLink,
    cancelPaymentLink
};
