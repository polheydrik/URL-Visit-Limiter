# URL Visit Limiter

**URL Visit Limiter** is a productivity-focused Chrome Extension that allows you to control your digital habits by limiting how many times you can visit specific websites within a given period. Unlike simple site blockers, this tool allows for a set number of "allowances" before blocking access, with customizable reset schedules.

## Features

-   **Regex Matching:** Target specific sub-pages or entire domains using powerful JavaScript Regular Expressions.
-   **Visit Quotas:** Set a maximum number of visits permitted per rule.
-   **Flexible Resets:** Define multiple times throughout the day (in 24-hour format) when your visit count should reset to zero.
-   **Real-time Tracking:** See your current visit count directly in the settings dashboard.
-   **Toggleable Rules:** Enable or disable limits on the fly without deleting your configurations.
-   **Custom Block Page:** A clean, non-intrusive landing page that informs you which rule was triggered and when to expect a reset.

## Installation

Since this extension is in development format, you can install it as an "Unpacked" extension:

1.  **Download the source code** and ensure all files are in a folder named `url-visit-limiter`.
2.  Open Google Chrome and navigate to `chrome://extensions/`.
3.  Enable **"Developer mode"** using the toggle in the top-right corner.
4.  Click the **"Load unpacked"** button.
5.  Select the `url-visit-limiter` folder.
6.  The extension icon should now appear in your extension bar.

## How to Use

### 1. Accessing Settings
- Navigate to `chrome://extensions/`
- Find the extension and select **"Details"**
- Select **"Extension Options"** to go to the Options Page

### 2. Adding a Rule
-   **URL Regex Pattern:** Enter a pattern to match. 
    -   *Example (Facebook):* `.*facebook\.com.*`
    -   *Example (YouTube Shorts):* `.*youtube\.com/shorts.*`
-   **Visit Limit:** How many times you are allowed to load/refresh the matching URL.
-   **Reset Times:** Enter comma-separated times in 24-hour format (HH:MM).
    -   *Example:* `09:00, 13:00, 21:00` will reset your count three times a day.

### 3. Being Blocked
Once your limit is reached, any further navigation to the matched URL will redirect you to an internal `blocked.html` page. The background script will continue to monitor the time and will unblock the site automatically once the next scheduled reset time passes.

## Technical Details

-   **Background Logic (`background.js`):** Uses `chrome.webNavigation.onBeforeNavigate` to intercept requests before they load. It increments the counter in `chrome.storage.local`.
-   **Alarm System:** Uses `chrome.alarms` to run a "Reset Checker" every minute. It also performs a "lazy check" every time you navigate to a site to ensure counts are reset even if the browser was closed during a scheduled reset time.
-   **Storage:** All rules and counts are persisted using `chrome.storage.local`.
-   **UI:** The options page uses a template-based rendering system and listens for storage changes to update the "Current Count" in real-time.


## License
This project is open-source and free to use. Feel free to modify it to suit your personal productivity needs.