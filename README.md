**🌍 Currency converter + (v3.0.1)**
----------------------------------
A lightweight and user-friendly Chrome extension for smart currency conversion. Powered by the Frankfurter v2 API (`api.frankfurter.dev`) with Open Exchange Rates (`open.er-api.com`) fallback, 4-hour local caching, and offline default rates, it converts between a base currency and 1–5 customizable target currencies simultaneously with inline math, 7d/30d rate trends, highlighted-text auto-detection, commission calculation, and synced preferences.

**✨ Features**
---------------

🔄 **Live & Cached Rates**: Real-time exchange rates for 160+ currencies (including fiat, metals, and crypto assets) from Frankfurter v2 with `open.er-api.com` fallback, 4-hour local caching (`DD-MM-YYYY`), manual Refresh button, and built-in offline defaults

📋 **Smart Page Selection Auto-Fill**: Automatically extracts highlighted prices and currency symbols/codes from the active webpage (e.g., `$1,249.99`, `€120,50`, `£80`, `₪250`, `100 USD`) on popup open, or defaults to `1` (focused & selected) for instant keyboard input

🔍 **Searchable Currency Picker**: Instant search by code or full currency name (`Intl.DisplayNames`), grouped with **Recent** currencies, **Major & Popular** (`USD`, `EUR`, `GBP`, `JPY`, `CHF`, `ILS`), and **All Currencies**

➕ **Dynamic Reorderable Rows (`1–5`)**: Add or remove target currency rows (`1` to `5`), drag-and-drop rows to reorder, swap any target with the base currency in one click, and copy any value to clipboard

⇄ **Bidirectional Conversion & Inline Math**: Type into the base field or any target row to convert across all fields in real time, including CSP-safe arithmetic expressions like `49.99 + 12.50` or `(19.99 * 3) + 5`

📈 **7-Day / 30-Day Rate Trends**: Displays per-row unit rates (`1 BASE = X TARGET`) alongside clickable `7d` / `30d` percentage change badges (`▲` / `▼`) with historical tooltips

💳 **Flexible Commission / Fee Controls**: Optional fee (`0–50%`) with a `0–10%` slider, quick-toggle preset chips (`1%`, `2%`, `2.5%`, `3%`), and per-row effective rate breakdown

🌗 **Modern Light & Dark UI + Sync**: Responsive `396px` card layout with automatic/manual Light & Dark theme, `chrome.storage.sync` preference syncing across devices, and `Alt+Shift+C` keyboard shortcut (`chrome://extensions/shortcuts`)

🔒 **Manifest V3**: Scoped permissions (`storage`, `activeTab`, `scripting`) and host permissions (`api.frankfurter.dev`, `open.er-api.com`)


**📸 Screenshots:**
-------------------
<img width="496" height="546" alt="image" src="https://github.com/user-attachments/assets/f8797d6a-2f84-48c8-9ae3-9528ff2e2623" />

**🛠️ Technologies Used:**
-------------------------
HTML, CSS (Custom Properties, Light/Dark themes), Vanilla JavaScript (ES Modules)

Chrome Extension APIs (Manifest V3, `chrome.storage.sync`, `chrome.storage.local`, `chrome.tabs`, `chrome.scripting`, `commands`)

Frankfurter v2 API (`api.frankfurter.dev`) & Open Exchange Rates API (`open.er-api.com`)


**📄 Changelog:**
-----------------

### v3.0.1
- Fixed 7-day / 30-day trend percentage direction so each target row measures the target currency's value change against the base currency (e.g., `USD → ILS` shows `▼ -5.5%` when ILS weakens against USD), with clearer pair tooltips

### v3.0.0
- **Dynamic Target Rows & Drag Reordering**: Added support for `1–5` customizable target currency rows with `+ Add currency`, per-row remove buttons, and drag-handle reordering
- **Searchable Currency Dropdown**: Replaced native `<select>` elements with a searchable, keyboard-navigable currency picker featuring **Recent** and **Major & Popular** (`USD`, `EUR`, `GBP`, `JPY`, `CHF`, `ILS`) sections
- **Inline Math Expressions**: Added a CSP-safe arithmetic parser (`+`, `-`, `*`, `/`, parentheses) in base and target inputs
- **7-Day / 30-Day Rate Trend Badges**: Added parallel historical rate fetching from Frankfurter v2 with clickable `7d` / `30d` toggle badges and detailed tooltips on every target row
- **Cross-Device Sync**: Migrated user preferences (currencies, row order, recents, commission, theme, trend period) to `chrome.storage.sync` with automatic fallback migration from legacy `chrome.storage.local` preferences
- **UI & UX Overhaul**: Widened popup to `396px` with card layout, Light/Dark theme toggle, localized currency name subtitles (`Intl.DisplayNames`), fallback currency code badges, per-row unit rate + commission breakdown, copy-to-clipboard buttons, bidirectional input editing, horizontal commission slider + quick-toggle preset chips (`1%`, `2%`, `2.5%`, `3%`), separate **Refresh** vs **Reset** controls, and `DD-MM-YYYY` dates
- **Page Selection Auto-Fill & Shortcut**: Added `activeTab` + `scripting` page-selection detection (`$`, `€`, `£`, `₪`, ISO codes, and US/European number formats), default `1` focused & selected fallback, and `Alt+Shift+C` `_execute_action` command

### v2.7.0
- **Frankfurter v2 Migration & Cache TTL**: Migrated primary endpoint to `https://api.frankfurter.dev/v2/rates?base=USD`, replaced UTC-date caching with a 4-hour TTL (`fetchedAt`) using MV3 Promises, refreshed offline `defaultRates`, and removed retired `BGN`
- **160+ Currencies & Formatting Fixes**: Added safe missing-flag handling (`FLAG_CODES`), removed the suffix-locale spacing regex and premature 2-decimal rounding, added `Intl.NumberFormat` fallback for non-ISO/crypto codes, and guarded empty/unloaded calculations
- **Stability, Locale & Accessibility**: Fixed Reset variable shadowing and async storage races, updated locale detection to check region before language via `Intl.Locale` with deduplicated default targets, moved preference writes out of `calculateRates()`, updated manifest icon sizes (`16`, `32`, `48`, `128`), and replaced clickable swap images with accessible `<button>` controls

### v2.06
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
