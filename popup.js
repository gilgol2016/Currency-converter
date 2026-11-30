const isDebugMode = false; // Set to false for production
const currencyRates = { USD: 1.0 };
const supportedCurrencies = [
  "AUD", "BRL", "CHF", "CZK", "EUR", "HKD", "HUF", "ILS", "ISK", "KRW", "MYR", "NZD", "PLN", "RUB", "SGD", "TRY", "ZAR",
  "BGN", "CAD", "CNY", "DKK", "GBP", "IDR", "INR", "JPY", "MXN", "NOK", "PHP", "RON", "SEK", "THB"
];

function log(message) {
  if (isDebugMode) console.log(message);
}

function warn(message) {
  if (isDebugMode) console.warn(message);
}

function error(message) {
  if (isDebugMode) console.error(message);
}

function setSelectBoxValuesAndDefaults(selectId, array, selectedCurrency) {
  const selectList = document.getElementById(selectId);
  selectList.innerHTML = ""; // Clear existing options

  array.forEach(currency => {
    const option = document.createElement("option");
    option.value = currency;
    option.text = currency;
    selectList.appendChild(option);
  });

  selectList.value = selectedCurrency; // Set selected
  updateCountryFlag(selectId);
}

function updateCountryFlag(selectId) {
  const select = document.getElementById(selectId);
  const selectedCountry = select.value;
  const imageElement = select.closest("div").querySelector("img.flagImage");
  if (imageElement) {
    imageElement.src = `./images/flags/${selectedCountry}.gif`;
  }
}

function calculateRates() {
  const commission = getCommissionFactor();
  saveToStorage("commissionCheckboxChecked", document.getElementById("commissionCheckbox").checked);

  const currencyAmount = parseFloat(document.getElementById("amount").value) || 0;
  const baseCurrency = currencyRates[document.getElementById("selectBaseCurrency").value];
  saveToStorage("selectBaseCurrency", document.getElementById("selectBaseCurrency").value);

  for (let i = 1; i <= 3; i++) {
    const selectedCurrency = document.querySelector(`#selectCurrency${i}`).value;
    const currencyFactor = currencyRates[selectedCurrency];
    const converted = Math.round(commission * (currencyFactor / baseCurrency) * currencyAmount * 100) / 100;

    const formatter = new Intl.NumberFormat(navigator.language, {
      style: "currency",
      currency: selectedCurrency
    });
    
    const formatted = formatter.format(converted);
    // add non-breaking space between currency symbol and number
    const spaced = formatted.replace(/(\D)(\d)/, '$1\u00A0$2');
    document.querySelector(`#currencyConverted${i}`).value = spaced;
  }
}

function getCommissionFactor() {
  const checkbox = document.getElementById("commissionCheckbox");
  const input = document.getElementById("commissionAmount");
  if (checkbox.checked) {
    const value = parseFloat(input.value) || 0;
    saveToStorage("commissionAmount", value);
    return 1 + value / 100;
  }
  return 1;
}

function saveToStorage(key, value) {
  chrome.storage.local.set({ [key]: value }, () => {
    log(`${key} = ${value}, saved.`);
  });
}

// Get current date in UTC (YYYY-MM-DD format)
function getCurrentUTCDate() {
  const now = new Date();
  return now.toISOString().split('T')[0]; // e.g., "2025-08-26"
}

// Hardcoded default rates (approximate averages for 2025 vs USD; update periodically if needed)
const defaultRates = {
  USD: 1.0,
  AUD: 1.59,
  BRL: 5.50, // Estimate
  CHF: 0.86,
  CZK: 25.03,
  EUR: 0.87,
  HKD: 8.82,
  HUF: 407.95,
  ILS: 3.70, // Estimate
  ISK: 140.00, // Estimate
  KRW: 1350.00, // Estimate
  MYR: 4.22,
  NZD: 1.90,
  PLN: 4.28,
  RUB: 83.26,
  SGD: 1.34,
  TRY: 43.55,
  ZAR: 18.50, // Estimate
  BGN: 1.96,
  CAD: 1.44,
  CNY: 7.60,
  DKK: 7.47,
  GBP: 0.77,
  IDR: 15500.00, // Estimate
  INR: 87.11,
  JPY: 151.62,
  MXN: 20.00, // Estimate
  NOK: 11.95,
  PHP: 58.00, // Estimate
  RON: 4.98,
  SEK: 10.97,
  THB: 35.00 // Estimate
};

// Helper to update currencies and UI (reduces repetition)
function updateCurrenciesAndUI(rates, message) {
  Object.assign(currencyRates, rates); // Use currencyRates as the global variable
  populateCurrencySelectors(Object.keys(currencyRates).sort());
  const updatedInfo = document.getElementById("updatedInfo");
  if (updatedInfo) updatedInfo.textContent = message;
  toggleUpdatedMessage();
}

// Fetch currency rates with caching logic
async function fetchCurrencyRates() {
  const storageKey = 'currencyRatesCache';
  const currentDate = getCurrentUTCDate();

  // Show loading message
  const updatedInfo = document.getElementById("updatedInfo");
  if (updatedInfo) updatedInfo.textContent = "Loading currency rates...";
  toggleUpdatedMessage(); // Show immediately

  // Try to load cached rates from local storage
  const cachedData = await new Promise(resolve => {
    chrome.storage.local.get(storageKey, items => {
      resolve(items[storageKey]);
    });
  });

  // If cache exists and date matches today's UTC date, use cached rates
  if (cachedData && cachedData.date === currentDate) {
    updateCurrenciesAndUI(cachedData.rates, `Currency loaded from cache - ${cachedData.date}`);
    return;
  }

  // If no cache or new day, fetch from API
  const apis = [
    { url: "https://api.frankfurter.app/latest?from=USD", parser: data => ({ rates: data.rates, date: data.date }) },
    { url: "https://open.er-api.com/v6/latest/USD", parser: data => {
      const date = new Date(data.time_last_update_utc);
      const year = date.getUTCFullYear();
      const month = String(date.getUTCMonth() + 1).padStart(2, '0'); // Months are 0-based
      const day = String(date.getUTCDate()).padStart(2, '0');
      return { rates: data.rates, date: `${year}-${month}-${day}` };
    }}
  ];

  for (const api of apis) {
    try {
      log(`Attempting to fetch from ${api.url}...`);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(api.url, { signal: controller.signal });
      clearTimeout(timeout);
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      const data = await response.json();
      const { rates, date } = api.parser(data);

      // Check if API date is newer than cached date (if cache exists)
      if (cachedData && new Date(date) <= new Date(cachedData.date)) {
        updateCurrenciesAndUI(cachedData.rates, `Currency updated - ${cachedData.date} (no new update)`);
        return;
      }

      // Update with new rates
      updateCurrenciesAndUI(rates, `Currency updated - ${date}`);
      chrome.storage.local.set({ [storageKey]: { rates, date } }, () => {
        log('Currency rates cached.');
      });
      return;
    } catch (error) {
      warn(`Failed to fetch from ${api.url}: ${error.message}`);
    }
  }

  // If all APIs fail
  error("All APIs failed");
  if (updatedInfo) updatedInfo.textContent = "Error fetching rates";

  // Fallback: Use old cache if available
  if (cachedData) {
    updateCurrenciesAndUI(cachedData.rates, ` - using old cache (${cachedData.date})`);
    return;
  }

  // Final fallback: Use hardcoded defaults
  log("Using hardcoded defaults (no cache available)");
  updateCurrenciesAndUI(defaultRates, " using hardcoded defaults (may be outdated)");
}

function swapCurrencies(baseSelectorId, targetSelectorId) {
  const baseSelect = document.getElementById(baseSelectorId);
  const targetSelect = document.getElementById(targetSelectorId);
  const temp = baseSelect.value;
  baseSelect.value = targetSelect.value;
  targetSelect.value = temp;

  updateCountryFlag(baseSelectorId);
  updateCountryFlag(targetSelectorId);
  calculateRates();
  saveToStorage(baseSelectorId, baseSelect.value);
  saveToStorage(targetSelectorId, targetSelect.value);
}

function toggleUpdatedMessage() {
  const updatedInfo = document.getElementById("updatedInfo");
  setTimeout(() => {
    if (updatedInfo) {
      updatedInfo.style.opacity = 0.8;
    }
  }, 500);
}

function toggleCommissionState() {
  const commissionInput = document.getElementById("commissionAmount");
  commissionInput.disabled = !document.getElementById("commissionCheckbox").checked;
}

function getUserCurrencyFromSupported(locale, supportedCurrencies) {
  const langPrefix = locale.split('-')[0];
  const regionCode = locale.split('-')[1] || '';

  const langToCurrency = {
    he: 'ILS', en: 'USD', fr: 'EUR', ja: 'JPY', de: 'EUR', ru: 'RUB', es: 'EUR', ar: 'AED',
    zh: 'CNY', pt: 'BRL', pl: 'PLN', ko: 'KRW', id: 'IDR', th: 'THB', in: 'INR', no: 'NOK',
    da: 'DKK', sv: 'SEK', ro: 'RON', hu: 'HUF', cs: 'CZK', bg: 'BGN', ms: 'MYR', is: 'ISK',
    tr: 'TRY', mx: 'MXN', nl: 'EUR', fi: 'EUR', ca: 'CAD', au: 'AUD', nz: 'NZD', ph: 'PHP',
    sg: 'SGD', za: 'ZAR', hk: 'HKD', ch: 'CHF'
  };

  const regionToCurrency = {
    IL: 'ILS', US: 'USD', GB: 'GBP', FR: 'EUR', JP: 'JPY', DE: 'EUR', RU: 'RUB', ES: 'EUR',
    BR: 'BRL', PL: 'PLN', KR: 'KRW', ID: 'IDR', TH: 'THB', IN: 'INR', NO: 'NOK', DK: 'DKK',
    SE: 'SEK', RO: 'RON', HU: 'HUF', CZ: 'CZK', BG: 'BGN', MY: 'MYR', IS: 'ISK', TR: 'TRY',
    MX: 'MXN', NL: 'EUR', FI: 'EUR', CA: 'CAD', AU: 'AUD', NZ: 'NZD', PH: 'PHP', SG: 'SGD',
    ZA: 'ZAR', HK: 'HKD', CH: 'CHF'
  };

  const currencyFromLang = langToCurrency[langPrefix];
  const currencyFromRegion = regionToCurrency[regionCode];

  if (supportedCurrencies.includes(currencyFromLang)) return currencyFromLang;
  if (supportedCurrencies.includes(currencyFromRegion)) return currencyFromRegion;
  return 'USD'; // Fallback
}

function populateCurrencySelectors(arrCurrencies) {
  const userLocale = navigator.language || 'en-US';
  const localCurrency = getUserCurrencyFromSupported(userLocale, supportedCurrencies);

  chrome.storage.local.get([
    "selectBaseCurrency", "selectCurrency1", "selectCurrency2", "selectCurrency3",
    "commissionCheckboxChecked", "commissionAmount"
  ], items => {
    const savedBase = items.selectBaseCurrency || 'USD';
    const savedCurrency1 = items.selectCurrency1 || localCurrency;
    const savedCurrency2 = items.selectCurrency2 || 'EUR';
    const savedCurrency3 = items.selectCurrency3 || 'GBP';

    setSelectBoxValuesAndDefaults("selectBaseCurrency", arrCurrencies, savedBase);
    setSelectBoxValuesAndDefaults("selectCurrency1", arrCurrencies, savedCurrency1);
    setSelectBoxValuesAndDefaults("selectCurrency2", arrCurrencies, savedCurrency2);
    setSelectBoxValuesAndDefaults("selectCurrency3", arrCurrencies, savedCurrency3);

    if ("commissionCheckboxChecked" in items) {
      document.getElementById("commissionCheckbox").checked = items.commissionCheckboxChecked; 
      toggleCommissionState(); // Add this to sync the disabled state on load
    }
    if ("commissionAmount" in items) {
      document.getElementById("commissionAmount").value = items.commissionAmount;
    }
    document.getElementById("amount").focus();
  });
}

// Event listeners
document.addEventListener("DOMContentLoaded", () => {
  fetchCurrencyRates();

  document.getElementById("commissionCheckbox").addEventListener("change", () => {
    toggleCommissionState();
    calculateRates();
  });

  ["selectBaseCurrency", "selectCurrency1", "selectCurrency2", "selectCurrency3"].forEach(id => {
    document.getElementById(id).addEventListener("change", () => {
      updateCountryFlag(id);
      calculateRates();
      saveToStorage(id, document.getElementById(id).value);
    });
  });

  ["amount", "commissionAmount"].forEach(id => {
    document.getElementById(id).addEventListener("input", calculateRates);
  });

  document.getElementById("resetButton").addEventListener("click", () => {
    document.getElementById("amount").value = 0;
    document.getElementById("commissionCheckbox").checked = false;
    document.getElementById("commissionAmount").value = "0.0";
    toggleCommissionState();

    for (let i = 1; i <= 3; i++) {
      document.getElementById(`currencyConverted${i}`).value = 0;
    }

    // Clear all local storage, including currency rates cache
    chrome.storage.local.clear(() => {
      const error = chrome.runtime.lastError;
      if (error) error(error);
      log('Local storage cleared, including currency rates cache.');
    });

    // Reset currency selectors to defaults
    populateCurrencySelectors(Object.keys(currencyRates).sort());
    // Fetch latest currency rates after clearing storage
    fetchCurrencyRates();
  });

  document.getElementById("replaceImage1").addEventListener("click", () => swapCurrencies("selectBaseCurrency", "selectCurrency1"));
  document.getElementById("replaceImage2").addEventListener("click", () => swapCurrencies("selectBaseCurrency", "selectCurrency2"));
  document.getElementById("replaceImage3").addEventListener("click", () => swapCurrencies("selectBaseCurrency", "selectCurrency3"));
});