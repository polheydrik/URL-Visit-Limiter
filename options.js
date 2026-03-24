document.addEventListener('DOMContentLoaded', loadRules);

const rulesUl = document.getElementById('rules-ul');
const ruleTemplate = document.querySelector('.rule-item-template');
const noRulesMessage = document.getElementById('no-rules-message');
const formTitle = document.getElementById('form-title');
const editRuleIdInput = document.getElementById('edit-rule-id');
const patternInput = document.getElementById('pattern');
const limitInput = document.getElementById('limit');
const resetTimesInput = document.getElementById('reset-times');
const saveButton = document.getElementById('save-rule-button');
const cancelButton = document.getElementById('cancel-edit-button');
const errorMessage = document.getElementById('error-message');

saveButton.addEventListener('click', handleSaveRule);
cancelButton.addEventListener('click', cancelEdit);

let currentRules = [];

// Listener for Storage Changes
// this will react to changes made by the background script (like resets)
chrome.storage.onChanged.addListener((changes, namespace) => {
    // check if the 'rules' in 'local' storage have changed
    if (namespace === 'local' && changes.rules) {
        console.log('Storage changed, rules possibly updated in background.');
        // update the local copy of rules in the options page
        currentRules = changes.rules.newValue || [];
        // re-render the list to reflect the latest data (including reset counts)
        renderRules();
         // optional: ff a rule being edited was deleted/modified externally, reset form
        const editingId = editRuleIdInput.value;
        if (editingId && !currentRules.some(rule => rule.id === editingId)) {
            console.log("Currently edited rule seems to have been modified/deleted externally, resetting form.");
            resetForm();
        }
    }
});
// End of New Listener

async function loadRules() {
    const result = await chrome.storage.local.get(['rules']);
    currentRules = result.rules || [];
    renderRules();
    resetForm(); // ensure form is in "Add New" state initially
}

function renderRules() {
    // clear previous list items except the template
    rulesUl.querySelectorAll('li:not(.rule-item-template)').forEach(li => li.remove());

    if (currentRules.length === 0) {
        noRulesMessage.style.display = 'block';
    } else {
        noRulesMessage.style.display = 'none';
        currentRules.forEach(rule => {
            const li = ruleTemplate.cloneNode(true);
            li.classList.remove('rule-item-template');
            li.style.display = ''; // make it visible
            li.dataset.ruleId = rule.id; // store ID for easy access

            li.querySelector('.pattern').textContent = `Pattern: ${rule.pattern}`;
            li.querySelector('.limit').textContent = `Limit: ${rule.limit}`;
            li.querySelector('.reset-times').textContent = `Resets: ${rule.resetTimes.join(', ') || 'None'}`;

            // This line already correctly handles 0, the issue was when renderRules was called.
            // It uses '|| 0' as a fallback, but if rule.currentCount is actually 0, it will use 0.
            li.querySelector('.current-count').textContent = `(Current: ${rule.currentCount ?? 0})`; // use nullish coalescing for robustness

            const toggle = li.querySelector('.enable-toggle');
            toggle.checked = rule.isEnabled;
            // remove previous listener before adding a new one to prevent duplicates if re-rendering often
            toggle.replaceWith(toggle.cloneNode(true)); // simple way to remove listeners
            li.querySelector('.enable-toggle').addEventListener('change', () => toggleRule(rule.id));


            const editButton = li.querySelector('.edit-button');
             editButton.replaceWith(editButton.cloneNode(true));
            li.querySelector('.edit-button').addEventListener('click', () => startEditRule(rule.id));

            const deleteButton = li.querySelector('.delete-button');
            deleteButton.replaceWith(deleteButton.cloneNode(true));
            li.querySelector('.delete-button').addEventListener('click', () => deleteRule(rule.id));


            rulesUl.appendChild(li);
        });
    }
}

function validateInput(pattern, limitStr, resetTimesStr) {
    errorMessage.textContent = ''; // clear previous errors

    // validate Regex
    if (!pattern) {
        errorMessage.textContent = 'Regex pattern cannot be empty.';
        return false;
    }
    try {
        new RegExp(pattern);
    } catch (e) {
        errorMessage.textContent = 'Invalid Regex pattern: ' + e.message;
        return false;
    }

    // validate Limit
    const limit = parseInt(limitStr, 10);
    if (isNaN(limit) || limit < 1) {
        errorMessage.textContent = 'Visit limit must be a number greater than 0.';
        return false;
    }

    // validate Reset Times Format (basic check)
    const resetTimes = resetTimesStr.split(',')
        .map(t => t.trim())
        .filter(t => t !== ''); // Remove empty strings

    const timeRegex = /^(?:[01]\d|2[0-3]):[0-5]\d$/; // HH:MM format
    for (const time of resetTimes) {
        if (!timeRegex.test(time)) {
            errorMessage.textContent = `Invalid time format: "${time}". Use HH:MM, comma-separated.`;
            return false;
        }
    }
     // sort times for consistency
    resetTimes.sort();

    return { pattern, limit, resetTimes }; // return parsed values
}


async function handleSaveRule() {
    const pattern = patternInput.value.trim();
    const limitStr = limitInput.value;
    const resetTimesStr = resetTimesInput.value.trim();
    const ruleId = editRuleIdInput.value; // check if we are editing

    const validated = validateInput(pattern, limitStr, resetTimesStr);
    if (!validated) {
        return; // validation failed, error message is shown
    }

    const { limit, resetTimes } = validated;

    // prevent duplicate patterns 
    const isDuplicate = currentRules.some(
        r => r.pattern === pattern && r.id !== ruleId // Check others if editing, all if adding
    );
    if (isDuplicate) {
        errorMessage.textContent = 'A rule with this exact pattern already exists.';
        return;
    }


    if (ruleId) {
        // editing existing rule
        const ruleIndex = currentRules.findIndex(r => r.id === ruleId);
        if (ruleIndex > -1) {
            currentRules[ruleIndex].pattern = pattern;
            currentRules[ruleIndex].limit = limit;
            currentRules[ruleIndex].resetTimes = resetTimes;
            // isEnabled, currentCount, lastResetTimestamp are preserved
            console.log(`Rule ${ruleId} updated.`);
        } else {
             console.error(`Rule with ID ${ruleId} not found for editing.`);
             errorMessage.textContent = "Error: Could not find the rule to update.";
             return; // stop execution if rule not found
        }
    } else {
        // adding new rule
        const newRule = {
            id: `rule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`, // unique ID
            pattern: pattern,
            limit: limit,
            resetTimes: resetTimes,
            currentCount: 0, // start count at 0
            lastResetTimestamp: 0, // initialize reset timestamp
            isEnabled: true // default to enabled
        };
        currentRules.push(newRule);
        console.log(`New rule added with ID ${newRule.id}`);
    }

    // save the potentially modified currentRules array back to storage
    // the storage.onChanged listener will then trigger renderRules automatically
    try {
        await chrome.storage.local.set({ rules: currentRules });
        resetForm();
    } catch (error) {
         console.error("Error saving rules:", error);
         errorMessage.textContent = "Error saving rules to storage.";
    }
}

function startEditRule(ruleId) {
    const rule = currentRules.find(r => r.id === ruleId);
    if (!rule) return;

    formTitle.textContent = 'Edit Rule';
    editRuleIdInput.value = rule.id;
    patternInput.value = rule.pattern;
    limitInput.value = rule.limit;
    resetTimesInput.value = rule.resetTimes.join(',');
    saveButton.textContent = 'Update Rule';
    cancelButton.style.display = 'inline-block';
    errorMessage.textContent = ''; // clear errors
    window.scrollTo(0, document.body.scrollHeight); // scroll to form
}

function cancelEdit() {
    resetForm();
}

function resetForm() {
    formTitle.textContent = 'Add New Rule';
    editRuleIdInput.value = '';
    patternInput.value = '';
    limitInput.value = 5; // default limit
    resetTimesInput.value = '';
    saveButton.textContent = 'Save Rule';
    cancelButton.style.display = 'none';
    errorMessage.textContent = '';
     patternInput.focus(); // focus pattern field for new rule
}

async function deleteRule(ruleId) {
    const ruleToDelete = currentRules.find(r => r.id === ruleId);
    if (!ruleToDelete) return;

    if (!confirm(`Are you sure you want to delete the rule for pattern:\n${ruleToDelete.pattern}?`)) {
        return;
    }

    currentRules = currentRules.filter(r => r.id !== ruleId);
    // save the modified array - storage listener will update UI
    await chrome.storage.local.set({ rules: currentRules });

    // ff the deleted rule was being edited, reset form
     if (editRuleIdInput.value === ruleId) {
        resetForm();
    }
}

async function toggleRule(ruleId) {
    const ruleIndex = currentRules.findIndex(r => r.id === ruleId);
    if (ruleIndex > -1) {
        currentRules[ruleIndex].isEnabled = !currentRules[ruleIndex].isEnabled;
        console.log(`Rule ${ruleId} toggled to ${currentRules[ruleIndex].isEnabled}`);
        // save the modified array - storage listener will update UI
        await chrome.storage.local.set({ rules: currentRules });
    }
}