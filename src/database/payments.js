const db = require("./database");

// Insert a new payment or update an existing one
const savePaymentStatement = db.prepare(`
  INSERT INTO payments (
    payment_id,
    status,
    payment_method,
    amount,
    currency,
    payer_country,
    next_action_json,
    failure_reason,
    failure_code,
    created_at,
    updated_at
  )
  VALUES (
    @payment_id,
    @status,
    @payment_method,
    @amount,
    @currency,
    @payer_country,
    @next_action_json,
    @failure_reason,
    @failure_code,
    @created_at,
    CURRENT_TIMESTAMP
  )
  ON CONFLICT(payment_id) DO UPDATE SET
    status = excluded.status,
    payment_method = excluded.payment_method,
    amount = excluded.amount,
    currency = excluded.currency,
    payer_country = excluded.payer_country,
    next_action_json = excluded.next_action_json,
    failure_reason = excluded.failure_reason,
    failure_code = excluded.failure_code,
    updated_at = CURRENT_TIMESTAMP
`);

function savePayment(payment) {
  if (!payment || !payment.id) {
    throw new Error("Cannot save payment: payment ID is missing");
  }

  savePaymentStatement.run({
    payment_id: payment.id,
    status: payment.status,
    payment_method: payment.payment_method,
    amount: payment.amount,
    currency: payment.currency,
    payer_country: payment.payer_country || null,
    next_action_json: payment.next_action
      ? JSON.stringify(payment.next_action)
      : null,
    failure_reason: payment.failure_reason || null,
    failure_code: payment.failure_code || null,
    created_at: payment.created_at || null
  });

  return getLocalPayment(payment.id);
}

function getLocalPayment(paymentId) {
  const payment = db.prepare(`
    SELECT * FROM payments
    WHERE payment_id = ?
  `).get(paymentId);

  if (!payment) {
    return null;
  }

  return {
    ...payment,
    next_action: payment.next_action_json
      ? JSON.parse(payment.next_action_json)
      : null
  };
}

function getAllLocalPayments() {
  const payments = db.prepare(`
    SELECT * FROM payments
    ORDER BY created_at DESC
  `).all();

  return payments.map(payment => ({
    ...payment,
    next_action: payment.next_action_json
      ? JSON.parse(payment.next_action_json)
      : null
  }));
}

module.exports = {
  savePayment,
  getLocalPayment,
  getAllLocalPayments
};