
const db = require("./database");

const savePaymentLinkStatement = db.prepare(`
  INSERT INTO payment_links (
    link_id,
    status,
    amount,
    currency,
    payer_country,
    reference,
    description,
    checkout_url,
    qr_code_content,
    failed_attempts,
    max_failed_attempts,
    active_attempt_id,
    completed_payment_id,
    expires_at,
    metadata_json,
    created_at,
    updated_at
  )
  VALUES (
    @link_id,
    @status,
    @amount,
    @currency,
    @payer_country,
    @reference,
    @description,
    @checkout_url,
    @qr_code_content,
    @failed_attempts,
    @max_failed_attempts,
    @active_attempt_id,
    @completed_payment_id,
    @expires_at,
    @metadata_json,
    @created_at,
    CURRENT_TIMESTAMP
  )
  ON CONFLICT(link_id) DO UPDATE SET
    status = excluded.status,
    failed_attempts = excluded.failed_attempts,
    max_failed_attempts = excluded.max_failed_attempts,
    active_attempt_id = excluded.active_attempt_id,
    completed_payment_id = excluded.completed_payment_id,
    expires_at = excluded.expires_at,
    updated_at = CURRENT_TIMESTAMP
`);

function savePaymentLink(link) {
  if (!link || !link.id) {
    throw new Error("Cannot save payment link: ID is missing");
  }

  savePaymentLinkStatement.run({
    link_id: link.id,
    status: link.status,
    amount: link.amount,
    currency: link.currency,
    payer_country: link.payer_country || null,
    reference: link.reference || null,
    description: link.description || null,
    checkout_url: link.checkout_url || null,
    qr_code_content: link.qr_code?.content || null,
    failed_attempts: link.failed_attempts ?? 0,
    max_failed_attempts: link.max_failed_attempts ?? null,
    active_attempt_id: link.active_attempt_id || null,
    completed_payment_id: link.completed_payment_id || null,
    expires_at: link.expires_at || null,
    metadata_json: link.metadata
      ? JSON.stringify(link.metadata)
      : null,
    created_at: link.created_at || null
  });

  return getLocalPaymentLink(link.id);
}

function getLocalPaymentLink(linkId) {
  const link = db.prepare(`
    SELECT * FROM payment_links
    WHERE link_id = ?
  `).get(linkId);

  if (!link) {
    return null;
  }

  return {
    ...link,
    metadata: link.metadata_json
      ? JSON.parse(link.metadata_json)
      : null,
    qr_code: link.qr_code_content
      ? { content: link.qr_code_content }
      : null
  };
}

function getAllLocalPaymentLinks() {
  const links = db.prepare(`
    SELECT * FROM payment_links
    ORDER BY created_at DESC
  `).all();

  return links.map(link => ({
    ...link,
    metadata: link.metadata_json
      ? JSON.parse(link.metadata_json)
      : null,
    qr_code: link.qr_code_content
      ? { content: link.qr_code_content }
      : null
  }));
}

module.exports = {
  savePaymentLink,
  getLocalPaymentLink,
  getAllLocalPaymentLinks
};
