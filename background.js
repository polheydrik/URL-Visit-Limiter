// Initialization
chrome.runtime.onInstalled.addListener(() => {
  console.log("URL Visit Limiter Installed/Updated.");
  // initialize storage if it doesn't exist
  chrome.storage.local.get(['rules'], (result) => {
    if (!result.rules) {
      chrome.storage.local.set({ rules: [] });
      console.log("Initialized empty ruleset.");
    }
  });
  // Setup periodic check for resets (e.g., every minute)
  chrome.alarms.create('resetChecker', { periodInMinutes: 1 });
  console.log("Reset checker alarm created.");
});

// trigger reset check immediately on browser startup as well
chrome.runtime.onStartup.addListener(() => {
    console.log("Browser started, running initial reset check.");
    checkAndResetCounts();
});


// Core Logic: Visit Tracking & Blocking
chrome.webNavigation.onBeforeNavigate.addListener(async (details) => {
  // ignore non-tab navigations, browser internal pages, and sub-frame navigations
  if (details.frameId !== 0 || details.url.startsWith('chrome:') || details.url.startsWith('about:') || !details.url.startsWith('http')) {
    return;
  }

  const { rules } = await chrome.storage.local.get(['rules']);
  if (!rules || rules.length === 0) {
    return; // no rules defined
  }

  let ruleModified = false;
  let blockNavigation = false;
  let blockingRulePattern = null;

  for (const rule of rules) {
    if (!rule.isEnabled) continue;

    try {
      const regex = new RegExp(rule.pattern);
      if (regex.test(details.url)) {
        console.log(`URL ${details.url} matches pattern ${rule.pattern}`);

        // Check if a reset is overdue before incrementing/blocking
        // (Handles cases where the alarm hasn't run yet but should have)
        const needsReset = await checkSingleRuleReset(rule, Date.now());
        if (needsReset) {
            console.log(`Resetting count for rule ${rule.pattern} before navigation check.`);
            rule.currentCount = 0;
            rule.lastResetTimestamp = Date.now();
            ruleModified = true;
        }

        // Check limit after potential reset
        if (rule.currentCount >= rule.limit) {
          console.log(`Limit reached for ${rule.pattern}. Blocking navigation to ${details.url}`);
          blockNavigation = true;
          blockingRulePattern = rule.pattern;
          break; // Stop checking other rules once one blocks
        } else {
          // Increment count
          rule.currentCount++;
          ruleModified = true;
          console.log(`Incremented count for ${rule.pattern} to ${rule.currentCount}/${rule.limit}`);
          // Don't break here, allow multiple rules to potentially track the same URL if needed,
          // but only the first one reaching its limit will block.
        }
      }
    } catch (e) {
      console.error(`Invalid regex pattern in rule: ${rule.pattern}`, e);
    }
  }

  // update storage if any rule's count was modified or reset
  if (ruleModified) {
    await chrome.storage.local.set({ rules });
  }

  // perform blocking if needed
  if (blockNavigation) {
    const blockedUrl = chrome.runtime.getURL('blocked.html') +
                       `?url=${encodeURIComponent(details.url)}&pattern=${encodeURIComponent(blockingRulePattern)}`;
    try {
        await chrome.tabs.update(details.tabId, { url: blockedUrl });
    } catch (error) {
        // handle potential errors like the tab being closed before update completes
        if (error.message.includes("No tab with id")) {
            console.log(`Tab ${details.tabId} closed before block redirect.`);
        } else {
            console.error("Error updating tab URL:", error);
        }
    }
  }
});


// Reset Logic
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'resetChecker') {
    console.log("Running scheduled reset check...");
    checkAndResetCounts();
  }
});

async function checkAndResetCounts() {
  const now = Date.now();
  const { rules } = await chrome.storage.local.get(['rules']);
  if (!rules) return;

  let rulesModified = false;

  for (const rule of rules) {
    if (!rule.isEnabled || !rule.resetTimes || rule.resetTimes.length === 0) {
        continue;
    }

    const needsReset = await checkSingleRuleReset(rule, now);

    if (needsReset) {
      console.log(`Resetting count for rule ${rule.pattern} based on time.`);
      rule.currentCount = 0;
      rule.lastResetTimestamp = now; // use current time as the reset time
      rulesModified = true;
    }
  }

  if (rulesModified) {
    await chrome.storage.local.set({ rules });
    console.log("Rules updated after reset check.");
  } else {
    console.log("No rules needed resetting.");
  }
}

// helper to check if a single rule needs resetting
async function checkSingleRuleReset(rule, currentTime) {
    const lastResetTime = rule.lastResetTimestamp || 0; // default to 0 if never reset

    // find the most recent reset time that should have occurred
    let mostRecentScheduledReset = 0;
    const today = new Date(currentTime);
    today.setSeconds(0, 0); // zero out seconds/ms for comparison

    const yesterday = new Date(currentTime);
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setSeconds(0, 0);

    for (const timeStr of rule.resetTimes) {
        const [hours, minutes] = timeStr.split(':').map(Number);
        if (isNaN(hours) || isNaN(minutes)) continue; // skip invalid time formats

        const todayResetTime = new Date(today);
        todayResetTime.setHours(hours, minutes);

        const yesterdayResetTime = new Date(yesterday);
        yesterdayResetTime.setHours(hours, minutes);

        // check if today's reset time has passed
        if (currentTime >= todayResetTime.getTime()) {
            mostRecentScheduledReset = Math.max(mostRecentScheduledReset, todayResetTime.getTime());
        }
        // if today's hasn't passed, check yesterday's (covers checks happening after midnight but before the first reset of the day)
        else if (currentTime >= yesterdayResetTime.getTime()) {
             mostRecentScheduledReset = Math.max(mostRecentScheduledReset, yesterdayResetTime.getTime());
        }
         // consider yesterday's reset time if it's relevant (edge case for checks very early in the morning)
        if (yesterdayResetTime.getTime() > mostRecentScheduledReset && currentTime >= yesterdayResetTime.getTime()) {
             mostRecentScheduledReset = Math.max(mostRecentScheduledReset, yesterdayResetTime.getTime());
        }
    }

    // reset if a scheduled reset time has passed since the last actual reset
    if (mostRecentScheduledReset > lastResetTime) {
        return true; // Needs reset
    }

    return false; // Does not need reset
}

console.log("Background script loaded and listeners attached.");