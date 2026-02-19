// Instagram Live Comment Capture - Content Script

let comments = [];
let profilePhotos = {}; // username -> base64, stored separately to save space
let isCapturing = false;
let observer = null;
let saveTimeout = null;
let photoSaveTimeout = null;

// Storage write debouncing - save at most once per second
const SAVE_DELAY = 1000;

// Cache for profile photos (bounded to avoid memory leaks)
const MAX_PHOTO_CACHE = 200;
let photoCache = new Map();

// Convert image URL to base64 data URL
async function imageUrlToBase64(url) {
  try {
    // Check cache first
    if (photoCache.has(url)) {
      return photoCache.get(url);
    }

    const response = await fetch(url);
    const blob = await response.blob();

    // Skip images larger than 100KB to prevent storage bloat
    if (blob.size > 100000) {
      return '';
    }

    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    // Evict oldest entry if cache is full
    if (photoCache.size >= MAX_PHOTO_CACHE) {
      const firstKey = photoCache.keys().next().value;
      photoCache.delete(firstKey);
    }

    // Cache the result
    photoCache.set(url, base64);
    return base64;
  } catch (error) {
    console.error('Error converting image to base64:', error);
    return '';
  }
}

// Load saved comments and photos from storage, migrate old format if needed
chrome.storage.local.get(['capturedComments', 'profilePhotos', 'isCapturing'], (result) => {
  comments = result.capturedComments || [];
  profilePhotos = result.profilePhotos || {};
  isCapturing = result.isCapturing || false;

  // Migrate old format: extract inline profilePhoto into separate map
  let migrated = false;
  for (let i = 0; i < comments.length; i++) {
    if (comments[i].profilePhoto) {
      if (!profilePhotos[comments[i].username]) {
        profilePhotos[comments[i].username] = comments[i].profilePhoto;
      }
      delete comments[i].profilePhoto;
      migrated = true;
    }
  }
  if (migrated) {
    chrome.storage.local.set({ capturedComments: comments, profilePhotos: profilePhotos });
    console.log('Migrated profile photos to separate storage');
  }

  if (isCapturing) {
    startCapturing();
  }
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'startCapture') {
    startCapturing();
    sendResponse({ success: true });
  } else if (request.action === 'stopCapture') {
    stopCapturing();
    sendResponse({ success: true });
  } else if (request.action === 'getComments') {
    sendResponse({ comments: comments });
  } else if (request.action === 'clearComments') {
    comments = [];
    profilePhotos = {};
    photoCache.clear();
    chrome.storage.local.set({ capturedComments: [], profilePhotos: {} });
    sendResponse({ success: true });
  }
  return true;
});

async function startCapturing() {
  isCapturing = true;
  chrome.storage.local.set({ isCapturing: true });
  
  // Find the main comments container
  // Look for the scrollable section that contains all the x17y8kql divs
  let commentContainer = document.querySelector('section');
  
  // Try to find a more specific container
  const sections = document.querySelectorAll('section');
  for (const section of sections) {
    if (section.querySelector('div.x17y8kql')) {
      commentContainer = section;
      console.log('Found comment container with x17y8kql children');
      break;
    }
  }
  
  if (!commentContainer) {
    console.error('Could not find comment container');
    return;
  }
  
  console.log('Instagram Live Comment Capture: Started capturing');
  console.log('Watching container:', commentContainer);
  
  // Set up MutationObserver to watch for new comments
  observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === 1) { // Element node
          // Check if the node itself or its children contain comments
          if (node.classList && node.classList.contains('x17y8kql')) {
            extractComment(node);
          } else if (node.querySelector) {
            const comments = node.querySelectorAll('div.x17y8kql');
            comments.forEach(comment => extractComment(comment));
          }
        }
      });
    });
  });
  
  // Start observing
  observer.observe(commentContainer, {
    childList: true,
    subtree: true
  });
  
  // Also capture existing comments
  await captureExistingComments(commentContainer);
}

function stopCapturing() {
  isCapturing = false;
  chrome.storage.local.set({ isCapturing: false });
  
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  
  console.log('Instagram Live Comment Capture: Stopped capturing');
}

async function captureExistingComments(container) {
  // Each comment is in a div with class x17y8kql
  const commentElements = container.querySelectorAll('div.x17y8kql');
  console.log('Found existing comment elements:', commentElements.length);
  
  // Process comments one at a time to avoid overwhelming the browser
  for (const element of commentElements) {
    await extractComment(element);
  }
}

async function extractComment(element) {
  try {
    // Check if this element or its children have the comment structure
    let commentElement = element;
    if (!element.classList.contains('x17y8kql')) {
      commentElement = element.querySelector('div.x17y8kql');
    }

    if (!commentElement) {
      return; // Not a comment element
    }

    // Get username first - it's in a span with class _ap3a but NOT _aadf
    let username = '';
    const allSpans = commentElement.querySelectorAll('span._ap3a');
    for (const span of allSpans) {
      if (!span.classList.contains('_aadf') && span.innerText.trim()) {
        username = span.innerText.trim();
        break;
      }
    }

    // Get comment text - it's in a span with both _ap3a and _aadf classes
    let text = '';
    const textSpan = commentElement.querySelector('span._ap3a._aadf');
    if (textSpan) {
      text = textSpan.innerText.trim();
    }

    // Filter out empty or duplicate comments
    if (text && text.length > 0 && username && !isDuplicate(username, text)) {
      // Get profile photo only if we don't already have one for this user
      if (!profilePhotos[username]) {
        const imgElement = commentElement.querySelector('img[alt*="profile picture"]');
        if (imgElement && imgElement.src) {
          const photo = await imageUrlToBase64(imgElement.src);
          if (photo) {
            profilePhotos[username] = photo;
            saveProfilePhotos();
          }
        }
      }

      const comment = {
        username: username,
        text: text,
        timestamp: new Date().toISOString(),
        captured: new Date().toLocaleString()
      };

      comments.push(comment);
      saveComments();
    }
  } catch (error) {
    console.error('Error extracting comment:', error);
  }
}

function isDuplicate(username, text) {
  // Check last 50 comments to avoid duplicates
  const recentComments = comments.slice(-50);
  return recentComments.some(c => 
    c.username === username && c.text === text
  );
}

function saveComments() {
  // Debounce saves to reduce storage writes
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    chrome.storage.local.set({ capturedComments: comments }, () => {
      if (chrome.runtime.lastError) {
        console.error('Storage error:', chrome.runtime.lastError);

        // Handle quota exceeded
        if (chrome.runtime.lastError.message.includes('QUOTA')) {
          console.error('Storage quota exceeded! Please export and clear comments.');
          stopCapturing();
        }
      } else {
        checkStorageQuota();
      }
    });
  }, SAVE_DELAY);
}

function saveProfilePhotos() {
  // Debounce photo saves separately
  clearTimeout(photoSaveTimeout);
  photoSaveTimeout = setTimeout(() => {
    chrome.storage.local.set({ profilePhotos: profilePhotos }, () => {
      if (chrome.runtime.lastError) {
        console.error('Photo storage error:', chrome.runtime.lastError);
      }
    });
  }, SAVE_DELAY);
}

// Monitor storage quota and warn user
function checkStorageQuota() {
  chrome.storage.local.getBytesInUse(null, (bytes) => {
    const quota = 10485760; // 10 MB
    const usagePercent = (bytes / quota) * 100;

    if (usagePercent > 90) {
      console.warn(`Storage ${usagePercent.toFixed(1)}% full (${bytes.toLocaleString()} bytes)`);
    }
  });
}

// Add visual indicator when capturing
function showCaptureIndicator() {
  const indicator = document.createElement('div');
  indicator.id = 'ig-capture-indicator';
  indicator.style.cssText = `
    position: fixed;
    top: 10px;
    right: 10px;
    background: #ff4444;
    color: white;
    padding: 8px 12px;
    border-radius: 4px;
    font-family: Arial;
    font-size: 12px;
    z-index: 999999;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
  `;
  indicator.textContent = '🔴 Capturing Comments';
  document.body.appendChild(indicator);
}

function removeCaptureIndicator() {
  const indicator = document.getElementById('ig-capture-indicator');
  if (indicator) {
    indicator.remove();
  }
}

// Show/hide indicator based on capture state
if (isCapturing) {
  showCaptureIndicator();
}

chrome.runtime.onMessage.addListener((request) => {
  if (request.action === 'startCapture') {
    showCaptureIndicator();
  } else if (request.action === 'stopCapture') {
    removeCaptureIndicator();
  }
});