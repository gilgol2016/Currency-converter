const isDebugMode = false; // Set to false for production
const CACHE_STORAGE_KEY = "currencyRatesCache";
const THEME_STORAGE_KEY = "themePreference";
const CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const FETCH_TIMEOUT_MS = 5000;
const MAX_COMMISSION_PERCENT = 50;
const MIN_TARGET_ROWS = 1;
const MAX_TARGET_ROWS = 5;
const MAX_RECENTS = 4;

const MAJOR_CURRENCIES = ["USD", "EUR", "GBP", "JPY", "CHF", "ILS"];

const SYNC_PREFERENCE_KEYS = [
  "selectBaseCurrency",
  "targetCurrencies",
  "recentCurrencies",
  "commissionCheckboxChecked",
  "commissionAmount",
  "themePreference",
  "trendPeriod"
];

const LEGACY_LOCAL_PREFERENCE_KEYS = [
  "selectBaseCurrency",
  "selectCurrency1",
  "selectCurrency2",
  "selectCurrency3",
  "commissionCheckboxChecked",
  "commissionAmount",
  "themePreference"
];

const CONVERTER_SYNC_KEYS = [
  "selectBaseCurrency",
  "targetCurrencies",
  "commissionCheckboxChecked",
  "commissionAmount",
  "trendPeriod"
];

// Flag assets available locally under images/flags/<CODE>.gif
const FLAG_CODES = new Set([
  "AUD", "BGN", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "EUR", "GBP", "HKD",
  "HUF", "IDR", "ILS", "INR", "ISK", "JPY", "KRW", "MXN", "MYR", "NOK", "NZD",
  "PHP", "PLN", "RON", "RUB", "SEK", "SGD", "THB", "TRY", "USD", "ZAR"
]);

// Ordered with multi-character prefixes before single-character symbols
const SYMBOL_TO_CURRENCY = [
  ["US$", "USD"], ["USD$", "USD"], ["CA$", "CAD"], ["CAD$", "CAD"], ["C$", "CAD"],
  ["AU$", "AUD"], ["AUD$", "AUD"], ["A$", "AUD"], ["NZ$", "NZD"], ["NZD$", "NZD"],
  ["HK$", "HKD"], ["HKD$", "HKD"], ["SG$", "SGD"], ["S$", "SGD"], ["MX$", "MXN"],
  ["NT$", "TWD"], ["R$", "BRL"], ["CN¥", "CNY"], ["JP¥", "JPY"], ["zł", "PLN"],
  ["Kč", "CZK"], ["RM", "MYR"], ["Rp", "IDR"], ["Ft", "HUF"],
  ["€", "EUR"], ["£", "GBP"], ["₪", "ILS"], ["₹", "INR"], ["₩", "KRW"],
  ["₽", "RUB"], ["₺", "TRY"], ["₱", "PHP"], ["฿", "THB"], ["₫", "VND"],
  ["₴", "UAH"], ["₦", "NGN"], ["¥", "JPY"], ["$", "USD"]
];

const CURRENCY_ALIASES = {
  NIS: "ILS",
  RMB: "CNY"
};

// Hardcoded offline fallback rates vs USD (1.0)
const defaultRates = {
  USD: 1.0,
  AUD: 1.5035,
  BRL: 5.6019,
  CAD: 1.4238,
  CHF: 0.83571,
  CNY: 6.6512,
  CZK: 22.316,
  DKK: 6.8247,
  EUR: 0.91286,
  GBP: 0.76179,
  HKD: 7.8369,
  HUF: 338.11,
  IDR: 18336,
  ILS: 3.3116,
  INR: 92.74,
  ISK: 125.21,
  JPY: 159.54,
  KRW: 1335.25,
  MXN: 19.5964,
  MYR: 4.121,
  NOK: 9.7721,
  NZD: 1.8268,
  PHP: 63.716,
  PLN: 4.0827,
  RON: 4.8793,
  RUB: 82.21,
  SEK: 10.2384,
  SGD: 1.2899,
  THB: 33.924,
  TRY: 50.761,
  ZAR: 17.3612
};

const currencyNameFormatter = typeof Intl.DisplayNames === "function"
  ? new Intl.DisplayNames([navigator.language], { type: "currency" })
  : null;

const currencyNameCache = new Map();

let currencyRates = { ...defaultRates };
let currencyRates7d = null;
let date7d = null;
let currencyRates30d = null;
let date30d = null;
let trendPeriod = "7d";

let baseCurrency = "USD";
let targetCurrencies = ["ILS", "EUR", "GBP"];
let recentCurrencies = [];
let pendingDetectedCurrency = null;

// Active searchable dropdown state
let activeDropdownSlot = null; // "base" | number (0..4)
let activeTriggerEl = null;
let highlightedOptionIndex = -1;
let draggedRowIndex = null;

function log(message) {
  if (isDebugMode) console.log(message);
}

function warn(message) {
  if (isDebugMode) console.warn(message);
}

function logError(message) {
  if (isDebugMode) console.error(message);
}

function getStorageArea() {
  return chrome.storage?.sync || chrome.storage?.local;
}

function setStatus(message, level = "info") {
  const updatedInfo = document.getElementById("updatedInfo");
  if (!updatedInfo) return;
  updatedInfo.textContent = message;
  updatedInfo.className = "statusText status-visible";
  if (level === "warning") updatedInfo.classList.add("status-warning");
  if (level === "error") updatedInfo.classList.add("status-error");
}

function formatDisplayDate(dateStr) {
  if (typeof dateStr !== "string") return "";
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
  }
  return dateStr;
}

function getCurrencyDisplayName(code) {
  if (!code) return "";
  if (currencyNameCache.has(code)) return currencyNameCache.get(code);

  let resolved = code;
  if (currencyNameFormatter) {
    try {
      const name = currencyNameFormatter.of(code);
      if (name && name !== code) resolved = name;
    } catch {
      // Non-ISO codes fall back to the code itself
    }
  }
  currencyNameCache.set(code, resolved);
  return resolved;
}

function replaceCurrencyRates(newRates) {
  const sanitized = { USD: 1.0 };
  for (const [code, rate] of Object.entries(newRates)) {
    if (typeof code === "string" && Number.isFinite(rate) && rate > 0) {
      sanitized[code] = rate;
    }
  }
  sanitized.USD = 1.0;
  currencyRates = sanitized;
}

function applyFlagToSlot(flagImageEl, flagBadgeEl, code) {
  if (!flagImageEl || !flagBadgeEl) return;
  if (FLAG_CODES.has(code)) {
    flagImageEl.src = `./images/flags/${code}.gif`;
    flagImageEl.classList.remove("is-hidden");
    flagBadgeEl.classList.add("is-hidden");
  } else {
    flagImageEl.removeAttribute("src");
    flagImageEl.classList.add("is-hidden");
    flagBadgeEl.textContent = code;
    flagBadgeEl.classList.remove("is-hidden");
  }
}

function parseFlexibleNumber(rawText) {
  if (typeof rawText !== "string") return null;
  let cleaned = rawText.replace(/[\s\u00A0']/g, "").trim();
  if (!cleaned) return null;

  const match = cleaned.match(/^-?[\d.,]+$/);
  if (!match) return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    const commaParts = cleaned.split(",");
    const decimals = commaParts[commaParts.length - 1];
    if (commaParts.length === 2 && decimals.length !== 3) {
      cleaned = cleaned.replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (lastDot !== -1) {
    const dotParts = cleaned.split(".");
    if (dotParts.length > 2) {
      const decimals = dotParts[dotParts.length - 1];
      if (decimals.length !== 3) {
        cleaned = `${dotParts.slice(0, -1).join("")}.${decimals}`;
      } else {
        cleaned = cleaned.replace(/\./g, "");
      }
    }
  }

  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

function tokenizeMathExpression(expr) {
  const tokens = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ("+-*/()".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (/\d/.test(ch) || ch === ".") {
      let j = i;
      while (j < expr.length && /[\d.,]/.test(expr[j])) j++;
      const rawNum = expr.slice(i, j);
      const parsed = parseFlexibleNumber(rawNum);
      if (parsed === null) return null;
      tokens.push({ type: "num", value: parsed });
      i = j;
      continue;
    }
    return null;
  }

  return tokens;
}

// CSP-safe arithmetic parser supporting +, -, *, /, unary +/-, and parentheses
function evaluateMathExpression(rawText) {
  if (typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (!/[+\-*/()]/.test(trimmed)) {
    return parseFlexibleNumber(trimmed);
  }

  const tokens = tokenizeMathExpression(trimmed);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;

  function parseExpression() {
    let left = parseTerm();
    if (left === null) return null;

    while (pos < tokens.length && (tokens[pos].value === "+" || tokens[pos].value === "-")) {
      const op = tokens[pos++].value;
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseFactor();
    if (left === null) return null;

    while (pos < tokens.length && (tokens[pos].value === "*" || tokens[pos].value === "/")) {
      const op = tokens[pos++].value;
      const right = parseFactor();
      if (right === null) return null;
      if (op === "/") {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseFactor() {
    if (pos >= tokens.length) return null;
    const token = tokens[pos];

    if (token.type === "op" && (token.value === "+" || token.value === "-")) {
      pos++;
      const operand = parseFactor();
      if (operand === null) return null;
      return token.value === "-" ? -operand : operand;
    }

    if (token.type === "op" && token.value === "(") {
      pos++;
      const inner = parseExpression();
      if (inner === null || pos >= tokens.length || tokens[pos].value !== ")") return null;
      pos++;
      return inner;
    }

    if (token.type === "num") {
      pos++;
      return token.value;
    }

    return null;
  }

  const result = parseExpression();
  if (result === null || pos !== tokens.length || !Number.isFinite(result) || result < 0) {
    return null;
  }
  return result;
}

function hasMathOperators(text) {
  return typeof text === "string" && /[+\-*/()]/.test(text.trim());
}

function formatInputNumber(value, { minDecimals = 2 } = {}) {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "0";

  const absVal = Math.abs(value);
  const options = absVal < 0.01
    ? { maximumSignificantDigits: 4 }
    : absVal >= 1000
      ? { minimumFractionDigits: minDecimals, maximumFractionDigits: 2 }
      : { minimumFractionDigits: minDecimals, maximumFractionDigits: 4 };

  return new Intl.NumberFormat("en-US", options).format(value);
}

function formatRateValue(value) {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "0";
  const absVal = Math.abs(value);
  const options = absVal < 0.01
    ? { maximumSignificantDigits: 4 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 4 };
  return new Intl.NumberFormat("en-US", options).format(value);
}

function formatRawEditableNumber(value) {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "0";
  const absVal = Math.abs(value);
  if (absVal < 0.01) {
    return Number(value.toPrecision(4)).toString();
  }
  return Number(value.toFixed(4)).toString();
}

function setCalculatedInputValue(inputEl, numericValue, formatOptions) {
  if (!inputEl) return;
  inputEl.dataset.rawValue = formatRawEditableNumber(numericValue);
  inputEl.value = formatInputNumber(numericValue, formatOptions);
}

function parseCommissionValue() {
  const input = document.getElementById("commissionAmount");
  const parsed = Number.parseFloat(input.value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(MAX_COMMISSION_PERCENT, parsed);
}

function getActiveCommissionPercent() {
  const checkbox = document.getElementById("commissionCheckbox");
  if (!checkbox.checked) return 0;
  return parseCommissionValue();
}

function getCommissionFactor() {
  return 1 + getActiveCommissionPercent() / 100;
}

function syncCommissionUI() {
  const checkbox = document.getElementById("commissionCheckbox");
  const input = document.getElementById("commissionAmount");
  const slider = document.getElementById("commissionSlider");
  const numericVal = parseCommissionValue();

  input.disabled = !checkbox.checked;
  slider.value = Math.min(10, numericVal);

  document.querySelectorAll(".presetChip").forEach(chip => {
    const preset = Number.parseFloat(chip.dataset.preset);
    const isActive = checkbox.checked && Math.abs(numericVal - preset) < 0.001;
    chip.classList.toggle("is-active", isActive);
  });
}

function updateBaseRowUI() {
  const trigger = document.getElementById("selectBaseCurrency");
  const codeSpan = trigger?.querySelector(".currencyTriggerCode");
  if (codeSpan) codeSpan.textContent = baseCurrency;

  applyFlagToSlot(
    document.getElementById("flagImage"),
    document.getElementById("flagBadge"),
    baseCurrency
  );

  const baseNameEl = document.getElementById("baseCurrencyName");
  if (baseNameEl) baseNameEl.textContent = getCurrencyDisplayName(baseCurrency);
}

function updateTargetRowMeta(index) {
  const rowEl = document.querySelector(`.targetCard[data-row-index="${index}"]`);
  if (!rowEl) return;

  const targetCode = targetCurrencies[index];
  const baseRate = currencyRates[baseCurrency];
  const targetRate = currencyRates[targetCode];

  const unitEl = rowEl.querySelector(".unitRateText");
  const trendEl = rowEl.querySelector(".trendBadge");

  if (!baseRate || !targetRate) {
    if (unitEl) unitEl.textContent = "";
    if (trendEl) trendEl.classList.add("is-hidden");
    return;
  }

  const commissionPercent = getActiveCommissionPercent();
  const commissionFactor = 1 + commissionPercent / 100;
  const rawUnit = targetRate / baseRate;
  const effectiveUnit = rawUnit * commissionFactor;

  if (unitEl) {
    unitEl.textContent = commissionPercent > 0
      ? `1 ${baseCurrency} = ${formatRateValue(rawUnit)} ${targetCode} · ${formatRateValue(effectiveUnit)} incl. +${commissionPercent}% fee`
      : `1 ${baseCurrency} = ${formatRateValue(rawUnit)} ${targetCode}`;
  }

  if (trendEl) {
    const is30d = trendPeriod === "30d";
    const pastRates = is30d ? currencyRates30d : currencyRates7d;
    const pastDate = is30d ? date30d : date7d;
    const periodLabel = is30d ? "30d" : "7d";
    const nextLabel = is30d ? "7d" : "30d";
    const pastBase = pastRates?.[baseCurrency];
    const pastTarget = pastRates?.[targetCode];

    if (pastBase && pastTarget) {
      const pastCross = pastTarget / pastBase;
      // Measure the target currency's value change against the base currency (1 target in base)
      const pctChange = ((pastCross / rawUnit) - 1) * 100;
      const absPct = Math.abs(pctChange);
      const decimals = absPct >= 0.005 && absPct < 0.1 ? 2 : 1;

      trendEl.classList.remove("is-hidden", "trend-up", "trend-down");

      if (pctChange > 0.005) {
        trendEl.textContent = `▲ +${pctChange.toFixed(decimals)}% (${periodLabel})`;
        trendEl.classList.add("trend-up");
      } else if (pctChange < -0.005) {
        trendEl.textContent = `▼ ${pctChange.toFixed(decimals)}% (${periodLabel})`;
        trendEl.classList.add("trend-down");
      } else {
        trendEl.textContent = `0.0% (${periodLabel})`;
      }

      const sign = pctChange > 0 ? "+" : "";
      const dateNote = pastDate ? ` vs ${formatDisplayDate(pastDate)}` : "";
      const dayText = is30d ? "30-day" : "7-day";
      trendEl.title = `${targetCode} value vs ${baseCurrency} (${dayText}${dateNote}): ${sign}${pctChange.toFixed(2)}% (1 ${baseCurrency} was ${formatRateValue(pastCross)} ${targetCode}) · Click to switch to ${nextLabel}`;
      trendEl.setAttribute("aria-label", `${targetCode} ${dayText} value change ${sign}${pctChange.toFixed(decimals)} percent. Switch to ${nextLabel}`);
    } else {
      trendEl.classList.add("is-hidden");
    }
  }
}

function updateAllMetaRows() {
  updateBaseRowUI();
  for (let i = 0; i < targetCurrencies.length; i++) {
    updateTargetRowMeta(i);
  }
}

function updateAddButtonState() {
  const addBtn = document.getElementById("addCurrencyButton");
  if (!addBtn) return;
  addBtn.classList.toggle("is-hidden", targetCurrencies.length >= MAX_TARGET_ROWS);
}

function renderTargetRows() {
  const container = document.getElementById("targetsList");
  if (!container) return;

  container.innerHTML = "";
  const canRemove = targetCurrencies.length > MIN_TARGET_ROWS;

  targetCurrencies.forEach((code, index) => {
    const card = document.createElement("div");
    card.className = "card targetCard";
    card.dataset.rowIndex = String(index);

    const rowMain = document.createElement("div");
    rowMain.className = "currencyRowMain";

    if (canRemove) {
      const dragHandle = document.createElement("span");
      dragHandle.className = "dragHandle";
      dragHandle.title = "Drag to reorder";
      dragHandle.setAttribute("aria-hidden", "true");
      dragHandle.innerHTML = `
        <svg viewBox="0 0 16 16" class="iconSvgSmall" aria-hidden="true">
          <circle cx="5.5" cy="3.5" r="1.2" fill="currentColor" />
          <circle cx="10.5" cy="3.5" r="1.2" fill="currentColor" />
          <circle cx="5.5" cy="8" r="1.2" fill="currentColor" />
          <circle cx="10.5" cy="8" r="1.2" fill="currentColor" />
          <circle cx="5.5" cy="12.5" r="1.2" fill="currentColor" />
          <circle cx="10.5" cy="12.5" r="1.2" fill="currentColor" />
        </svg>`;
      dragHandle.addEventListener("pointerdown", () => {
        card.draggable = true;
      });
      dragHandle.addEventListener("pointerup", () => {
        card.draggable = false;
      });
      rowMain.appendChild(dragHandle);

      attachRowDragHandlers(card, index);
    }

    const swapBtn = document.createElement("button");
    swapBtn.type = "button";
    swapBtn.className = "swapButton";
    swapBtn.title = "Swap with base currency";
    swapBtn.setAttribute("aria-label", `Swap ${code} with base currency`);
    swapBtn.innerHTML = `
      <svg viewBox="0 0 24 24" class="iconSvgSmall" aria-hidden="true">
        <path d="M7 16V4m0 0-3 3m3-3 3 3M17 8v12m0 0 3-3m-3 3-3-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>`;
    swapBtn.addEventListener("click", () => swapWithBase(index));

    const identity = document.createElement("div");
    identity.className = "currencyIdentity";

    const flagSlot = document.createElement("div");
    flagSlot.className = "flagSlot";
    const flagImg = document.createElement("img");
    flagImg.className = "flagImage";
    flagImg.alt = "";
    const flagBadge = document.createElement("span");
    flagBadge.className = "flagBadge is-hidden";
    flagBadge.setAttribute("aria-hidden", "true");
    applyFlagToSlot(flagImg, flagBadge, code);
    flagSlot.append(flagImg, flagBadge);

    const selectGroup = document.createElement("div");
    selectGroup.className = "selectGroup";

    const triggerBtn = document.createElement("button");
    triggerBtn.type = "button";
    triggerBtn.className = "currencyTrigger";
    triggerBtn.setAttribute("aria-haspopup", "listbox");
    triggerBtn.setAttribute("aria-expanded", "false");
    triggerBtn.setAttribute("aria-label", `Select target currency ${index + 1}`);
    triggerBtn.innerHTML = `
      <span class="currencyTriggerCode">${code}</span>
      <svg viewBox="0 0 20 20" class="chevronSvg" aria-hidden="true">
        <path d="M6 8l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>`;
    triggerBtn.addEventListener("click", () => openCurrencyDropdown(index, triggerBtn));

    const nameSpan = document.createElement("span");
    nameSpan.className = "currencySubtext";
    nameSpan.textContent = getCurrencyDisplayName(code);

    selectGroup.append(triggerBtn, nameSpan);
    identity.append(flagSlot, selectGroup);

    const amountGroup = document.createElement("div");
    amountGroup.className = "amountInputGroup";

    const inputEl = document.createElement("input");
    inputEl.type = "text";
    inputEl.inputMode = "decimal";
    inputEl.id = `currencyConverted-${index}`;
    inputEl.className = "amountInput";
    inputEl.placeholder = "0";
    inputEl.setAttribute("aria-label", `Converted amount in ${code}`);

    inputEl.addEventListener("input", () => {
      hideSelectionHint();
      calculateFromTarget(index);
    });
    attachEditableFieldHandlers(inputEl, {
      onCommit: () => {
        const val = evaluateMathExpression(inputEl.value);
        if (val !== null) {
          inputEl.dataset.rawValue = formatRawEditableNumber(val);
          inputEl.value = formatInputNumber(val);
          calculateFromTarget(index);
        } else if (inputEl.dataset.rawValue !== undefined) {
          const prev = Number.parseFloat(inputEl.dataset.rawValue);
          if (Number.isFinite(prev)) inputEl.value = formatInputNumber(prev);
        }
      }
    });

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "copyButton";
    copyBtn.title = "Copy converted amount";
    copyBtn.setAttribute("aria-label", `Copy amount in ${code}`);
    copyBtn.innerHTML = `
      <svg viewBox="0 0 24 24" class="iconSvgSmall" aria-hidden="true">
        <rect x="9" y="9" width="13" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" fill="none" stroke="currentColor" stroke-width="2" />
      </svg>`;
    copyBtn.addEventListener("click", () => handleCopyInput(inputEl, copyBtn));

    amountGroup.append(inputEl, copyBtn);

    if (canRemove) {
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "removeRowButton";
      removeBtn.title = "Remove currency row";
      removeBtn.setAttribute("aria-label", `Remove ${code} row`);
      removeBtn.innerHTML = `
        <svg viewBox="0 0 24 24" class="iconSvgSmall" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>`;
      removeBtn.addEventListener("click", () => removeTargetRow(index));
      amountGroup.appendChild(removeBtn);
    }

    rowMain.append(swapBtn, identity, amountGroup);

    const metaRow = document.createElement("div");
    metaRow.className = "targetMetaRow";
    const unitSpan = document.createElement("span");
    unitSpan.className = "unitRateText";
    const trendBtn = document.createElement("button");
    trendBtn.type = "button";
    trendBtn.className = "trendBadge is-hidden";
    trendBtn.addEventListener("click", toggleTrendPeriod);
    metaRow.append(unitSpan, trendBtn);

    card.append(rowMain, metaRow);
    container.appendChild(card);
  });

  updateAddButtonState();
  updateAllMetaRows();
}

function clearTargetInputs() {
  for (let i = 0; i < targetCurrencies.length; i++) {
    const el = document.getElementById(`currencyConverted-${i}`);
    if (!el) continue;
    el.value = "";
    delete el.dataset.rawValue;
  }
}

function calculateFromBase(options = {}) {
  const { preserveActiveInput = false } = options;
  updateAllMetaRows();

  const amountEl = document.getElementById("amount");
  const rawText = amountEl.value.trim();
  if (rawText === "") {
    delete amountEl.dataset.rawValue;
    clearTargetInputs();
    return;
  }

  const evaluated = evaluateMathExpression(rawText);
  if (evaluated === null) return;

  amountEl.dataset.rawValue = formatRawEditableNumber(evaluated);
  if (!preserveActiveInput && document.activeElement !== amountEl) {
    amountEl.value = formatInputNumber(evaluated, { minDecimals: 0 });
  }

  const baseRate = currencyRates[baseCurrency];
  if (!baseRate) return;

  const commissionFactor = getCommissionFactor();

  for (let i = 0; i < targetCurrencies.length; i++) {
    const targetCode = targetCurrencies[i];
    const targetRate = currencyRates[targetCode];
    const outputEl = document.getElementById(`currencyConverted-${i}`);
    if (!outputEl) continue;

    if (!targetCode || !targetRate) {
      outputEl.value = "";
      delete outputEl.dataset.rawValue;
      continue;
    }

    const converted = commissionFactor * (targetRate / baseRate) * evaluated;
    setCalculatedInputValue(outputEl, converted);
  }
}

function calculateFromTarget(targetIndex) {
  updateAllMetaRows();

  const sourceEl = document.getElementById(`currencyConverted-${targetIndex}`);
  const amountEl = document.getElementById("amount");
  if (!sourceEl || !amountEl) return;

  const rawText = sourceEl.value.trim();
  if (rawText === "") {
    delete sourceEl.dataset.rawValue;
    amountEl.value = "";
    delete amountEl.dataset.rawValue;
    for (let i = 0; i < targetCurrencies.length; i++) {
      if (i !== targetIndex) {
        const otherEl = document.getElementById(`currencyConverted-${i}`);
        if (otherEl) {
          otherEl.value = "";
          delete otherEl.dataset.rawValue;
        }
      }
    }
    return;
  }

  const targetAmount = evaluateMathExpression(rawText);
  if (targetAmount === null) return;

  const sourceCode = targetCurrencies[targetIndex];
  const baseRate = currencyRates[baseCurrency];
  const sourceRate = currencyRates[sourceCode];
  if (!baseRate || !sourceRate) return;

  const commissionFactor = getCommissionFactor();
  const baseAmount = targetAmount / (commissionFactor * (sourceRate / baseRate));

  sourceEl.dataset.rawValue = formatRawEditableNumber(targetAmount);
  setCalculatedInputValue(amountEl, baseAmount, { minDecimals: 0 });

  for (let i = 0; i < targetCurrencies.length; i++) {
    if (i === targetIndex) continue;
    const targetCode = targetCurrencies[i];
    const targetRate = currencyRates[targetCode];
    const outputEl = document.getElementById(`currencyConverted-${i}`);
    if (!outputEl) continue;

    if (!targetCode || !targetRate) {
      outputEl.value = "";
      delete outputEl.dataset.rawValue;
      continue;
    }

    const converted = commissionFactor * (targetRate / baseRate) * baseAmount;
    setCalculatedInputValue(outputEl, converted);
  }
}

async function savePreference(key, value) {
  try {
    await getStorageArea().set({ [key]: value });
    log(`${key} saved to sync storage.`);
  } catch (err) {
    logError(`Failed to save ${key}: ${err.message}`);
  }
}

function recordRecentCurrency(code) {
  if (!code) return;
  recentCurrencies = [code, ...recentCurrencies.filter(c => c !== code)].slice(0, MAX_RECENTS);
  savePreference("recentCurrencies", recentCurrencies);
}

function getUTCDateOffset(daysOffset = 0) {
  const date = new Date(Date.now() + daysOffset * 86400000);
  return date.toISOString().split("T")[0];
}

function parseFrankfurterV2(data) {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("Invalid Frankfurter v2 response");
  }
  const rates = { USD: 1.0 };
  let latestDate = "";

  for (const item of data) {
    if (item && typeof item.quote === "string" && Number.isFinite(item.rate) && item.rate > 0) {
      rates[item.quote] = item.rate;
      if (typeof item.date === "string" && item.date > latestDate) {
        latestDate = item.date;
      }
    }
  }

  if (Object.keys(rates).length <= 1) {
    throw new Error("No valid rates in Frankfurter v2 response");
  }

  return { rates, date: latestDate || getUTCDateOffset(0) };
}

function parseOpenErApi(data) {
  if (!data || typeof data.rates !== "object" || data.rates === null) {
    throw new Error("Invalid open.er-api response");
  }
  const parsedDate = data.time_last_update_utc ? new Date(data.time_last_update_utc) : new Date();
  const date = Number.isNaN(parsedDate.getTime())
    ? getUTCDateOffset(0)
    : parsedDate.toISOString().split("T")[0];

  return { rates: { ...data.rates, USD: 1.0 }, date };
}

async function fetchJsonWithTimeout(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function sanitizeConfiguredCurrencies() {
  const available = Object.keys(currencyRates).sort();
  if (!available.length) return;

  if (!currencyRates[baseCurrency]) {
    baseCurrency = currencyRates.USD ? "USD" : available[0];
  }

  let changed = false;
  targetCurrencies = targetCurrencies.map(code => {
    if (currencyRates[code]) return code;
    changed = true;
    const fallback = available.find(c => c !== baseCurrency && !targetCurrencies.includes(c));
    return fallback || available[0];
  });

  if (changed) {
    renderTargetRows();
  }
}

async function applyRates(
  rates,
  statusMessage,
  { level = "info", rates7d = null, date7dVal = null, rates30d = null, date30dVal = null } = {}
) {
  replaceCurrencyRates(rates);
  currencyRates7d = rates7d || null;
  date7d = date7dVal || null;
  currencyRates30d = rates30d || null;
  date30d = date30dVal || null;

  if (pendingDetectedCurrency && currencyRates[pendingDetectedCurrency]) {
    if (baseCurrency !== pendingDetectedCurrency) {
      baseCurrency = pendingDetectedCurrency;
      savePreference("selectBaseCurrency", baseCurrency);
    }
  }

  sanitizeConfiguredCurrencies();
  updateAllMetaRows();
  setStatus(statusMessage, level);
  calculateFromBase({ preserveActiveInput: true });
}

async function fetchCurrencyRates({ forceRefresh = false } = {}) {
  const refreshBtn = document.getElementById("refreshButton");
  if (refreshBtn) refreshBtn.classList.add("is-spinning");
  setStatus("Loading currency rates...");

  let cachedData = null;
  try {
    const stored = await chrome.storage.local.get(CACHE_STORAGE_KEY);
    cachedData = stored[CACHE_STORAGE_KEY] || null;
  } catch (err) {
    warn(`Failed to read rate cache: ${err.message}`);
  }

  try {
    const target7dDate = getUTCDateOffset(-7);
    const target30dDate = getUTCDateOffset(-30);
    const frankfurterLatestUrl = "https://api.frankfurter.dev/v2/rates?base=USD";
    const frankfurter7dUrl = `https://api.frankfurter.dev/v2/rates?base=USD&date=${target7dDate}`;
    const frankfurter30dUrl = `https://api.frankfurter.dev/v2/rates?base=USD&date=${target30dDate}`;

    const now = Date.now();
    if (
      !forceRefresh &&
      cachedData &&
      cachedData.rates &&
      typeof cachedData.fetchedAt === "number" &&
      now - cachedData.fetchedAt < CACHE_TTL_MS
    ) {
      await applyRates(
        cachedData.rates,
        `Rates from cache (${formatDisplayDate(cachedData.date)})`,
        {
          rates7d: cachedData.rates7d || null,
          date7dVal: cachedData.date7d || null,
          rates30d: cachedData.rates30d || null,
          date30dVal: cachedData.date30d || null
        }
      );

      // Backfill 7-day or 30-day baseline if an older cache entry lacked historical data
      if (!cachedData.rates7d || !cachedData.rates30d) {
        try {
          const [res7d, res30d] = await Promise.allSettled([
            !cachedData.rates7d ? fetchJsonWithTimeout(frankfurter7dUrl) : Promise.resolve(null),
            !cachedData.rates30d ? fetchJsonWithTimeout(frankfurter30dUrl) : Promise.resolve(null)
          ]);

          const parsed7d = res7d.status === "fulfilled" && res7d.value
            ? parseFrankfurterV2(res7d.value)
            : null;
          const parsed30d = res30d.status === "fulfilled" && res30d.value
            ? parseFrankfurterV2(res30d.value)
            : null;

          if (parsed7d) {
            currencyRates7d = parsed7d.rates;
            date7d = parsed7d.date;
          }
          if (parsed30d) {
            currencyRates30d = parsed30d.rates;
            date30d = parsed30d.date;
          }

          if (parsed7d || parsed30d) {
            updateAllMetaRows();
            await chrome.storage.local.set({
              [CACHE_STORAGE_KEY]: {
                ...cachedData,
                rates7d: currencyRates7d,
                date7d,
                rates30d: currencyRates30d,
                date30d
              }
            });
          }
        } catch (err) {
          warn(`Historical cache backfill failed: ${err.message}`);
        }
      }
      return;
    }

    // Fetch latest, 7-day, and 30-day baselines in parallel; history failure never blocks conversion
    const [latestRes, pastRes, past30dRes] = await Promise.allSettled([
      fetchJsonWithTimeout(frankfurterLatestUrl),
      fetchJsonWithTimeout(frankfurter7dUrl),
      fetchJsonWithTimeout(frankfurter30dUrl)
    ]);

    let parsed7d = null;
    if (pastRes.status === "fulfilled") {
      try {
        parsed7d = parseFrankfurterV2(pastRes.value);
      } catch (err) {
        warn(`7-day rate parse failed: ${err.message}`);
      }
    }

    let parsed30d = null;
    if (past30dRes.status === "fulfilled") {
      try {
        parsed30d = parseFrankfurterV2(past30dRes.value);
      } catch (err) {
        warn(`30-day rate parse failed: ${err.message}`);
      }
    }

    if (latestRes.status === "fulfilled") {
      try {
        const { rates, date } = parseFrankfurterV2(latestRes.value);
        const updatedCache = {
          rates,
          date,
          rates7d: parsed7d?.rates || null,
          date7d: parsed7d?.date || null,
          rates30d: parsed30d?.rates || null,
          date30d: parsed30d?.date || null,
          fetchedAt: Date.now()
        };
        try {
          await chrome.storage.local.set({ [CACHE_STORAGE_KEY]: updatedCache });
        } catch (err) {
          warn(`Failed to cache rates: ${err.message}`);
        }
        await applyRates(rates, `Rates updated (${formatDisplayDate(date)})`, {
          rates7d: updatedCache.rates7d,
          date7dVal: updatedCache.date7d,
          rates30d: updatedCache.rates30d,
          date30dVal: updatedCache.date30d
        });
        return;
      } catch (err) {
        warn(`Frankfurter v2 parse failed: ${err.message}`);
      }
    } else {
      warn(`Frankfurter v2 failed: ${latestRes.reason?.message || latestRes.reason}`);
    }

    // Fallback provider: open.er-api.com
    try {
      const erData = await fetchJsonWithTimeout("https://open.er-api.com/v6/latest/USD");
      const { rates, date } = parseOpenErApi(erData);
      const updatedCache = {
        rates,
        date,
        rates7d: parsed7d?.rates || null,
        date7d: parsed7d?.date || null,
        rates30d: parsed30d?.rates || null,
        date30d: parsed30d?.date || null,
        fetchedAt: Date.now()
      };
      try {
        await chrome.storage.local.set({ [CACHE_STORAGE_KEY]: updatedCache });
      } catch (err) {
        warn(`Failed to cache fallback rates: ${err.message}`);
      }
      await applyRates(rates, `Rates updated (${formatDisplayDate(date)})`, {
        rates7d: updatedCache.rates7d,
        date7dVal: updatedCache.date7d,
        rates30d: updatedCache.rates30d,
        date30dVal: updatedCache.date30d
      });
      return;
    } catch (err) {
      warn(`open.er-api failed: ${err.message}`);
    }

    logError("All APIs failed");

    if (cachedData && cachedData.rates) {
      await applyRates(
        cachedData.rates,
        `Offline: cached rates (${formatDisplayDate(cachedData.date)})`,
        {
          level: "warning",
          rates7d: cachedData.rates7d || null,
          date7dVal: cachedData.date7d || null,
          rates30d: cachedData.rates30d || null,
          date30dVal: cachedData.date30d || null
        }
      );
      return;
    }

    await applyRates(
      defaultRates,
      "Offline: default rates (may be outdated)",
      { level: "warning" }
    );
  } finally {
    if (refreshBtn) refreshBtn.classList.remove("is-spinning");
  }
}

function parseHighlightedSelection(selectionText, availableCodes) {
  if (typeof selectionText !== "string") return null;
  const trimmed = selectionText.trim();
  if (!trimmed || trimmed.length > 120) return null;

  const numberMatch = trimmed.match(/\d[\d \u00A0.,]*\d|\d/);
  if (!numberMatch) return null;

  const amount = parseFlexibleNumber(numberMatch[0]);
  if (amount === null) return null;

  let detectedCurrency = null;

  for (const [symbol, code] of SYMBOL_TO_CURRENCY) {
    if (trimmed.includes(symbol)) {
      detectedCurrency = code;
      break;
    }
  }

  if (!detectedCurrency) {
    const codeTokens = trimmed.match(/\b[A-Z]{3,4}\b/g) || [];
    for (const token of codeTokens) {
      const normalized = CURRENCY_ALIASES[token] || token;
      if (availableCodes.includes(normalized)) {
        detectedCurrency = normalized;
        break;
      }
    }
  }

  if (!detectedCurrency) {
    const adjacentMatch = trimmed.match(
      /(?:^|\s)([a-zA-Z]{3,4})\s*[\d.,]+|[\d.,]+\s*([a-zA-Z]{3,4})(?:\s|$)/
    );
    const candidate = (adjacentMatch?.[1] || adjacentMatch?.[2] || "").toUpperCase();
    const normalized = CURRENCY_ALIASES[candidate] || candidate;
    if (normalized && availableCodes.includes(normalized)) {
      detectedCurrency = normalized;
    }
  }

  return { amount, currency: detectedCurrency, snippet: trimmed };
}

function hideSelectionHint() {
  const hintEl = document.getElementById("selectionHint");
  if (hintEl) hintEl.classList.add("is-hidden");
}

async function detectPageSelection() {
  const amountEl = document.getElementById("amount");
  const hintEl = document.getElementById("selectionHint");

  let selectionText = "";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => window.getSelection()?.toString() || ""
      });
      selectionText = results?.[0]?.result || "";
    }
  } catch (err) {
    log(`Selection detection skipped: ${err.message}`);
  }

  const parsed = parseHighlightedSelection(selectionText, Object.keys(currencyRates));

  if (parsed) {
    pendingDetectedCurrency = parsed.currency;
    amountEl.value = formatRawEditableNumber(parsed.amount);
    amountEl.dataset.rawValue = amountEl.value;

    if (parsed.currency && currencyRates[parsed.currency]) {
      setSlotCurrency("base", parsed.currency, { recordRecent: false });
      document.getElementById("selectBaseCurrency")?.dispatchEvent(
        new CustomEvent("change", { detail: { currency: parsed.currency } })
      );
    } else {
      calculateFromBase({ preserveActiveInput: true });
    }

    if (hintEl) {
      hintEl.textContent = parsed.currency
        ? `From selection: ${parsed.amount} ${parsed.currency}`
        : `Amount from selection: ${parsed.amount}`;
      hintEl.classList.remove("is-hidden");
    }

    amountEl.focus();
    amountEl.select();
    return;
  }

  amountEl.value = "1";
  amountEl.dataset.rawValue = "1";
  hideSelectionHint();
  calculateFromBase({ preserveActiveInput: true });
  amountEl.focus();
  amountEl.select();
}

function setSlotCurrency(slot, code, { recordRecent = true } = {}) {
  if (slot === "base") {
    baseCurrency = code;
    updateBaseRowUI();
    savePreference("selectBaseCurrency", baseCurrency);
  } else {
    targetCurrencies[slot] = code;
    const rowEl = document.querySelector(`.targetCard[data-row-index="${slot}"]`);
    if (rowEl) {
      const codeSpan = rowEl.querySelector(".currencyTriggerCode");
      const nameSpan = rowEl.querySelector(".currencySubtext");
      const flagImg = rowEl.querySelector("img.flagImage");
      const flagBadge = rowEl.querySelector("span.flagBadge");
      const swapBtn = rowEl.querySelector(".swapButton");
      const inputEl = document.getElementById(`currencyConverted-${slot}`);
      const copyBtn = rowEl.querySelector(".copyButton");
      const removeBtn = rowEl.querySelector(".removeRowButton");

      if (codeSpan) codeSpan.textContent = code;
      if (nameSpan) nameSpan.textContent = getCurrencyDisplayName(code);
      applyFlagToSlot(flagImg, flagBadge, code);
      if (swapBtn) swapBtn.setAttribute("aria-label", `Swap ${code} with base currency`);
      if (inputEl) inputEl.setAttribute("aria-label", `Converted amount in ${code}`);
      if (copyBtn) copyBtn.setAttribute("aria-label", `Copy amount in ${code}`);
      if (removeBtn) removeBtn.setAttribute("aria-label", `Remove ${code} row`);
    }
    savePreference("targetCurrencies", targetCurrencies);
  }

  if (recordRecent) recordRecentCurrency(code);
  calculateFromBase({ preserveActiveInput: true });
}

function reorderTargetRows(fromIndex, toIndex) {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
  const updated = [...targetCurrencies];
  const [moved] = updated.splice(fromIndex, 1);
  updated.splice(toIndex, 0, moved);
  targetCurrencies = updated;

  savePreference("targetCurrencies", targetCurrencies);
  renderTargetRows();
  calculateFromBase({ preserveActiveInput: true });
}

function attachRowDragHandlers(card, rowIndex) {
  card.addEventListener("dragstart", event => {
    draggedRowIndex = rowIndex;
    card.classList.add("is-dragging");
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(rowIndex));
    }
  });

  card.addEventListener("dragover", event => {
    if (draggedRowIndex === null || draggedRowIndex === rowIndex) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";

    const rect = card.getBoundingClientRect();
    const isAfter = event.clientY - rect.top > rect.height / 2;
    card.classList.toggle("is-drag-over-top", !isAfter);
    card.classList.toggle("is-drag-over-bottom", isAfter);
  });

  card.addEventListener("dragleave", () => {
    card.classList.remove("is-drag-over-top", "is-drag-over-bottom");
  });

  card.addEventListener("drop", event => {
    event.preventDefault();
    const rect = card.getBoundingClientRect();
    const isAfter = event.clientY - rect.top > rect.height / 2;
    card.classList.remove("is-drag-over-top", "is-drag-over-bottom");

    if (draggedRowIndex === null || draggedRowIndex === rowIndex) return;

    let targetIndex = isAfter ? rowIndex + 1 : rowIndex;
    if (draggedRowIndex < targetIndex) targetIndex -= 1;

    const from = draggedRowIndex;
    draggedRowIndex = null;
    reorderTargetRows(from, targetIndex);
  });

  card.addEventListener("dragend", () => {
    draggedRowIndex = null;
    card.draggable = false;
    document.querySelectorAll(".targetCard").forEach(el => {
      el.classList.remove("is-dragging", "is-drag-over-top", "is-drag-over-bottom");
    });
  });
}

function toggleTrendPeriod() {
  trendPeriod = trendPeriod === "7d" ? "30d" : "7d";
  savePreference("trendPeriod", trendPeriod);
  updateAllMetaRows();
}

function swapWithBase(targetIndex) {
  pendingDetectedCurrency = null;
  const oldBase = baseCurrency;
  const oldTarget = targetCurrencies[targetIndex];
  baseCurrency = oldTarget;
  targetCurrencies[targetIndex] = oldBase;

  savePreference("selectBaseCurrency", baseCurrency);
  savePreference("targetCurrencies", targetCurrencies);
  renderTargetRows();
  calculateFromBase({ preserveActiveInput: true });
}

function addTargetRow() {
  if (targetCurrencies.length >= MAX_TARGET_ROWS) return;
  const available = Object.keys(currencyRates).sort();
  const candidates = [...recentCurrencies, ...MAJOR_CURRENCIES, "CAD", "AUD", ...available];
  const nextCode = candidates.find(
    c => currencyRates[c] && c !== baseCurrency && !targetCurrencies.includes(c)
  ) || available[0];

  targetCurrencies.push(nextCode);
  savePreference("targetCurrencies", targetCurrencies);
  renderTargetRows();
  calculateFromBase({ preserveActiveInput: true });
}

function removeTargetRow(index) {
  if (targetCurrencies.length <= MIN_TARGET_ROWS) return;
  targetCurrencies.splice(index, 1);
  savePreference("targetCurrencies", targetCurrencies);
  renderTargetRows();
  calculateFromBase({ preserveActiveInput: true });
}

function createDropdownOptionButton(code, currentCode) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "dropdownOption";
  btn.dataset.code = code;
  btn.setAttribute("role", "option");
  if (code === currentCode) {
    btn.classList.add("is-selected");
    btn.setAttribute("aria-selected", "true");
  }

  const flagSlot = document.createElement("div");
  flagSlot.className = "flagSlot";
  const img = document.createElement("img");
  img.className = "flagImage";
  img.alt = "";
  const badge = document.createElement("span");
  badge.className = "flagBadge is-hidden";
  badge.setAttribute("aria-hidden", "true");
  applyFlagToSlot(img, badge, code);
  flagSlot.append(img, badge);

  const codeSpan = document.createElement("span");
  codeSpan.className = "dropdownCode";
  codeSpan.textContent = code;

  const nameSpan = document.createElement("span");
  nameSpan.className = "dropdownName";
  nameSpan.textContent = getCurrencyDisplayName(code);

  btn.append(flagSlot, codeSpan, nameSpan);
  btn.addEventListener("click", () => selectFromDropdown(code));
  return btn;
}

function renderDropdownOptions(query = "") {
  const listEl = document.getElementById("currencyDropdownList");
  if (!listEl) return;

  listEl.innerHTML = "";
  highlightedOptionIndex = -1;

  const available = Object.keys(currencyRates).sort();
  const currentCode = activeDropdownSlot === "base"
    ? baseCurrency
    : targetCurrencies[activeDropdownSlot];
  const trimmed = query.trim().toLowerCase();

  if (trimmed) {
    const matches = available
      .filter(code => {
        const name = getCurrencyDisplayName(code).toLowerCase();
        return code.toLowerCase().includes(trimmed) || name.includes(trimmed);
      })
      .sort((a, b) => {
        const aLower = a.toLowerCase();
        const bLower = b.toLowerCase();
        if (aLower === trimmed) return -1;
        if (bLower === trimmed) return 1;
        const aStarts = aLower.startsWith(trimmed);
        const bStarts = bLower.startsWith(trimmed);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;
        return a.localeCompare(b);
      });

    if (matches.length === 0) {
      const empty = document.createElement("div");
      empty.className = "dropdownEmpty";
      empty.textContent = "No matching currencies";
      listEl.appendChild(empty);
      return;
    }

    matches.forEach(code => {
      listEl.appendChild(createDropdownOptionButton(code, currentCode));
    });
    updateHighlightedOption(0);
    return;
  }

  const validRecents = recentCurrencies.filter(code => Boolean(currencyRates[code]));
  if (validRecents.length > 0) {
    const label = document.createElement("div");
    label.className = "dropdownSectionLabel";
    label.textContent = "Recent";
    listEl.appendChild(label);
    validRecents.forEach(code => listEl.appendChild(createDropdownOptionButton(code, currentCode)));
  }

  const validMajors = MAJOR_CURRENCIES.filter(code => Boolean(currencyRates[code]));
  if (validMajors.length > 0) {
    const label = document.createElement("div");
    label.className = "dropdownSectionLabel";
    label.textContent = "Major & Popular";
    listEl.appendChild(label);
    validMajors.forEach(code => listEl.appendChild(createDropdownOptionButton(code, currentCode)));
  }

  const allLabel = document.createElement("div");
  allLabel.className = "dropdownSectionLabel";
  allLabel.textContent = "All Currencies";
  listEl.appendChild(allLabel);
  available.forEach(code => listEl.appendChild(createDropdownOptionButton(code, currentCode)));
}

function updateHighlightedOption(newIndex) {
  const listEl = document.getElementById("currencyDropdownList");
  if (!listEl) return;
  const options = Array.from(listEl.querySelectorAll(".dropdownOption"));
  if (options.length === 0) {
    highlightedOptionIndex = -1;
    return;
  }

  options.forEach(opt => opt.classList.remove("is-highlighted"));
  highlightedOptionIndex = (newIndex + options.length) % options.length;
  const activeOpt = options[highlightedOptionIndex];
  activeOpt.classList.add("is-highlighted");
  activeOpt.scrollIntoView({ block: "nearest" });
}

function openCurrencyDropdown(slot, triggerEl) {
  const dropdown = document.getElementById("currencyDropdown");
  const searchInput = document.getElementById("currencySearchInput");
  if (!dropdown || !searchInput) return;

  if (activeTriggerEl === triggerEl && !dropdown.classList.contains("is-hidden")) {
    closeCurrencyDropdown();
    return;
  }

  if (activeTriggerEl) activeTriggerEl.setAttribute("aria-expanded", "false");

  activeDropdownSlot = slot;
  activeTriggerEl = triggerEl;
  triggerEl.setAttribute("aria-expanded", "true");

  searchInput.value = "";
  renderDropdownOptions("");
  dropdown.classList.remove("is-hidden");

  const rect = triggerEl.getBoundingClientRect();
  const dropdownWidth = 268;
  const dropdownHeight = Math.min(260, dropdown.offsetHeight || 260);
  const spaceBelow = window.innerHeight - rect.bottom - 8;
  const top = spaceBelow >= 170 || spaceBelow >= rect.top
    ? Math.min(rect.bottom + 4, window.innerHeight - dropdownHeight - 6)
    : Math.max(6, rect.top - dropdownHeight - 4);
  const left = Math.min(Math.max(8, rect.left), window.innerWidth - dropdownWidth - 8);

  dropdown.style.top = `${Math.max(6, top)}px`;
  dropdown.style.left = `${left}px`;

  searchInput.focus();
}

function closeCurrencyDropdown() {
  const dropdown = document.getElementById("currencyDropdown");
  if (!dropdown || dropdown.classList.contains("is-hidden")) return;

  dropdown.classList.add("is-hidden");
  if (activeTriggerEl) {
    activeTriggerEl.setAttribute("aria-expanded", "false");
  }
  activeDropdownSlot = null;
  activeTriggerEl = null;
  highlightedOptionIndex = -1;
}

function selectFromDropdown(code) {
  const slot = activeDropdownSlot;
  const triggerToRestore = activeTriggerEl;
  if (slot === null) return;

  if (slot === "base") {
    pendingDetectedCurrency = null;
  }

  setSlotCurrency(slot, code);
  closeCurrencyDropdown();
  triggerToRestore?.focus();
}

function getUserCurrencyFromSupported(locale, availableCurrencies) {
  const regionToCurrency = {
    AE: "AED", AU: "AUD", BG: "EUR", BR: "BRL", CA: "CAD", CH: "CHF", CN: "CNY",
    CZ: "CZK", DE: "EUR", DK: "DKK", ES: "EUR", FI: "EUR", FR: "EUR", GB: "GBP",
    HK: "HKD", HU: "HUF", ID: "IDR", IL: "ILS", IN: "INR", IS: "ISK", JP: "JPY",
    KR: "KRW", MX: "MXN", MY: "MYR", NL: "EUR", NO: "NOK", NZ: "NZD", PH: "PHP",
    PL: "PLN", RO: "RON", RU: "RUB", SE: "SEK", SG: "SGD", TH: "THB", TR: "TRY",
    US: "USD", ZA: "ZAR"
  };

  const langToCurrency = {
    ar: "AED", cs: "CZK", da: "DKK", de: "EUR", en: "USD", es: "EUR", fi: "EUR",
    fr: "EUR", he: "ILS", hi: "INR", hu: "HUF", id: "IDR", is: "ISK", ja: "JPY",
    ko: "KRW", ms: "MYR", nl: "EUR", no: "NOK", pl: "PLN", pt: "BRL", ro: "RON",
    ru: "RUB", sv: "SEK", th: "THB", tr: "TRY", zh: "CNY"
  };

  let region = "";
  let language = "";
  try {
    const parsed = new Intl.Locale(locale);
    region = parsed.region || "";
    language = parsed.language || "";
  } catch {
    const parts = locale.split(/[-_]/);
    language = (parts[0] || "").toLowerCase();
    region = (parts[1] || "").toUpperCase();
  }

  const fromRegion = regionToCurrency[region];
  if (fromRegion && availableCurrencies.includes(fromRegion)) return fromRegion;

  const fromLang = langToCurrency[language];
  if (fromLang && availableCurrencies.includes(fromLang)) return fromLang;

  return availableCurrencies.includes("EUR") ? "EUR" : "USD";
}

function getDefaultTargetCurrencies(baseCode, localCurrency, availableCurrencies) {
  const candidates = [localCurrency, "EUR", "GBP", "JPY", "CAD", "USD"];
  const picked = [];

  for (const code of candidates) {
    if (
      code !== baseCode &&
      !picked.includes(code) &&
      availableCurrencies.includes(code)
    ) {
      picked.push(code);
      if (picked.length === 3) break;
    }
  }

  for (const code of availableCurrencies) {
    if (picked.length === 3) break;
    if (code !== baseCode && !picked.includes(code)) {
      picked.push(code);
    }
  }

  return picked;
}

async function loadPreferencesAndInitializeUI() {
  const available = Object.keys(currencyRates).sort();
  const userLocale = navigator.language || "en-US";
  const localCurrency = getUserCurrencyFromSupported(userLocale, available);

  let items = {};
  try {
    items = await getStorageArea().get(SYNC_PREFERENCE_KEYS);
  } catch (err) {
    warn(`Failed to load sync preferences: ${err.message}`);
  }

  // One-time fallback migration from legacy chrome.storage.local preferences
  if (Object.keys(items).length === 0 && chrome.storage?.local) {
    try {
      const legacy = await chrome.storage.local.get(LEGACY_LOCAL_PREFERENCE_KEYS);
      if (Object.keys(legacy).length > 0) {
        items = legacy;
        const legacyTargets = [
          legacy.selectCurrency1,
          legacy.selectCurrency2,
          legacy.selectCurrency3
        ].filter(Boolean);
        if (legacyTargets.length > 0) {
          items.targetCurrencies = legacyTargets;
        }
      }
    } catch (err) {
      warn(`Legacy preference lookup failed: ${err.message}`);
    }
  }

  if (items.themePreference === "light" || items.themePreference === "dark") {
    document.documentElement.dataset.theme = items.themePreference;
  }

  trendPeriod = items.trendPeriod === "30d" ? "30d" : "7d";

  baseCurrency = currencyRates[items.selectBaseCurrency]
    ? items.selectBaseCurrency
    : (currencyRates.USD ? "USD" : available[0]);

  if (Array.isArray(items.targetCurrencies) && items.targetCurrencies.length >= MIN_TARGET_ROWS) {
    targetCurrencies = items.targetCurrencies.slice(0, MAX_TARGET_ROWS);
  } else {
    targetCurrencies = getDefaultTargetCurrencies(baseCurrency, localCurrency, available);
  }

  if (Array.isArray(items.recentCurrencies)) {
    recentCurrencies = items.recentCurrencies.filter(c => typeof c === "string").slice(0, MAX_RECENTS);
  }

  const checkbox = document.getElementById("commissionCheckbox");
  const commissionInput = document.getElementById("commissionAmount");
  checkbox.checked = Boolean(items.commissionCheckboxChecked);
  commissionInput.value =
    "commissionAmount" in items && Number.isFinite(Number(items.commissionAmount))
      ? items.commissionAmount
      : "0";

  syncCommissionUI();
  renderTargetRows();
}

async function handleReset() {
  pendingDetectedCurrency = null;
  closeCurrencyDropdown();

  const amountEl = document.getElementById("amount");
  amountEl.value = "1";
  amountEl.dataset.rawValue = "1";
  hideSelectionHint();

  document.getElementById("commissionCheckbox").checked = false;
  document.getElementById("commissionAmount").value = "0";
  syncCommissionUI();

  try {
    await getStorageArea().remove(CONVERTER_SYNC_KEYS);
    log("User converter preferences cleared; rate cache retained.");
  } catch (err) {
    logError(`Failed to clear preferences: ${err.message}`);
  }

  const available = Object.keys(currencyRates).sort();
  const localCurrency = getUserCurrencyFromSupported(navigator.language || "en-US", available);
  baseCurrency = currencyRates.USD ? "USD" : available[0];
  targetCurrencies = getDefaultTargetCurrencies(baseCurrency, localCurrency, available);
  trendPeriod = "7d";

  renderTargetRows();
  calculateFromBase({ preserveActiveInput: true });
  amountEl.focus();
  amountEl.select();
}

function toggleTheme() {
  const current = document.documentElement.dataset.theme;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const effective = current || (prefersDark ? "dark" : "light");
  const next = effective === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  savePreference(THEME_STORAGE_KEY, next);
}

async function handleCopyInput(inputEl, buttonEl) {
  if (!inputEl) return;
  const textToCopy = inputEl.dataset.rawValue || inputEl.value.replace(/,/g, "");
  if (!textToCopy) return;

  try {
    await navigator.clipboard.writeText(textToCopy);
    buttonEl.classList.add("is-copied");
    const originalTitle = buttonEl.title;
    buttonEl.title = "Copied!";
    setTimeout(() => {
      buttonEl.classList.remove("is-copied");
      buttonEl.title = originalTitle;
    }, 1000);
  } catch (err) {
    warn(`Clipboard write failed: ${err.message}`);
  }
}

function attachEditableFieldHandlers(inputEl, { onCommit }) {
  inputEl.addEventListener("focus", () => {
    if (!hasMathOperators(inputEl.value) && inputEl.dataset.rawValue !== undefined) {
      inputEl.value = inputEl.dataset.rawValue;
    }
    inputEl.select();
  });

  inputEl.addEventListener("blur", () => {
    onCommit();
  });

  inputEl.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      onCommit();
      inputEl.select();
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  await loadPreferencesAndInitializeUI();
  await detectPageSelection();
  fetchCurrencyRates();

  document.getElementById("themeToggleButton").addEventListener("click", toggleTheme);
  document.getElementById("refreshButton").addEventListener("click", () => {
    fetchCurrencyRates({ forceRefresh: true });
  });
  document.getElementById("resetButton").addEventListener("click", handleReset);
  document.getElementById("addCurrencyButton").addEventListener("click", addTargetRow);

  const baseTrigger = document.getElementById("selectBaseCurrency");
  baseTrigger.addEventListener("click", () => openCurrencyDropdown("base", baseTrigger));

  const searchInput = document.getElementById("currencySearchInput");
  searchInput.addEventListener("input", event => {
    renderDropdownOptions(event.target.value);
  });
  searchInput.addEventListener("keydown", event => {
    const listEl = document.getElementById("currencyDropdownList");
    const options = listEl ? Array.from(listEl.querySelectorAll(".dropdownOption")) : [];

    if (event.key === "Escape") {
      event.preventDefault();
      const trigger = activeTriggerEl;
      closeCurrencyDropdown();
      trigger?.focus();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      updateHighlightedOption(highlightedOptionIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      updateHighlightedOption(highlightedOptionIndex <= 0 ? options.length - 1 : highlightedOptionIndex - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const chosen = options[highlightedOptionIndex] || options[0];
      if (chosen?.dataset.code) selectFromDropdown(chosen.dataset.code);
    }
  });

  document.addEventListener("click", event => {
    const dropdown = document.getElementById("currencyDropdown");
    if (!dropdown || dropdown.classList.contains("is-hidden")) return;
    if (dropdown.contains(event.target) || activeTriggerEl?.contains(event.target)) return;
    closeCurrencyDropdown();
  });

  document.getElementById("commissionCheckbox").addEventListener("change", event => {
    syncCommissionUI();
    savePreference("commissionCheckboxChecked", event.target.checked);
    calculateFromBase({ preserveActiveInput: true });
  });

  document.getElementById("commissionAmount").addEventListener("input", () => {
    const val = parseCommissionValue();
    syncCommissionUI();
    savePreference("commissionAmount", val);
    calculateFromBase({ preserveActiveInput: true });
  });

  document.getElementById("commissionAmount").addEventListener("change", event => {
    const clamped = parseCommissionValue();
    event.target.value = clamped;
    syncCommissionUI();
    savePreference("commissionAmount", clamped);
    calculateFromBase({ preserveActiveInput: true });
  });

  document.getElementById("commissionSlider").addEventListener("input", event => {
    const val = Number.parseFloat(event.target.value) || 0;
    const checkbox = document.getElementById("commissionCheckbox");
    const input = document.getElementById("commissionAmount");

    input.value = val;
    checkbox.checked = val > 0;
    syncCommissionUI();
    savePreference("commissionCheckboxChecked", checkbox.checked);
    savePreference("commissionAmount", val);
    calculateFromBase({ preserveActiveInput: true });
  });

  document.querySelectorAll(".presetChip").forEach(chip => {
    chip.addEventListener("click", () => {
      const preset = Number.parseFloat(chip.dataset.preset) || 0;
      const checkbox = document.getElementById("commissionCheckbox");
      const input = document.getElementById("commissionAmount");
      const isAlreadySelected = checkbox.checked && Math.abs(parseCommissionValue() - preset) < 0.001;

      if (isAlreadySelected) {
        checkbox.checked = false;
      } else {
        checkbox.checked = true;
        input.value = preset;
        savePreference("commissionAmount", preset);
      }

      syncCommissionUI();
      savePreference("commissionCheckboxChecked", checkbox.checked);
      calculateFromBase({ preserveActiveInput: true });
    });
  });

  const amountEl = document.getElementById("amount");
  amountEl.addEventListener("input", () => {
    hideSelectionHint();
    calculateFromBase({ preserveActiveInput: true });
  });
  attachEditableFieldHandlers(amountEl, {
    onCommit: () => {
      calculateFromBase({ preserveActiveInput: false });
    }
  });

  const baseCopyBtn = document.querySelector('.baseCard .copyButton[data-copy-target="amount"]');
  if (baseCopyBtn) {
    baseCopyBtn.addEventListener("click", () => handleCopyInput(amountEl, baseCopyBtn));
  }
});
