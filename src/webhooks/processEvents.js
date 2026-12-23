
const db = require("../database/database");

const {
  getPayment,
  getPaymentLink
} = require("../services/pointzero");

const { savePayment } = require("../database/payments");
const { savePaymentLink } = require("../database/paymentLinks");

let isProcessing = false;

async function processPendingWebhookEvents() {
  // Prevent overlapping processing cycles
  if (isProcessing) {
    return;
  }

  isProcessing = true;

  try {
    // 1. Process ordinary Payment events
    const paymentEvents = db.prepare(`
      SELECT
        webhook_events.event_id,
        webhook_events.payment_id,
        webhook_events.event_type
      FROM webhook_events
      INNER JOIN payments
        ON payments.payment_id = webhook_events.payment_id
      WHERE webhook_events.processed_at IS NULL
        AND webhook_events.payment_id IS NOT NULL
      ORDER BY webhook_events.received_at ASC
      LIMIT 20
    `).all();

    for (const event of paymentEvents) {
      try {
        const payment = await getPayment(event.payment_id);

        savePayment(payment);

        db.prepare(`
          UPDATE webhook_events
          SET processed_at = CURRENT_TIMESTAMP
          WHERE event_id = ?
        `).run(event.event_id);

        console.log(
          `Webhook processed: ${event.event_type}, payment: ${event.payment_id}, status: ${payment.status}`
        );
      } catch (error) {
        console.error(
          `Payment webhook processing failed for ${event.event_id}:`,
          error.message
        );
      }
    }

    // 2. Process Payment Link events
    const linkEvents = db.prepare(`
      SELECT
        webhook_events.event_id,
        webhook_events.link_id,
        webhook_events.event_type
      FROM webhook_events
      INNER JOIN payment_links
        ON payment_links.link_id = webhook_events.link_id
      WHERE webhook_events.processed_at IS NULL
        AND webhook_events.link_id IS NOT NULL
      ORDER BY webhook_events.received_at ASC
      LIMIT 20
    `).all();

    for (const event of linkEvents) {
      try {
        // Fetch canonical, current Payment Link state from PointZero
        const link = await getPaymentLink(event.link_id);

        // Preserve locally stored checkout URL and QR code.
        const localLink = db.prepare(`
          SELECT checkout_url, qr_code_content
          FROM payment_links
          WHERE link_id = ?
        `).get(event.link_id);

        savePaymentLink({
          ...link,
          checkout_url: localLink?.checkout_url || null,
          qr_code: localLink?.qr_code_content
            ? { content: localLink.qr_code_content }
            : null
        });

        // Mark event processed after successful synchronization
        db.prepare(`
          UPDATE webhook_events
          SET processed_at = CURRENT_TIMESTAMP
          WHERE event_id = ?
        `).run(event.event_id);

        console.log(
          `Webhook processed: ${event.event_type}, Payment Link: ${event.link_id}, status: ${link.status}`
        );

      } catch (error) {
        console.error(
          `Payment Link webhook processing failed for ${event.event_id}:`,
          error.message
        );
      }
    }

  } catch (error) {
    console.error("Webhook worker error:", error.message);
  } finally {
    isProcessing = false;
  }
}

module.exports = {
  processPendingWebhookEvents
};
