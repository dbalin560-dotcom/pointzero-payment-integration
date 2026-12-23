
// Tab navigation

const tabButtons = {
  checkout: document.getElementById("tab-checkout"),
  payments: document.getElementById("tab-payments"),
  links: document.getElementById("tab-links")
};

const tabPanels = {
  checkout: document.getElementById("checkout-tab"),
  payments: document.getElementById("payments-tab"),
  links: document.getElementById("links-tab")
};

function switchTab(tabName) {
  Object.keys(tabButtons).forEach((name) => {
    tabButtons[name].classList.toggle("active", name === tabName);
    tabPanels[name].classList.toggle("active", name === tabName);
    tabPanels[name].classList.toggle("hidden", name !== tabName);
  });
}

tabButtons.checkout.addEventListener("click", () => switchTab("checkout"));
tabButtons.payments.addEventListener("click", () => switchTab("payments"));
tabButtons.links.addEventListener("click", () => switchTab("links"));

const form = document.getElementById("checkout-form");
const amountInput = document.getElementById("amount");
const message = document.getElementById("message");

const blikFields = document.getElementById("blik-fields");
const emailInput = document.getElementById("email");
const blikCodeInput = document.getElementById("blik-code");

const paymentHistory = document.getElementById("payment-history");
const paymentList = document.getElementById("payment-list");

// Latest payment on Checkout tab
const latestPayment = document.getElementById("latest-payment");
const latestPaymentInfo = document.getElementById("latest-payment-info");
const latestPaymentAction = document.getElementById("latest-payment-action");
const latestPaymentUtr = document.getElementById("latest-payment-utr");
const latestUtrInput = document.getElementById("latest-utr");
const latestSubmitUtrButton = document.getElementById("latest-submit-utr");
const latestRefreshStatusButton = document.getElementById("latest-refresh-status");
const latestStatusMessage = document.getElementById("latest-status-message");

const paymentDetails = document.getElementById("payment-details");
const selectedPaymentInfo = document.getElementById("selected-payment-info");
const actionDetails = document.getElementById("action-details");

const utrSection = document.getElementById("utr-section");
const utrInput = document.getElementById("utr");

const payButton = document.getElementById("pay-button");
const submitUtrButton = document.getElementById("submit-utr");
const refreshStatusButton = document.getElementById("refresh-status");
const statusMessage = document.getElementById("status-message");

const paymentLinkForm = document.getElementById("payment-link-form");
const linkAmountInput = document.getElementById("link-amount");
const linkCurrencySelect = document.getElementById("link-currency");
const linkCountrySelect = document.getElementById("link-country");
const linkReferenceInput = document.getElementById("link-reference");
const linkDescriptionInput = document.getElementById("link-description");

const linkMessage = document.getElementById("link-message");
const createLinkButton = document.getElementById("create-link-button");
const createdLinkSection = document.getElementById("created-link");
const createdLinkInfo = document.getElementById("created-link-info");
const copyLinkButton = document.getElementById("copy-link-button");

const paymentLinkList = document.getElementById("payment-link-list");
const refreshLinksButton = document.getElementById("refresh-links-button");

let createdCheckoutUrl = null;

// All payment attempts loaded from the backend
let payments = [];

// ID of the currently selected payment
let selectedPaymentId = null;

const terminalStatuses = [
  "succeeded",
  "failed",
  "cancelled",
  "expired"
];

// Convert database payment format to frontend format
function normalizePayment(payment) {
  return {
    ...payment,
    id: payment.id || payment.payment_id,
    next_action: payment.next_action ??
      (payment.next_action_json
        ? JSON.parse(payment.next_action_json)
        : null)
  };
}

// Load payment history from the backend
async function loadPaymentHistory() {
  try {
    const response = await fetch("/api/payments");
    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Could not load payment history."
      );
    }

    payments = result.payments.map(normalizePayment);

    // Preserve the selected payment if it still exists
    if (
      selectedPaymentId &&
      !payments.some(payment => payment.id === selectedPaymentId)
    ) {
      selectedPaymentId = null;
    }

    // Select the newest payment if nothing is selected
    if (!selectedPaymentId && payments.length > 0) {
      selectedPaymentId = payments[0].id;
    }

    renderPaymentHistory();
    renderSelectedPayment();
    renderLatestPayment();

  } catch (error) {
    console.error("Payment history error:", error.message);
    message.textContent =
      `Could not load payment history: ${error.message}`;
  }
}

// Get selected payment method
function getSelectedMethod() {
  return document.querySelector(
    'input[name="method"]:checked'
  ).value;
}

// Get currently selected payment object
function getSelectedPayment() {
  return payments.find(
    payment => payment.id === selectedPaymentId
  );
}

// Update fields when payment method changes
function updatePaymentMethod() {
  const method = getSelectedMethod();
  const isBlik = method === "blik_pl";

  blikFields.classList.toggle("hidden", !isBlik);

  amountInput.value = isBlik ? "10" : "100";
  amountInput.max = isBlik ? "999999.99" : "100000";
  amountInput.min = isBlik ? "2" : "0.01";
  amountInput.step = "0.01";

  emailInput.required = isBlik;
  blikCodeInput.required = isBlik;
}

document.querySelectorAll('input[name="method"]').forEach(input => {
  input.addEventListener("change", updatePaymentMethod);
});

// Format payment amount for display
function formatAmount(payment) {
  return `${(payment.amount / 100).toFixed(2)} ${payment.currency}`;
}

// Human-readable payment method
function formatMethod(method) {
  const methods = {
    upi_v2_in: "UPI",
    upi_in: "UPI Redirect",
    upi_direct_in: "UPI QR",
    blik_pl: "BLIK"
  };

  return methods[method] || method;
}

// Render payment history
function renderPaymentHistory() {
  paymentList.textContent = "";

  paymentHistory.classList.toggle(
    "hidden",
    payments.length === 0
  );

  // Show newest payments first
  const sortedPayments = [...payments].sort((a, b) => {
    return new Date(b.created_at || 0) -
      new Date(a.created_at || 0);
  });

  sortedPayments.forEach(payment => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "payment-item";

    if (payment.id === selectedPaymentId) {
      item.classList.add("selected");
    }

    const main = document.createElement("div");
    main.className = "payment-item-main";

    const method = document.createElement("strong");
    method.textContent = formatMethod(payment.payment_method);

    const amount = document.createElement("span");
    amount.textContent = formatAmount(payment);

    main.append(method, amount);

    const meta = document.createElement("div");
    meta.className = "payment-item-meta";

    const status = document.createElement("span");
    status.textContent = payment.status;
    status.className = `payment-status status-${payment.status}`;

    const shortId = document.createElement("span");
    shortId.textContent = payment.id.slice(0, 8) + "...";

    meta.append(status, shortId);
    item.append(main, meta);

    item.addEventListener("click", () => {
      selectPayment(payment.id);
    });

    paymentList.append(item);
  });
}

// Get the newest payment
function getLatestPayment() {
  return [...payments].sort((a, b) => {
    return new Date(b.created_at || 0) -
      new Date(a.created_at || 0);
  })[0] || null;
}

// Track the latest payment so its UTR field is cleared only
// when a different payment becomes the latest one.
let latestRenderedPaymentId = null;

// Render the newest payment on the Checkout tab
function renderLatestPayment() {
  const payment = getLatestPayment();

  if (!payment) {
    latestPayment.classList.add("hidden");
    latestRenderedPaymentId = null;
    latestUtrInput.value = "";
    return;
  }

  if (latestRenderedPaymentId !== payment.id) {
    latestUtrInput.value = "";
    latestRenderedPaymentId = payment.id;
  }

  latestPayment.classList.remove("hidden");
  latestPaymentInfo.textContent = "";

  const rows = [
    ["Payment ID", payment.id],
    ["Method", formatMethod(payment.payment_method)],
    ["Amount", formatAmount(payment)],
    ["Status", payment.status]
  ];

  rows.forEach(([label, value]) => {
    const row = document.createElement("div");
    row.className = "detail-row";

    const labelElement = document.createElement("span");
    labelElement.className = "detail-label";
    labelElement.textContent = label;

    const valueElement = document.createElement("span");
    valueElement.className = "detail-value";
    valueElement.textContent = value;

    row.append(labelElement, valueElement);
    latestPaymentInfo.append(row);
  });

  latestPaymentAction.textContent = "";

  const action = payment.next_action;

  if (action && action.type === "submit_payment_data") {
    const heading = document.createElement("h3");
    heading.textContent = "Complete your UPI transfer";

    const upiId = document.createElement("p");
    upiId.textContent = `UPI ID: ${action.upi_id}`;

    latestPaymentAction.append(heading, upiId);

    if (action.deep_links) {
      const linksHeading = document.createElement("p");
      linksHeading.textContent = "Open your payment app:";
      latestPaymentAction.append(linksHeading);

      [
        ["UPI payment link", action.deep_links.upi_scan],
        ["PhonePe", action.deep_links.upi_phonepe],
        ["Paytm", action.deep_links.upi_paytm]
      ].forEach(([label, url]) => {
        if (!url) return;

        const link = document.createElement("a");
        link.href = url;
        link.textContent = label;
        link.className = "payment-link";
        latestPaymentAction.append(link);
      });
    }

    if (action.expires_at) {
      const expiration = document.createElement("p");
      expiration.textContent =
        `Action expires: ${new Date(action.expires_at).toLocaleString()}`;
      latestPaymentAction.append(expiration);
    }
  }

  const canSubmitUtr =
    action &&
    action.type === "submit_payment_data" &&
    !terminalStatuses.includes(payment.status);

  latestPaymentUtr.classList.toggle("hidden", !canSubmitUtr);
  latestSubmitUtrButton.disabled = !canSubmitUtr;

  latestStatusMessage.textContent = `Payment status: ${payment.status}`;
  latestStatusMessage.className = "status-message";

  if (payment.status === "succeeded") {
    latestStatusMessage.classList.add("success");
  } else if (terminalStatuses.includes(payment.status)) {
    latestStatusMessage.classList.add("error");
  }

  if (payment.failure_reason) {
    latestStatusMessage.textContent += ` · ${payment.failure_reason}`;
  }

  if (payment.failure_code) {
    latestStatusMessage.textContent += ` (${payment.failure_code})`;
  }

  latestRefreshStatusButton.disabled =
    terminalStatuses.includes(payment.status);
}

// Select a payment from history
function selectPayment(paymentId) {
  if (selectedPaymentId !== paymentId) {
    utrInput.value = "";
  }

  selectedPaymentId = paymentId;

  renderPaymentHistory();
  renderSelectedPayment();
}

// Render details of the selected payment
function renderSelectedPayment() {
  const payment = getSelectedPayment();

  if (!payment) {
    paymentDetails.classList.add("hidden");
    return;
  }

  paymentDetails.classList.remove("hidden");

  selectedPaymentInfo.textContent = "";

  const rows = [
    ["Payment ID", payment.id],
    ["Method", formatMethod(payment.payment_method)],
    ["Amount", formatAmount(payment)],
    ["Status", payment.status]
  ];

  rows.forEach(([label, value]) => {
    const row = document.createElement("div");
    row.className = "detail-row";

    const labelElement = document.createElement("span");
    labelElement.className = "detail-label";
    labelElement.textContent = label;

    const valueElement = document.createElement("span");
    valueElement.className = "detail-value";
    valueElement.textContent = value;

    row.append(labelElement, valueElement);
    selectedPaymentInfo.append(row);
  });

  actionDetails.textContent = "";
  utrSection.classList.add("hidden");

  const action = payment.next_action;

  if (
    action &&
    action.type === "submit_payment_data"
  ) {
    showUpiAction(action);
  }

  displayStatus(payment);
}

// Display UPI instructions
function showUpiAction(action) {
  const heading = document.createElement("h3");
  heading.textContent = "Complete your UPI transfer";

  const upiId = document.createElement("p");
  upiId.textContent = `UPI ID: ${action.upi_id}`;

  actionDetails.append(heading, upiId);

  if (action.deep_links) {
    const linksHeading = document.createElement("p");
    linksHeading.textContent = "Open your payment app:";

    actionDetails.append(linksHeading);

    const links = [
      ["UPI payment link", action.deep_links.upi_scan],
      ["PhonePe", action.deep_links.upi_phonepe],
      ["Paytm", action.deep_links.upi_paytm]
    ];

    links.forEach(([label, url]) => {
      if (!url) return;

      const link = document.createElement("a");
      link.href = url;
      link.textContent = label;
      link.className = "payment-link";

      actionDetails.append(link);
    });
  }

  if (action.expires_at) {
    const expiration = document.createElement("p");
    expiration.textContent =
      `Action expires: ${new Date(action.expires_at).toLocaleString()}`;

    actionDetails.append(expiration);
  }

  if (!terminalStatuses.includes(getSelectedPayment().status)) {
    utrSection.classList.remove("hidden");
  }
}

// Display payment status
function displayStatus(payment) {
  statusMessage.textContent =
    `Payment status: ${payment.status}`;

  statusMessage.className = "status-message";

  if (payment.status === "succeeded") {
    statusMessage.classList.add("success");
  } else if (
    payment.status === "failed" ||
    payment.status === "cancelled" ||
    payment.status === "expired"
  ) {
    statusMessage.classList.add("error");
  }

  if (payment.failure_reason) {
    statusMessage.textContent +=
      ` · ${payment.failure_reason}`;
  }

  if (payment.failure_code) {
    statusMessage.textContent +=
      ` (${payment.failure_code})`;
  }

  refreshStatusButton.disabled =
    terminalStatuses.includes(payment.status);
}

// Add a new payment or update an existing one
function savePayment(payment) {
  const normalizedPayment = normalizePayment(payment);

  const existingIndex = payments.findIndex(
    item => item.id === normalizedPayment.id
  );

  if (existingIndex === -1) {
    payments.push(normalizedPayment);
  } else {
    payments[existingIndex] = {
      ...payments[existingIndex],
      ...normalizedPayment
    };
  }

  renderPaymentHistory();
  renderLatestPayment();
}

// Create payment
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const method = getSelectedMethod();
  const amount = Number(amountInput.value);

  if (!Number.isFinite(amount) || amount <= 0) {
    message.textContent = "Please enter a valid amount.";
    return;
  }

  const isBlik = method === "blik_pl";
  const currency = isBlik ? "PLN" : "INR";
  const payerCountry = isBlik ? "PL" : "IN";

  if (isBlik) {
    if (amount < 2) {
      message.textContent = "Minimum BLIK amount is 2 PLN.";
      return;
    }

    if (!/^\d{6}$/.test(blikCodeInput.value)) {
      message.textContent = "BLIK code must contain 6 digits.";
      return;
    }

    if (!emailInput.validity.valid || !emailInput.value) {
      message.textContent = "Please enter a valid email.";
      return;
    }
  }

  const paymentData = {
    payment_method: method,
    amount: Math.round(amount * 100),
    currency,
    payer_country: payerCountry,
    payment_method_data: isBlik
      ? {
          email: emailInput.value,
          code: blikCodeInput.value
        }
      : {}
  };

  payButton.disabled = true;
  message.textContent = "Creating payment...";

  try {
    const response = await fetch("/api/payments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID()
      },
      body: JSON.stringify(paymentData)
    });

    const payment = await response.json();

    if (!response.ok) {
      throw new Error(
        payment.details?.message ||
        payment.error ||
        "Could not create payment."
      );
    }

    savePayment(payment);

    if (selectedPaymentId !== payment.id) {
      utrInput.value = "";
    }

    selectedPaymentId = payment.id;

    message.textContent = "Payment created successfully.";

    renderPaymentHistory();
    renderSelectedPayment();
    renderLatestPayment();

  } catch (error) {
    message.textContent = `Error: ${error.message}`;
  } finally {
    payButton.disabled = false;
  }
});

// Submit UTR for the selected payment
submitUtrButton.addEventListener("click", async () => {
  const payment = getSelectedPayment();

  if (!payment || !payment.next_action?.id) {
    statusMessage.textContent =
      "Payment action is not available.";
    statusMessage.className = "status-message error";
    return;
  }

  const utr = utrInput.value.trim();

  if (!/^\d{12}$/.test(utr)) {
    statusMessage.textContent =
      "UTR must contain exactly 12 digits.";
    statusMessage.className = "status-message error";
    return;
  }

  const paymentId = payment.id;
  const actionId = payment.next_action.id;

  submitUtrButton.disabled = true;
  statusMessage.textContent = "Submitting UTR...";

  try {
    const response = await fetch(
      `/api/payments/${paymentId}/actions/${actionId}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID()
        },
        body: JSON.stringify({ utr })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.details?.message ||
        result.error ||
        "Could not submit UTR."
      );
    }

    // Clear the field only after successful submission.
    utrInput.value = "";

    statusMessage.textContent =
      `UTR submission result: ${result.outcome || "received"}`;

    await refreshPaymentStatus();

  } catch (error) {
    statusMessage.textContent = `Error: ${error.message}`;
    statusMessage.className = "status-message error";
  } finally {
    submitUtrButton.disabled = false;
  }
});

// Get latest status for the selected payment
async function refreshPaymentStatus() {
  const selectedPayment = getSelectedPayment();

  if (!selectedPayment) return;

  const paymentId = selectedPayment.id;

  refreshStatusButton.disabled = true;
  statusMessage.textContent = "Checking payment status...";

  try {
    const response = await fetch(
      `/api/payments/${paymentId}/local`
    );

    const updatedPayment = await response.json();

    if (!response.ok) {
      throw new Error(
        updatedPayment.details?.message ||
        updatedPayment.error ||
        "Could not retrieve payment status."
      );
    }

    savePayment(updatedPayment);
    renderSelectedPayment();

  } catch (error) {
    statusMessage.textContent = `Error: ${error.message}`;
    statusMessage.className = "status-message error";
    refreshStatusButton.disabled = false;
  }
}

refreshStatusButton.addEventListener(
  "click",
  refreshPaymentStatus
);

// Refresh the newest payment without changing the selection
// in the Payments tab.
async function refreshLatestPaymentStatus() {
  const payment = getLatestPayment();

  if (!payment) return;

  latestRefreshStatusButton.disabled = true;
  latestStatusMessage.textContent = "Checking payment status...";

  try {
    const response = await fetch(
      `/api/payments/${payment.id}/local`
    );

    const updatedPayment = await response.json();

    if (!response.ok) {
      throw new Error(
        updatedPayment.details?.message ||
        updatedPayment.error ||
        "Could not retrieve payment status."
      );
    }

    savePayment(updatedPayment);
    renderLatestPayment();

  } catch (error) {
    latestStatusMessage.textContent = `Error: ${error.message}`;
    latestStatusMessage.className = "status-message error";
    latestRefreshStatusButton.disabled = false;
  }
}

latestRefreshStatusButton.addEventListener(
  "click",
  refreshLatestPaymentStatus
);

// Submit UTR from the Checkout tab
latestSubmitUtrButton.addEventListener("click", async () => {
  const payment = getLatestPayment();

  if (!payment || !payment.next_action?.id) {
    latestStatusMessage.textContent =
      "Payment action is not available.";
    latestStatusMessage.className = "status-message error";
    return;
  }

  const utr = latestUtrInput.value.trim();

  if (!/^\d{12}$/.test(utr)) {
    latestStatusMessage.textContent =
      "UTR must contain exactly 12 digits.";
    latestStatusMessage.className = "status-message error";
    return;
  }

  const paymentId = payment.id;
  const actionId = payment.next_action.id;

  latestSubmitUtrButton.disabled = true;
  latestStatusMessage.textContent = "Submitting UTR...";

  try {
    const response = await fetch(
      `/api/payments/${paymentId}/actions/${actionId}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID()
        },
        body: JSON.stringify({ utr })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.details?.message ||
        result.error ||
        "Could not submit UTR."
      );
    }

    // Clear the field only after the server accepts the submission.
    latestUtrInput.value = "";

    latestStatusMessage.textContent =
      `UTR submission result: ${result.outcome || "received"}`;

    // Retrieve the canonical payment status.
    await refreshLatestPaymentStatus();

  } catch (error) {
    latestStatusMessage.textContent = `Error: ${error.message}`;
    latestStatusMessage.className = "status-message error";
    latestSubmitUtrButton.disabled = false;
  }
});

// Initial form state
updatePaymentMethod();

// Restore payment history from SQLite
loadPaymentHistory();

// Automatically refresh selected payment every 5 seconds
setInterval(() => {
  const payment = getSelectedPayment();

  if (!payment) return;

  if (terminalStatuses.includes(payment.status)) {
    return;
  }

  refreshPaymentStatus();
}, 5000);

// Payment Links

paymentLinkForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const amount = Number(linkAmountInput.value);
  const currency = linkCurrencySelect.value;
  const payerCountry = linkCountrySelect.value;

  if (!Number.isFinite(amount) || amount <= 0) {
    linkMessage.textContent = "Enter a valid amount.";
    linkMessage.className = "message error";
    return;
  }

  const amountInMinorUnits = Math.round(amount * 100);

  const linkData = {
    amount: amountInMinorUnits,
    currency,
    payer_country: payerCountry
  };

  const reference = linkReferenceInput.value.trim();
  const description = linkDescriptionInput.value.trim();

  if (reference) linkData.reference = reference;
  if (description) linkData.description = description;

  createLinkButton.disabled = true;
  createLinkButton.textContent = "Creating...";
  linkMessage.textContent = "";
  createdLinkSection.classList.add("hidden");

  try {
    const response = await fetch("/api/payment-links", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID()
      },
      body: JSON.stringify(linkData)
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to create Payment Link");
    }

    if (!result.checkout_url) {
      throw new Error("Payment Link was created, but checkout URL is missing.");
    }

    createdCheckoutUrl = result.checkout_url;

    createdLinkInfo.textContent =
      `ID: ${result.id} | Status: ${result.status} | ` +
      `Amount: ${(result.amount / 100).toFixed(2)} ${result.currency}`;

    const checkoutUrlElement = document.createElement("a");
    checkoutUrlElement.href = createdCheckoutUrl;
    checkoutUrlElement.textContent = "Open hosted checkout";
    checkoutUrlElement.target = "_blank";
    checkoutUrlElement.rel = "noopener noreferrer";
    checkoutUrlElement.className = "created-link-url";

    createdLinkInfo.appendChild(document.createElement("br"));
    createdLinkInfo.appendChild(checkoutUrlElement);

    createdLinkSection.classList.remove("hidden");

    linkMessage.textContent = "Payment Link created successfully.";
    linkMessage.className = "message success";

  } catch (error) {
    linkMessage.textContent = error.message;
    linkMessage.className = "message error";
  } finally {
    createLinkButton.disabled = false;
    createLinkButton.textContent = "Create Payment Link";
  }
});

copyLinkButton.addEventListener("click", async () => {
  if (!createdCheckoutUrl) return;

  try {
    await navigator.clipboard.writeText(createdCheckoutUrl);
    linkMessage.textContent = "Checkout URL copied.";
    linkMessage.className = "message success";
  } catch (error) {
    linkMessage.textContent =
      "Could not copy the URL. Open the checkout link and copy it manually.";
    linkMessage.className = "message error";
  }
});

async function loadPaymentLinks() {
  paymentLinkList.textContent = "Loading Payment Links...";

  try {
    const response = await fetch("/api/payment-links");
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to load Payment Links");
    }

    renderPaymentLinks(result.payment_links || []);

  } catch (error) {
    paymentLinkList.textContent = error.message;
  }
}

function renderPaymentLinks(links) {
  paymentLinkList.replaceChildren();

  if (links.length === 0) {
    paymentLinkList.textContent = "No Payment Links created yet.";
    return;
  }

  links.forEach((link) => {
    const item = document.createElement("div");
    item.className = "payment-link-item";

    const header = document.createElement("div");
    header.className = "payment-link-item-header";

    const title = document.createElement("strong");
    title.textContent =
      `${(link.amount / 100).toFixed(2)} ${link.currency}`;

    const status = document.createElement("span");
    status.className = `payment-status status-${link.status}`;
    status.textContent = link.status;

    header.append(title, status);

    const details = document.createElement("div");
    details.className = "payment-link-item-details";

    details.textContent = [
      `ID: ${link.link_id}`,
      `Reference: ${link.reference || "—"}`,
      `Failed attempts: ${link.failed_attempts ?? 0}`,
      `Expires: ${link.expires_at || "—"}`
    ].join("\n");

    const actions = document.createElement("div");
    actions.className = "payment-link-item-actions";

    const refreshButton = document.createElement("button");
    refreshButton.type = "button";
    refreshButton.textContent = "Check status";

    refreshButton.addEventListener("click", async () => {
      refreshButton.disabled = true;
      refreshButton.textContent = "Checking...";

      try {
        const response = await fetch(
          `/api/payment-links/${encodeURIComponent(link.link_id)}`
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Failed to refresh status");
        }

        await loadPaymentLinks();

      } catch (error) {
        alert(error.message);
      } finally {
        refreshButton.disabled = false;
        refreshButton.textContent = "Check status";
      }
    });

    actions.appendChild(refreshButton);

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.textContent = "Cancel link";
    cancelButton.className = "cancel-link-button";

    // Cancellation is available only for an open link
    // without an active payment attempt.
    cancelButton.disabled =
      link.status !== "open" || Boolean(link.active_attempt_id);

    cancelButton.addEventListener("click", async () => {
      const confirmed = confirm(
        `Are you sure you want to cancel Payment Link ${link.link_id}?`
      );

      if (!confirmed) return;

      cancelButton.disabled = true;
      cancelButton.textContent = "Cancelling...";

      try {
        const response = await fetch(
          `/api/payment-links/${encodeURIComponent(link.link_id)}/cancel`,
          { method: "POST" }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Failed to cancel Payment Link");
        }

        await loadPaymentLinks();

      } catch (error) {
        alert(error.message);
        cancelButton.disabled = false;
        cancelButton.textContent = "Cancel link";
      }
    });

    actions.appendChild(cancelButton);

    item.append(header, details, actions);

    paymentLinkList.appendChild(item);
  });
}

refreshLinksButton.addEventListener("click", loadPaymentLinks);

// Load saved links when the page opens.
loadPaymentLinks();
