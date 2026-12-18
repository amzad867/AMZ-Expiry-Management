const API_URL = "https://script.google.com/macros/s/AKfycbyoUI0Cy2uPK0JHvLyeYxKUBGkkJFQEsIy_roZ73nfZCJtMezV4-8MT5JnWUQ_DGZHb9w/exec";

// ---- DEVELOPER INFO (ekhane change koro) ----
const DEVELOPER_NAME = "Amzad Hossain";          // <-- tomar nam
const WHATSAPP_NUMBER = "966576571887";      // Saudi: 0576571887 -> 966576571887
const WHATSAPP_MESSAGE = "Hello, I need help with AMZ Expiry Management";

let allItems = [];

function setupBranding() {
  document.querySelectorAll(".dev-name").forEach(el => {
    el.textContent = DEVELOPER_NAME;
  });

  const waUrl = "https://wa.me/" + WHATSAPP_NUMBER +
    "?text=" + encodeURIComponent(WHATSAPP_MESSAGE);
  document.querySelectorAll(".wa-link").forEach(a => {
    a.href = waUrl;
  });

}

// ---- DONE / ARCHIVE (Google Sheet e save hoy, shob device e same) ----
function askConfirm(item, isDone) {
  return new Promise(resolve => {
    const modal = document.getElementById("confirmModal");
    const emailEl = document.getElementById("authEmail");
    const pinEl = document.getElementById("authPin");
    const errEl = document.getElementById("authError");

    document.getElementById("confirmTitle").textContent =
      isDone ? "Restore korben?" : "Done korben?";
    document.getElementById("confirmText").textContent =
      "Barcode: " + item.barcode + "  |  Expiry: " + item.expiry;

    try { emailEl.value = localStorage.getItem("amzEmail") || ""; }
    catch { emailEl.value = ""; }
    pinEl.value = "";
    errEl.hidden = true;
    modal.hidden = false;
    (emailEl.value ? pinEl : emailEl).focus();

    const close = result => {
      modal.hidden = true;
      document.getElementById("confirmYes").onclick = null;
      document.getElementById("confirmNo").onclick = null;
      resolve(result);
    };

    document.getElementById("confirmYes").onclick = () => {
      const email = emailEl.value.trim();
      const pin = pinEl.value.trim();

      if (!email || !pin) {
        errEl.textContent = "Email ar PIN duto-i dao.";
        errEl.hidden = false;
        return;
      }

      try { localStorage.setItem("amzEmail", email); } catch {}
      close({ email, pin });
    };

    document.getElementById("confirmNo").onclick = () => close(null);
  });
}

async function setDone(item, isDone, auth) {
  const error = document.getElementById("error");
  if (error) error.hidden = true;

  // Instant UI update, tarpor server e save
  if (!item.row) {
    if (error) {
      error.textContent = "Server purano version. Apps Script New version e Deploy koro, tarpor Refresh koro.";
      error.hidden = false;
    }
    return;
  }

  const before = item.done;
  item.done = isDone;
  updateDashboard();
  renderTable();

  try {
    const result = await jsonp({
      action: "done",
      row: item.row,
      barcode: item.barcode,
      email: auth.email,
      pin: auth.pin,
      done: isDone ? "true" : "false"
    });
    if (!result.success) throw new Error(result.message);

    // Purano Apps Script 'done' action chine na, shudhu "Running" bole
    if (result.message !== "Updated") {
      throw new Error("Server e save hoyni. Apps Script ke New version e Deploy korte hobe.");
    }
  } catch (err) {
    item.done = before;
    updateDashboard();
    renderTable();
    if (error) {
      error.textContent = err.message;
      error.hidden = false;
    }
  }
}

// ---- EXPIRY DATE EDIT ----
function toInputDate(value) {
  // "2026-12-31", "2026-12-31T..." ba Date object -> yyyy-mm-dd
  if (!value) return "";
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const d = new Date(str);
  if (isNaN(d)) return "";
  const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function askEditDate(item) {
  return new Promise(resolve => {
    const modal = document.getElementById("editModal");
    const dateEl = document.getElementById("editDate");
    const errEl = document.getElementById("editError");

    document.getElementById("editText").textContent =
      "Barcode: " + item.barcode + "  |  Ager Expiry: " + item.expiry;

    dateEl.value = toInputDate(item.expiry);
    errEl.hidden = true;
    modal.hidden = false;
    dateEl.focus();

    const close = result => {
      modal.hidden = true;
      document.getElementById("editYes").onclick = null;
      document.getElementById("editNo").onclick = null;
      resolve(result);
    };

    document.getElementById("editYes").onclick = () => {
      const expiry = dateEl.value;

      if (!expiry) {
        errEl.textContent = "Notun expiry date dao.";
        errEl.hidden = false;
        return;
      }

      close({ expiry });
    };

    document.getElementById("editNo").onclick = () => close(null);
  });
}

async function updateExpiry(item, data) {
  const error = document.getElementById("error");
  if (error) error.hidden = true;

  if (!item.row) {
    if (error) {
      error.textContent = "Server purano version. Apps Script New version e Deploy koro, tarpor Refresh koro.";
      error.hidden = false;
    }
    return;
  }

  try {
    const result = await jsonp({
      action: "updateExpiry",
      row: item.row,
      barcode: item.barcode,
      expiry: data.expiry
    });
    if (!result.success) throw new Error(result.message);

    if (result.message !== "Updated") {
      throw new Error("Server e save hoyni. Apps Script e updateExpiry action add kore New version e Deploy korte hobe.");
    }

    // Remove date / days left / status server theke notun kore ashbe
    await loadData();
  } catch (err) {
    if (error) {
      error.textContent = err.message;
      error.hidden = false;
    }
  }
}

function jsonp(params) {
  return new Promise((resolve, reject) => {
    const callbackName = "amzCallback_" + Date.now();

    const script = document.createElement("script");
    const query = new URLSearchParams({
      ...params,
      callback: callbackName
    });

    const cleanup = () => {
      delete window[callbackName];
      script.remove();
    };

    window[callbackName] = data => {
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error("Server connection failed."));
    };

    script.src = API_URL + "?" + query.toString();
    document.body.appendChild(script);
  });
}

async function loadData() {
  const loading = document.getElementById("loading");
  const error = document.getElementById("error");

  if (loading) {
    loading.hidden = false;
    loading.textContent = "Loading expiry data...";
  }

  if (error) error.hidden = true;

  try {
    const result = await jsonp({ action: "dashboard" });

    if (!result.success) {
      throw new Error(result.message || "Unable to load data.");
    }

    allItems = (result.items || []).map(item => {
      item.status = getStatus(item);
      return item;
    });

    updateDashboard();
    renderTable();

    if (loading) loading.hidden = true;

  } catch (err) {
    if (loading) loading.hidden = true;

    if (error) {
      error.textContent = err.message;
      error.hidden = false;
    }
  }
}

// Sudhu 3 ta status: SAFE, REMOVE (1 din ba tar kom baki), OVERDUE
function getStatus(item) {
  const d = Number(item.daysLeft);
  if (item.status === "OVERDUE" || d < 0) return "OVERDUE";
  if (d <= 1) return "REMOVE";
  return "SAFE";
}

function updateDashboard() {
  const active = allItems.filter(i => !i.done);
  const count = s => active.filter(i => i.status === s).length;

  document.getElementById("total").textContent = active.length;
  document.getElementById("safe").textContent = count("SAFE");
  document.getElementById("remove").textContent = count("REMOVE");
  document.getElementById("overdue").textContent = count("OVERDUE");
}

function renderTable() {
  const tbody = document.getElementById("tableBody");
  const empty = document.getElementById("empty");

  if (!tbody) return;

  const search = document.getElementById("searchInput")?.value
    .toLowerCase().trim() || "";

  const filter = document.getElementById("statusFilter")?.value || "ALL";

  tbody.innerHTML = "";

  const view = document.getElementById("viewFilter")?.value || "ACTIVE";
  const filtered = allItems.filter(item => {
    const isDone = !!item.done;
    if (view === "ACTIVE" && isDone) return false;
    if (view === "DONE" && !isDone) return false;

    const matchesSearch = String(item.barcode || "")
      .toLowerCase().includes(search);

    const matchesStatus = filter === "ALL" || item.status === filter;

    return matchesSearch && matchesStatus;
  });

  if (empty) empty.hidden = filtered.length > 0;

  filtered.sort((a, b) => Number(a.daysLeft) - Number(b.daysLeft));

  filtered.forEach(item => {
    const tr = document.createElement("tr");

    const values = [
      item.barcode,
      item.expiry,
      item.before + " Days",
      item.removeDate,
      item.daysLeft + " Days"
    ];

    values.forEach(value => {
      const td = document.createElement("td");
      td.textContent = value ?? "";
      tr.appendChild(td);
    });

    const statusCell = document.createElement("td");
    const badge = document.createElement("span");

    badge.className = "status status-" + item.status;
    badge.textContent = item.status;

    statusCell.appendChild(badge);
    tr.appendChild(statusCell);

    const actionCell = document.createElement("td");
    const btn = document.createElement("button");
    const isDone = view === "DONE";
    btn.type = "button";
    btn.className = "done-btn";
    btn.textContent = isDone ? "↩ Restore" : "✓ Done";
    btn.onclick = async () => {
      const auth = await askConfirm(item, isDone);
      if (!auth) return;
      setDone(item, !isDone, auth);
    };
    actionCell.appendChild(btn);

    if (!isDone) {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "edit-btn";
      editBtn.textContent = "✎ Edit Date";
      editBtn.onclick = async () => {
        const data = await askEditDate(item);
        if (!data) return;
        updateExpiry(item, data);
      };
      actionCell.appendChild(editBtn);
    }
    tr.appendChild(actionCell);

    tbody.appendChild(tr);
  });
}

async function submitExpiry(event) {
  event.preventDefault();

  const form = document.getElementById("expiryForm");
  const message = document.getElementById("formMessage");
  const button = document.getElementById("submitBtn");

  button.disabled = true;
  message.textContent = "Saving...";

  try {
    const result = await jsonp({
      action: "submit",
      barcode: document.getElementById("barcodeInput").value.trim(),
      expiry: document.getElementById("expiryInput").value,
      before: document.getElementById("beforeInput").value,
      scanner: document.getElementById("scannerInput")?.value.trim() || ""
    });

    if (!result.success) throw new Error(result.message);

    message.textContent = "Product saved successfully!";
    form.reset();

    await loadData();

  } catch (err) {
    message.textContent = "Error: " + err.message;
  }

  button.disabled = false;
}

document.addEventListener("DOMContentLoaded", () => {
  setupBranding();
  loadData();

  document.getElementById("expiryForm")
    ?.addEventListener("submit", submitExpiry);

  document.getElementById("searchInput")
    ?.addEventListener("input", renderTable);

  document.getElementById("statusFilter")
    ?.addEventListener("change", renderTable);

  document.getElementById("viewFilter")
    ?.addEventListener("change", renderTable);
});
