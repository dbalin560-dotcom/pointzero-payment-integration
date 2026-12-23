
const express = require("express");
const path = require("path");
require("dotenv").config();

const app = express();

const db = require("./database/database");
const verifyWebhookSignature = require("./webhooks/verifySignature");

const WEBHOOK_SECRET = process.env.POINTZERO_WEBHOOK_SECRET;

const {
    getCurrencies,
    createPayment,
    getPayment,
    createPaymentLink,
    getPaymentLink,
    cancelPaymentLink,
    submitPaymentData
} = require("./services/pointzero");

const {
  savePayment,
  getLocalPayment,
  getAllLocalPayments
} = require("./database/payments");

const {
  processPendingWebhookEvents
} = require("./webhooks/processEvents");

const {
  savePaymentLink,
  getLocalPaymentLink,
  getAllLocalPaymentLinks
} = require("./database/paymentLinks");

const PORT = process.env.PORT || 3000;

// PointZero webhook endpoint
app.post(
  "/api/webhooks/pointzero",
  express.raw({ type: "application/json" }),
  (req, res) => {
    try {
      // 1. Check that the request body is available as raw bytes
      if (!Buffer.isBuffer(req.body)) {
        return res.status(400).json({
          error: "Expected raw JSON request body"
        });
      }

      // 2. Verify webhook signature before parsing JSON
      const isValid = verifyWebhookSignature(
        req.body,
        req.headers,
        WEBHOOK_SECRET
      );

      if (!isValid) {
        return res.status(401).json({
          error: "Invalid webhook signature"
        });
      }

      // 3. Parse JSON after successful verification
      let event;

      try {
        event = JSON.parse(req.body.toString("utf8"));
      } catch {
        return res.status(400).json({
          error: "Invalid JSON payload"
        });
      }

      // 4. Extract event identifiers
      const eventId = req.get("X-Webhook-Event-ID");
      const deliveryId = req.get("X-Webhook-Delivery-ID");

      if (!eventId || !event.type || !event.data) {
        return res.status(400).json({
          error: "Invalid webhook structure"
        });
      }

      // 5. Identify event type and associated entity
      let paymentId = null;
      let linkId = null;

      if (event.type.startsWith("payment.")) {
        paymentId = event.data.payment?.id;

        if (!paymentId) {
          return res.status(400).json({
            error: "Invalid payment webhook structure"
          });
        }
      } else if (event.type.startsWith("payment_link.")) {
        linkId = event.data.payment_link?.id;

        if (!linkId) {
          return res.status(400).json({
            error: "Invalid Payment Link webhook structure"
          });
        }
      } else {
        return res.status(400).json({
          error: "Unsupported webhook event type"
        });
      }

      // 6. Store event. Primary key prevents duplicate processing.
      const result = db.prepare(`
        INSERT OR IGNORE INTO webhook_events (
          event_id,
          delivery_id,
          event_type,
          payment_id,
          link_id,
          payload_json
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        eventId,
        deliveryId || null,
        event.type,
        paymentId,
        linkId,
        req.body.toString("utf8")
      );

      if (result.changes === 0) {
        console.log(`Duplicate webhook ignored: ${eventId}`);
      } else if (paymentId) {
        console.log(
          `Webhook received: ${event.type}, payment: ${paymentId}`
        );
      } else {
        console.log(
          `Webhook received: ${event.type}, Payment Link: ${linkId}`
        );
      }

      // 7. Acknowledge durable acceptance
      return res.status(200).json({
        received: true,
        duplicate: result.changes === 0
      });

    } catch (error) {
      console.error("Webhook processing error:", error.message);

      return res.status(500).json({
        error: "Webhook processing failed"
      });
    }
  }
);


// Parse incoming JSON requests
app.use(express.json());

// Serve frontend files
app.use(express.static(path.join(__dirname, "../public")));

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    application: "PointZero Integration"
  });
});

// Get currencies
app.get("/api/pointzero/currencies", async (req, res) => {
  try {
    const currencies = await getCurrencies();
    res.json(currencies);
  } catch (error) {
    console.error("PointZero currencies error:", error.message);

    res.status(error.status || 500).json({
      error: error.message,
      details: error.details || null
    });
  }
});

// Create payment
app.post("/api/payments", async (req, res) => {
  try {
    const idempotencyKey = req.get("Idempotency-Key");

    if (!idempotencyKey) {
      return res.status(400).json({
        error: "Idempotency-Key header is required"
      });
    }

    const {
      payment_method,
      amount,
      currency,
      payer_country,
      return_url,
      payment_method_data
    } = req.body;

    if (!payment_method || !currency || !amount) {
      return res.status(400).json({
        error: "payment_method, amount and currency are required"
      });
    }

    if (!Number.isInteger(amount) || amount <= 0) {
      return res.status(400).json({
        error: "amount must be a positive integer in minor units"
      });
    }

    if (
      !payment_method_data ||
      typeof payment_method_data !== "object" ||
      Array.isArray(payment_method_data)
    ) {
      return res.status(400).json({
        error: "payment_method_data must be an object"
      });
    }

    const paymentData = {
      payment_method,
      amount,
      currency,
      payer_country,
      payment_method_data
    };

    if (return_url) {
      paymentData.return_url = return_url;
    }

    const payment = await createPayment(
      paymentData,
      idempotencyKey
    );

    // Save the payment in our local database
    savePayment(payment);

    res.status(201).json(payment);
  } catch (error) {
    console.error("Create payment error:", error.message);
    res.status(error.status || 500).json({
      error: error.message,
      details: error.details || null
    });
  }
});


app.post("/api/payment-links", async (req, res) => {
  try {
    const idempotencyKey = req.get("Idempotency-Key");

    if (!idempotencyKey || idempotencyKey.length > 128) {
      return res.status(400).json({
        error: "A valid Idempotency-Key header is required"
      });
    }

    const {
      amount,
      currency,
      payer_country,
      reference,
      description,
      success_url,
      failure_url,
      metadata,
      payment_methods
    } = req.body;

    if (!Number.isInteger(amount) || amount <= 0) {
      return res.status(400).json({
        error: "Amount must be a positive integer in minor units"
      });
    }

    if (
      typeof currency !== "string" ||
      !/^[A-Z]{3}$/.test(currency)
    ) {
      return res.status(400).json({
        error: "A valid three-letter currency code is required"
      });
    }

    const linkData = {
      amount,
      currency,
      ...(payer_country && { payer_country }),
      ...(reference && { reference }),
      ...(description && { description }),
      ...(success_url && { success_url }),
      ...(failure_url && { failure_url }),
      ...(metadata && { metadata }),
      ...(payment_methods && { payment_methods })
    };

    const link = await createPaymentLink(
      linkData,
      idempotencyKey
    );

    savePaymentLink(link);

    // Do not log checkout_url: it contains a bearer token.
    console.log(
      `Payment Link created: ${link.id}, status: ${link.status}`
    );

    return res.status(201).json(link);

  } catch (error) {
    console.error(
      "Create Payment Link error:",
      error.status || "",
      error.message
    );

    return res.status(error.status || 500).json({
      error: "Failed to create Payment Link",
      details: error.details || undefined
    });
  }
});


app.get("/api/payment-links/:linkId", async (req, res) => {
  try {
    const link = await getPaymentLink(req.params.linkId);

    // Preserve the checkout URL stored during creation.
    const localLink = getLocalPaymentLink(req.params.linkId);

    savePaymentLink({
      ...link,
      checkout_url: localLink?.checkout_url || null,
      qr_code: localLink?.qr_code || null
    });

    return res.json({
      ...link,
      checkout_url: undefined,
      qr_code: undefined
    });

  } catch (error) {
    console.error(
      "Get Payment Link error:",
      error.status || "",
      error.message
    );

    return res.status(error.status || 500).json({
      error: "Failed to retrieve Payment Link",
      details: error.details || undefined
    });
  }
});

app.post("/api/payment-links/:linkId/cancel", async (req, res) => {
  try {
    const link = await cancelPaymentLink(req.params.linkId);

    const localLink = getLocalPaymentLink(req.params.linkId);

    savePaymentLink({
      ...link,
      checkout_url: localLink?.checkout_url || null,
      qr_code: localLink?.qr_code || null
    });

    return res.json({
      ...link,
      checkout_url: undefined,
      qr_code: undefined
    });

  } catch (error) {
    console.error(
      "Cancel Payment Link error:",
      error.status || "",
      error.message
    );

    return res.status(error.status || 500).json({
      error: "Failed to cancel Payment Link",
      details: error.details || undefined
    });
  }
});


 // Get all locally stored Payment Links
app.get("/api/payment-links", (req, res) => {
  try {
    const links = getAllLocalPaymentLinks();

    // Never expose checkout URLs in a general-purpose list.
    const safeLinks = links.map((link) => ({
  ...link,
  checkout_url: undefined,
  qr_code_content: undefined,
  qr_code: undefined
}));

    return res.json({
      payment_links: safeLinks,
      total: safeLinks.length
    });

  } catch (error) {
    console.error("Get local Payment Links error:", error.message);

    return res.status(500).json({
      error: "Failed to retrieve local Payment Links"
    });
  }
});

// Get all locally stored payments
app.get("/api/payments", (req, res) => {
  try {
    const payments = getAllLocalPayments();

    res.json({
      payments,
      total: payments.length
    });
  } catch (error) {
    console.error("Get local payments error:", error.message);

    res.status(500).json({
      error: "Failed to retrieve local payments"
    });
  }
});

// Get payment from local database without calling PointZero
app.get("/api/payments/:paymentId/local", (req, res) => {
  try {
    const payment = getLocalPayment(req.params.paymentId);

    if (!payment) {
      return res.status(404).json({
        error: "Payment not found"
      });
    }

    return res.json(payment);
  } catch (error) {
    console.error("Get local payment error:", error.message);

    return res.status(500).json({
      error: "Failed to retrieve local payment"
    });
  }
});

// Get payment status
app.get("/api/payments/:paymentId", async (req, res) => {
  try {
    const payment = await getPayment(req.params.paymentId);

    // Update the local database with the latest PointZero status
    savePayment(payment);

    res.json(payment);
  } catch (error) {
    console.error("Get payment error:", error.message);
    res.status(error.status || 500).json({
      error: error.message,
      details: error.details || null
    });
  }
});

// Submit additional payment data
app.post(
  "/api/payments/:paymentId/actions/:actionId/submit",
  async (req, res) => {
    try {
      const idempotencyKey = req.get("Idempotency-Key");

      if (!idempotencyKey) {
        return res.status(400).json({
          error: "Idempotency-Key header is required"
        });
      }

      const payment = await submitPaymentData(
        req.params.paymentId,
        req.params.actionId,
        req.body,
        idempotencyKey
      );

      res.json(payment);

    } catch (error) {
      console.error("Submit payment data error:", error.message);

      res.status(error.status || 500).json({
        error: error.message,
        details: error.details || null
      });
    }
  }
);

// Process pending webhook events immediately after startup
processPendingWebhookEvents();

// Retry pending webhook events every 5 seconds
setInterval(() => {
  processPendingWebhookEvents();
}, 5000);

// Start server
app.listen(PORT, () => {
  console.log(`PointZero app running at http://localhost:${PORT}`);
});
