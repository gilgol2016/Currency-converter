**🌍 Currency converter + (v2.06)**
----------------------------------
A lightweight and user-friendly Chrome extension for smart currency conversion. Powered by the Frankfurter API with Open Exchange Rates fallback, daily UTC local caching, and offline default rates, it converts a base currency into three target currencies simultaneously with optional commission calculation and one-click currency swapping.

**✨ Features**
---------------

🔄 Real-time exchange rates from Frankfurter API with fallback to Open Exchange Rates API (`open.er-api.com`), daily UTC caching, and built-in offline default rates

🌐 Support for 30+ currencies with automatic locale-based default currency detection and locale-formatted results

⇄ One-click swap between the base currency and any of the three target currencies

💳 Optional commission percentage (`0`–`5%`) support

💾 Persistent currency and commission selections stored locally via `chrome.storage.local`, plus a one-click Reset button

🎨 Compact, responsive popup UI built with pure vanilla JavaScript (no jQuery)

🔒 Built with Manifest V3 and scoped host permissions (`api.frankfurter.app` and `open.er-api.com`)



**📸 Screenshots:**
-------------------
<img width="300" height="428" alt="2026-11-30 10 19 56" src="https://github.com/user-attachments/assets/aa29aad5-0b9b-4609-a78b-8d93184b808f" />



**🛠️ Technologies Used:**
-------------------------
HTML, CSS, Vanilla JavaScript (ES Modules)

Chrome Extension APIs (Manifest V3, `chrome.storage.local`)

Frankfurter API & Open Exchange Rates API


**📄 Changelog (v2.06):**
------------------------

- Migrated from jQuery to vanilla JavaScript (`type="module"`) and removed `jquery-3.3.1.min.js` and `background.js`
- Added API fallback (`open.er-api.com`), 5-second fetch timeout, daily UTC caching (`chrome.storage.local`), and hardcoded default fallback rates
- Added one-click swap buttons between base and target currencies (`images/arrowUpDown.png`)
- Added `Intl.NumberFormat` currency formatting and non-breaking space alignment
- Switched persistence from `localStorage`/`chrome.storage.sync` to `chrome.storage.local` and updated Reset to clear cache and re-fetch rates
- Scoped `host_permissions` in `manifest.json`, updated version to `2.06`, and updated description to `"Smart converter for currencies"`
- Removed Croatian Kuna (`HRK`) after Euro adoption and cleaned up unused icons/assets



**🤝 Contributing:**
--------------------
Pull requests are welcome! Feel free to open issues for suggestions or bugs.


**📃 License:**
---------------
This project is licensed under the MIT License.
