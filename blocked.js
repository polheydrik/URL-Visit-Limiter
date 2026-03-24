document.addEventListener('DOMContentLoaded', () => {
    // parse the query parameters from the URL
    const urlParams = new URLSearchParams(window.location.search);
    const attemptedUrl = urlParams.get('url');
    const matchedPattern = urlParams.get('pattern');

    // get the display elements
    const urlDisplay = document.getElementById('url-display');
    const patternDisplay = document.getElementById('pattern-display');

    if (attemptedUrl) {
        urlDisplay.textContent = attemptedUrl;
    } else {
        urlDisplay.textContent = 'Unknown URL';
    }

    if (matchedPattern) {
        patternDisplay.textContent = matchedPattern;
    } else {
        patternDisplay.textContent = 'Unknown Pattern';
    }
});