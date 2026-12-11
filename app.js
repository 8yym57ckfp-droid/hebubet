(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const state = {
    token: null,
    user: null,
    intent: null,
    mode: "login",
    depositOptions: null,
    investmentCompanies: [],
    withdrawalCompanies: []
  };
  const currencyFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
  const configuredApiBase = String(window.ECPAY_API_BASE_URL || window.location.origin).trim();
  let API_BASE_URL = window.location.origin;
  try {
    const parsedApiBase = new URL(configuredApiBase, window.location.origin);
    if (parsedApiBase.protocol === "https:" || parsedApiBase.protocol === "http:") API_BASE_URL = parsedApiBase.origin;
  } catch (_) {}

  function randomKey(prefix) {
    const value = window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2);
    return prefix + value.toUpperCase();
  }

  function setMessage(id, text, type) {
    const node = $(id);
    if (!node) return;
    node.textContent = text || "";
    node.className = "message" + (type ? " " + type : "");
  }

  function errorText(error) {
    const code = error && error.code;
    const safeMessages = {
      invalid_credentials: "Giriş bilgileri eşleşmedi.",
      unauthorized: "Oturum geçersiz veya süresi dolmuş. Tekrar giriş yapın.",
      invalid_name: "Ad ve soyad en az 2 karakter olmalı.",
      invalid_username: "Kullanıcı adı 3–20 karakter olmalı; yalnızca harf, rakam ve alt çizgi kullanın.",
      invalid_email: "Geçerli bir e-posta adresi girin.",
      email_exists: "Bu e-posta test sunucusunda zaten kayıtlı.",
      phone_exists: "Bu telefon test sunucusunda zaten kayıtlı.",
      username_exists: "Bu kullanıcı adı test sunucusunda zaten kayıtlı.",
      invalid_phone: "Telefonu +905xxxxxxxxx biçiminde girin.",
      weak_password: "Şifre en az 8 karakter olmalı.",
      account_locked: "Test hesabı güvenlik nedeniyle kilitli.",
      account_suspended: "Test hesabı askıya alınmış.",
      invalid_currency: "Seçilen para birimi desteklenmiyor.",
      invalid_network: "Seçilen ağ bu hesap için uygun değil.",
      invalid_iban: "Türkiye IBAN bilgisini kontrol edin.",
      invalid_address: "Alıcı adresi seçilen ağla uyumlu değil.",
      invalid_tx_hash: "Ağ için geçerli bir işlem kimliği girin.",
      transaction_id_required: "Bu test ağında işlem kimliği zorunlu.",
      deposits_blocked: "Bu test hesabında yatırım talebi kapalı.",
      withdrawals_blocked: "Bu test hesabında çekim talebi kapalı.",
      insufficient_balance: "Kullanılabilir bakiyeniz yetersiz.",
      insufficient_available_balance: "Bekleyen talepler sonrası kullanılabilir bakiye yetersiz.",
      invalid_withdrawal_company: "Listeden geçerli bir çekim firması seçin.",
      invalid_deposit_intent: "Yönlendirme oturumu geçersiz veya süresi dolmuş. Yeni cüzdan isteyin.",
      duplicate_tx_hash: "Bu işlem kimliği daha önce kullanılmış.",
      user_currency_mismatch: "Test hesabı daha önce başka para biriminde işlem açmış.",
      request_cooldown: "Yeni talep için kısa bir süre bekleyin.",
      invalid_customer_or_reference: "Tekil referans ve müşteri adı/soyadı girin.",
      duplicate_partner_reference: "Bu sipariş referansı daha önce kullanılmış; yeni referans deneyin.",
      invalid_partner_credentials: "Partner API anahtarı geçersiz veya etkin değil.",
      amount_out_of_range: "Tutar partner entegrasyonundaki alt/üst sınırların dışında.",
      partner_team_unavailable: "Partner için etkin bir test yönlendirmesi bulunamadı.",
      unsupported_payment_method: "Partner ağ/ödeme yöntemi yapılandırması geçersiz.",
      wallet_unavailable: "Bu tutar ve ödeme yöntemi için uygun test cüzdanı bulunamadı.",
      team_collateral_limit_exceeded: "Test sunucusu bu tutar için uygun kapasite bulamadı.",
      investment_distribution_disabled: "Test sunucusunda yatırım yönlendirmesi şu anda kapalı.",
      payment_session_not_available: "Ödeme oturumu süresi dolmuş veya kullanılmış.",
      payment_amount_already_selected: "Bu ödeme oturumunda tutar daha önce seçilmiş.",
      payment_session_not_found: "Ödeme oturumu bulunamadı."
    };
    if (code && safeMessages[code]) {
      if (code === "request_cooldown" && error.data && error.data.cooldownSeconds) {
        return "Yeni talep için " + error.data.cooldownSeconds + " saniye bekleyin.";
      }
      if (code === "invalid_amount" && error.data && error.data.message) return error.data.message;
      if (code === "amount_out_of_range" && error.data && error.data.message) return error.data.message;
      return safeMessages[code];
    }
    if (error && error.data && error.data.message &&
        ["invalid_amount", "request_cooldown", "amount_out_of_range", "duplicate_partner_reference"].includes(code)) {
      return error.data.message;
    }
    const suffix = code ? " · " + code : "";
    return "İstek başarısız (HTTP " + (error && error.status ? error.status : "bağlantı") + ")" + suffix + ".";
  }

  async function callApi(path, method, payload, bearer) {
    const headers = { Accept: "application/json" };
    const token = bearer === undefined ? state.token : bearer;
    if (token) headers.Authorization = "Bearer " + token;
    const options = {
      method: method || "GET",
      headers,
      cache: "no-store",
      credentials: "omit"
    };
    if (payload !== undefined) {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(payload);
    }
    let response;
    try {
      response = await fetch(new URL(path, API_BASE_URL).toString(), options);
    } catch (_) {
      throw Object.assign(new Error("network"), { status: 0, code: "network_error" });
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw Object.assign(new Error("request_failed"), {
        status: response.status,
        code: String(data.error || ""),
        data
      });
    }
    return data;
  }

  function formatAmount(value, currency) {
    const amount = Number(value);
    return (Number.isFinite(amount) ? currencyFormat.format(amount) : "0,00") + " " + (currency || "");
  }

  function setOptions(select, rows, placeholder, getValue, getLabel) {
    const options = [];
    if (placeholder) options.push(new Option(placeholder, ""));
    (rows || []).forEach((row) => {
      const value = getValue(row);
      options.push(new Option(getLabel(row), value));
    });
    select.replaceChildren.apply(select, options);
  }

  function networkLabel(network) {
    return ({ BANK: "Banka havalesi / IBAN", TRC20: "USDT · TRC20", ERC20: "USDT · ERC20" })[network] || network;
  }

  function renderDepositNetworks() {
    const currency = $("depositCurrency").value;
    const entry = (state.depositOptions && state.depositOptions.currencies || [])
      .find((item) => item.currency === currency);
    const methods = entry && Array.isArray(entry.methods) ? entry.methods : [];
    setOptions($("depositNetwork"), methods, "Ağ seçin", (item) => item, networkLabel);
  }

  function renderCompanies(select, values, label) {
    setOptions(select, values, values.length ? label : "Tanımlı firma yok · isteğe bağlı", (item) => item, (item) => item);
  }

  function renderWithdrawalNetworks() {
    const currency = state.user && state.user.balanceCurrency === "TRY" ? "TRY" : "USDT";
    const networks = currency === "TRY" ? ["BANK"] : ["TRC20", "ERC20"];
    setOptions($("withdrawNetwork"), networks, "Ağ seçin", (item) => item, networkLabel);
    $("withdrawAmount").placeholder = "Tutar (" + currency + ")";
  }

  function renderUser() {
    const user = state.user;
    const name = [user && user.firstName, user && user.lastName].filter(Boolean).join(" ") || "Üye";
    $("memberName").textContent = name;
    $("memberSub").textContent = (user && user.username ? "@" + user.username + " · " : "") + (user && user.id ? user.id : "Üye API oturumu");
    $("memberBalance").textContent = formatAmount(user && user.balance, user && user.balanceCurrency || "USDT");
    $("accountMessage").textContent = "";
    $("logoutButton").hidden = false;
    $("authCard").hidden = true;
    $("workbench").hidden = false;
    renderWithdrawalNetworks();
  }

  async function loadMemberData() {
    const results = await Promise.allSettled([
      callApi("/api/auth/me"),
      callApi("/api/deposits/options"),
      callApi("/api/investment-companies"),
      callApi("/api/withdrawal-companies")
    ]);
    if (results[0].status === "fulfilled" && results[0].value.user) {
      state.user = results[0].value.user;
      renderUser();
    } else if (results[0].status === "rejected") {
      throw results[0].reason;
    }
    if (results[1].status === "fulfilled") {
      state.depositOptions = results[1].value;
      const currencies = state.depositOptions.currencies || [];
      const selectedCurrency = state.depositOptions.accountCurrency ||
        (currencies[0] && currencies[0].currency) || "";
      setOptions($("depositCurrency"), currencies, currencies.length ? "Para birimi seçin" : "Açık ödeme yöntemi yok",
        (item) => item.currency, (item) => item.currency);
      $("depositCurrency").value = selectedCurrency;
      $("depositCurrency").disabled = !!state.depositOptions.currencyLocked;
      renderDepositNetworks();
    } else {
      setMessage("depositMessage", errorText(results[1].reason), "error");
    }
    if (results[2].status === "fulfilled") {
      state.investmentCompanies = results[2].value.companies || [];
      renderCompanies($("depositCompany"), state.investmentCompanies, "Firma seçin");
    }
    if (results[3].status === "fulfilled") {
      state.withdrawalCompanies = results[3].value.companies || [];
      renderCompanies($("withdrawCompany"), state.withdrawalCompanies, "Firma seçin");
    }
    await loadTransactions();
  }

  async function loadTransactions() {
    const tbody = $("transactionRows");
    if (!state.token) return;
    try {
      const result = await callApi("/api/transactions");
      const rows = (result.transactions || []).slice().sort((a, b) =>
        new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 30);
      if (!rows.length) {
        tbody.replaceChildren();
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6;
        td.textContent = "Henüz işlem yok.";
        tr.append(td);
        tbody.append(tr);
        return;
      }
      tbody.replaceChildren();
      rows.forEach((tx) => {
        const tr = document.createElement("tr");
        const values = [
          tx.type === "withdrawal" ? "Çekim" : "Yatırım",
          formatAmount(tx.amount, tx.currency),
          networkLabel(tx.network || ""),
          tx.companyName || "—",
          tx.status || "—",
          tx.createdAt ? new Date(tx.createdAt).toLocaleString("tr-TR") : "—"
        ];
        values.forEach((value) => {
          const td = document.createElement("td");
          td.textContent = value;
          tr.append(td);
        });
        tbody.append(tr);
      });
    } catch (error) {
      setMessage("accountMessage", "İşlemler yenilenemedi: " + errorText(error), "error");
    }
  }

  function setMode(mode) {
    state.mode = mode === "register" ? "register" : "login";
    document.querySelectorAll(".reg").forEach((node) => { node.hidden = state.mode !== "register"; });
    $("registerEmailWrap").hidden = state.mode !== "register";
    $("loginLabel").hidden = state.mode === "register";
    ["firstName", "lastName", "username", "phone", "registerEmail"].forEach((id) => {
      $(id).required = state.mode === "register";
    });
    $("loginId").required = state.mode === "login";
    $("password").required = true;
    $("authSubmit").textContent = state.mode === "register" ? "Hesap oluştur" : "Giriş yap";
    setMessage("authMessage", "");
  }

  function setBusy(form, busy) {
    form.querySelectorAll("button").forEach((button) => { button.disabled = busy; });
  }

  $("authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(form, true);
    setMessage("authMessage", state.mode === "register" ? "Hesap oluşturuluyor…" : "Giriş yapılıyor…");
    try {
      const payload = state.mode === "register"
        ? {
            firstName: $("firstName").value.trim(),
            lastName: $("lastName").value.trim(),
            username: $("username").value.trim(),
            email: $("registerEmail").value.trim(),
            phone: $("phone").value.trim(),
            password: $("password").value
          }
        : { email: $("loginId").value.trim(), password: $("password").value };
      const result = await callApi(state.mode === "register" ? "/api/auth/register" : "/api/auth/login", "POST", payload, null);
      if (!result.token || !result.user) throw Object.assign(new Error("invalid_response"), { status: 200, code: "invalid_auth_response" });
      state.token = result.token;
      state.user = result.user;
      renderUser();
      setMessage("authMessage", "Oturum açıldı · üye ID: " + (result.user.id || "—"), "success");
      await loadMemberData();
    } catch (error) {
      setMessage("authMessage", errorText(error), "error");
    } finally {
      setBusy(form, false);
    }
  });

  document.querySelectorAll("[data-mode]").forEach((button) =>
    button.addEventListener("click", () => setMode(button.dataset.mode)));

  $("logoutButton").addEventListener("click", async () => {
    if (state.intent) {
      try { await callApi("/api/deposits/intent/cancel", "POST", { intentId: state.intent.intentId }); } catch (_) {}
    }
    state.token = null;
    state.user = null;
    state.intent = null;
    $("authCard").hidden = false;
    $("workbench").hidden = true;
    $("logoutButton").hidden = true;
    $("memberName").textContent = "Oturum açılmadı";
    $("memberSub").textContent = "Önce hesabınıza giriş yapın.";
    $("memberBalance").textContent = "—";
    $("transactionRows").replaceChildren();
    $("assigned").hidden = true;
    $("cancelIntent").hidden = true;
    setMessage("accountMessage", "Üye oturumu kapatıldı.");
    setMessage("depositMessage", "");
  });

  $("depositCurrency").addEventListener("change", renderDepositNetworks);
  $("depositForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.token) return;
    const form = event.currentTarget;
    setBusy(form, true);
    setMessage("depositMessage", "Gerçek yatırım yönlendirme API’si çağrılıyor…");
    try {
      const result = await callApi("/api/deposits/prepare", "POST", {
        amount: Number($("depositAmount").value),
        currency: $("depositCurrency").value,
        network: $("depositNetwork").value,
        companyName: $("depositCompany").value,
        requestKey: randomKey("MEMBER-")
      });
      state.intent = result;
      $("walletLabel").textContent = result.label || result.walletId || "Atanan cüzdan";
      $("walletMethod").textContent = networkLabel(result.network) + " · " + formatAmount(result.amount, result.currency);
      $("walletAddress").textContent = result.address || "Adres API yanıtında yok";
      $("walletHolder").textContent = result.accountHolder || "—";
      $("walletBank").textContent = result.bankName || "—";
      $("holderRow").hidden = !result.accountHolder;
      $("bankRow").hidden = !result.bankName;
      $("intentId").textContent = result.intentId || "—";
      $("txHashLabel").firstChild.textContent = result.requireTxId ? "Zorunlu transfer TX Hash" : "Transfer TX Hash (isteğe bağlı)";
      $("depositTxHash").required = !!result.requireTxId;
      $("depositTxHash").value = "";
      $("assigned").hidden = false;
      $("cancelIntent").hidden = false;
      ["depositCurrency", "depositNetwork", "depositAmount", "depositCompany", "prepareDeposit"].forEach((id) => { $(id).disabled = true; });
      setMessage("depositMessage", "Cüzdan atandı. Ağ / tutar / adres bilgilerini kontrol edip gerçek yatırım talebini ikinci adımda gönderin.", "success");
    } catch (error) {
      setMessage("depositMessage", errorText(error), "error");
    } finally {
      setBusy(form, false);
      if (state.intent) {
        ["depositCurrency", "depositNetwork", "depositAmount", "depositCompany", "prepareDeposit"]
          .forEach((id) => { $(id).disabled = true; });
        $("cancelIntent").disabled = false;
      }
    }
  });

  function resetIntent() {
    state.intent = null;
    $("assigned").hidden = true;
    $("cancelIntent").hidden = true;
    $("cancelIntent").disabled = false;
    ["depositCurrency", "depositNetwork", "depositAmount", "depositCompany", "prepareDeposit"].forEach((id) => { $(id).disabled = false; });
  }

  $("cancelIntent").addEventListener("click", async () => {
    if (!state.intent) return;
    $("cancelIntent").disabled = true;
    try {
      await callApi("/api/deposits/intent/cancel", "POST", { intentId: state.intent.intentId });
      resetIntent();
      setMessage("depositMessage", "Yönlendirme oturumu iptal edildi.", "success");
    } catch (error) {
      $("cancelIntent").disabled = false;
      setMessage("depositMessage", errorText(error), "error");
    }
  });

  $("depositSubmit").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.intent) return;
    const form = event.currentTarget;
    setBusy(form, true);
    setMessage("depositMessage", "Yatırım talebi gerçek API’ye gönderiliyor…");
    try {
      const tx = state.intent;
      const result = await callApi("/api/deposits", "POST", {
        intentId: tx.intentId,
        amount: Number(tx.amount),
        currency: tx.currency,
        network: tx.network,
        txHash: $("depositTxHash").value.trim(),
        requestKey: randomKey("MEMBER-")
      });
      const id = result.transaction && result.transaction.id;
      resetIntent();
      $("depositForm").reset();
      if (state.depositOptions && state.depositOptions.accountCurrency) $("depositCurrency").value = state.depositOptions.accountCurrency;
      renderDepositNetworks();
      setMessage("depositMessage", "Yatırım talebi gönderildi. İşlem ID: " + (id || "—") + " · Owner yatırım kuyruğunda görünmelidir.", "success");
      await loadMemberData();
    } catch (error) {
      setMessage("depositMessage", errorText(error), "error");
    } finally {
      setBusy(form, false);
    }
  });

  $("withdrawForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.token) return;
    const form = event.currentTarget;
    setBusy(form, true);
    setMessage("withdrawMessage", "Çekim API’si gerçek bakiye ve adres kurallarını denetliyor…");
    try {
      const result = await callApi("/api/withdrawals", "POST", {
        amount: Number($("withdrawAmount").value),
        network: $("withdrawNetwork").value,
        address: $("withdrawAddress").value.trim(),
        companyName: $("withdrawCompany").value,
        requestKey: randomKey("MEMBER-")
      });
      const id = result.transaction && result.transaction.id;
      setMessage("withdrawMessage", "Çekim talebi gönderildi. İşlem ID: " + (id || "—") + " · Owner çekim kuyruğunda görünmelidir.", "success");
      $("withdrawForm").reset();
      renderWithdrawalNetworks();
      await loadMemberData();
    } catch (error) {
      setMessage("withdrawMessage", errorText(error), "error");
    } finally {
      setBusy(form, false);
    }
  });

  $("refreshTransactions").addEventListener("click", loadTransactions);

  const panelRootUrl = new URL("/", API_BASE_URL).toString();
  if ($("panelHomeLink")) $("panelHomeLink").href = panelRootUrl;
  if ($("panelRootLink")) $("panelRootLink").href = panelRootUrl;
  if ($("ownerSettingsLink")) $("ownerSettingsLink").href = new URL("/owner/integrations.html", API_BASE_URL).toString();
  $("apiHost").textContent = API_BASE_URL;
  callApi("/api/health", "GET", undefined, null)
    .then((result) => {
      $("apiHealth").textContent = "API çalışıyor · sürüm " + (result.version || "—");
    })
    .catch((error) => {
      $("apiHealth").textContent = "API bağlantısı kurulamadı · " + errorText(error);
    });
  setMode("login");
})();


