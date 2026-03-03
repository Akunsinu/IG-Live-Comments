// Popup script for Instagram Live Comment Capture

document.addEventListener('DOMContentLoaded', () => {
  const PASSWORD = 'MM777*#';

  // Password screen elements
  const passwordScreen = document.getElementById('passwordScreen');
  const mainContent = document.getElementById('mainContent');
  const passwordInput = document.getElementById('passwordInput');
  const unlockBtn = document.getElementById('unlockBtn');
  const passwordError = document.getElementById('passwordError');

  // Check if already authenticated in this session
  chrome.storage.session.get(['isAuthenticated'], (result) => {
    if (result.isAuthenticated) {
      showMainContent();
    }
  });

  // Password authentication
  unlockBtn.addEventListener('click', checkPassword);
  passwordInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      checkPassword();
    }
  });

  function checkPassword() {
    if (passwordInput.value === PASSWORD) {
      // Store authentication in session storage (clears when browser closes)
      chrome.storage.session.set({ isAuthenticated: true }, () => {
        showMainContent();
      });
    } else {
      passwordError.style.display = 'block';
      passwordInput.value = '';
      passwordInput.focus();
    }
  }

  function showMainContent() {
    passwordScreen.style.display = 'none';
    mainContent.style.display = 'block';
    initializeExtension();
  }

  function initializeExtension() {
    const startBtn = document.getElementById('startBtn');
    const stopBtn = document.getElementById('stopBtn');
    const exportBtn = document.getElementById('exportBtn');
    const exportHtmlBtn = document.getElementById('exportHtmlBtn');
    const exportCsvBtn = document.getElementById('exportCsvBtn');
    const clearBtn = document.getElementById('clearBtn');
    const statusEl = document.getElementById('status');
    const commentCountEl = document.getElementById('commentCount');
    const commentsPreviewEl = document.getElementById('commentsPreview');

    // Cached profile photos (username -> base64)
    let cachedPhotos = {};

    // Track state to prevent unnecessary re-renders
    let lastCommentCount = 0;
    let lastIsCapturing = false;
    let updateTimeout = null;
    let refreshIntervalId = null;

    // Load current state
    loadState();

  // Event listeners
  startBtn.addEventListener('click', startCapture);
  stopBtn.addEventListener('click', stopCapture);
  exportBtn.addEventListener('click', exportAllAsImages);
  exportHtmlBtn.addEventListener('click', exportHtml);
  exportCsvBtn.addEventListener('click', exportCsv);
  clearBtn.addEventListener('click', clearComments);

  // Adaptive refresh interval based on comment count
  function startRefreshing() {
    chrome.storage.local.get(['capturedComments'], (result) => {
      const comments = result.capturedComments || [];
      const interval = getRefreshInterval(comments.length);

      if (refreshIntervalId) clearInterval(refreshIntervalId);
      refreshIntervalId = setInterval(() => {
        loadState();
        // Re-evaluate interval when comment count changes significantly
        chrome.storage.local.get(['capturedComments'], (r) => {
          const newInterval = getRefreshInterval((r.capturedComments || []).length);
          if (newInterval !== interval) {
            startRefreshing(); // Restart with new interval
          }
        });
      }, interval);
    });
  }

  function getRefreshInterval(commentCount) {
    if (commentCount < 100) return 1000;
    if (commentCount < 500) return 2000;
    return 3000;
  }

  startRefreshing();
  
  function loadState() {
    // Clear any pending update
    if (updateTimeout) {
      clearTimeout(updateTimeout);
    }

    // Check if on Instagram page
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0] && (!tabs[0].url || !tabs[0].url.includes('instagram.com'))) {
        showNotOnInstagram();
        return;
      }

      // Single source of truth: chrome.storage.local
      chrome.storage.local.get(['isCapturing', 'capturedComments', 'profilePhotos'], (result) => {
        const comments = result.capturedComments || [];
        const isCapturing = result.isCapturing || false;
        cachedPhotos = result.profilePhotos || {};

        // Debounce: wait 100ms before updating UI to prevent flashing
        updateTimeout = setTimeout(() => {
          updateUIIfChanged(comments, isCapturing);
        }, 100);
      });
    });
  }

  function updateUIIfChanged(comments, isCapturing) {
    // Only update if something actually changed
    let hasChanges = false;

    if (comments.length !== lastCommentCount) {
      lastCommentCount = comments.length;
      hasChanges = true;
    }

    if (isCapturing !== lastIsCapturing) {
      lastIsCapturing = isCapturing;
      updateStatus(isCapturing);
    }

    // Only update UI if count changed
    if (hasChanges) {
      updateUI(comments);
    }
  }
  
  function updateUI(comments) {
    commentCountEl.textContent = comments.length;
    
    if (comments.length === 0) {
      commentsPreviewEl.innerHTML = '<div class="empty-state">No comments captured yet</div>';
      return;
    }
    
    // Show last 20 comments
    const recentComments = comments.slice(-20).reverse();
    
    commentsPreviewEl.innerHTML = recentComments.map(comment => {
      const photo = comment.profilePhoto || cachedPhotos[comment.username] || '';
      return `
      <div class="comment">
        ${photo ? `<img src="${escapeHtml(photo)}" class="comment-avatar" alt="${escapeHtml(comment.username)}">` : '<div class="comment-avatar"></div>'}
        <div class="comment-content">
          <div class="comment-username">@${escapeHtml(comment.username)}</div>
          <div class="comment-text">${escapeHtml(comment.text)}</div>
          <div class="comment-time">${comment.captured}</div>
        </div>
      </div>
    `;
    }).join('');
  }
  
  function updateStatus(isCapturing) {
    if (isCapturing) {
      statusEl.textContent = 'Capturing';
      statusEl.className = 'status capturing';
      startBtn.disabled = true;
      stopBtn.disabled = false;
    } else {
      statusEl.textContent = 'Stopped';
      statusEl.className = 'status stopped';
      startBtn.disabled = false;
      stopBtn.disabled = true;
    }
  }
  
  function startCapture() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0].url || !tabs[0].url.includes('instagram.com')) {
        alert('Please navigate to Instagram first!');
        return;
      }
      
      chrome.tabs.sendMessage(tabs[0].id, { action: 'startCapture' }, (response) => {
        if (chrome.runtime.lastError) {
          alert('Please refresh the Instagram page and try again.');
          return;
        }
        loadState();
      });
    });
  }
  
  function stopCapture() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, { action: 'stopCapture' }, (response) => {
        if (chrome.runtime.lastError) {
          // If content script isn't loaded, just update storage
          chrome.storage.local.set({ isCapturing: false });
        }
        loadState();
      });
    });
  }
  
  // Merge profile photos into comments for export
  function mergePhotos(comments, photos) {
    return comments.map(c => ({
      ...c,
      profilePhoto: c.profilePhoto || photos[c.username] || ''
    }));
  }

  async function exportAllAsImages() {
    chrome.storage.local.get(['capturedComments', 'profilePhotos'], async (result) => {
      const comments = mergePhotos(result.capturedComments || [], result.profilePhotos || {});

      if (comments.length === 0) {
        alert('No comments to export');
        return;
      }

      exportBtn.disabled = true;
      exportBtn.textContent = '⏳ Exporting...';

      const streamDate = comments[0] ? new Date(comments[0].timestamp).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
      const zip = new JSZip();
      const folder = zip.folder(`ig-live-comments-${streamDate}`);

      for (let i = 0; i < comments.length; i++) {
        const blob = await renderCommentToBlob(comments[i]);
        const sanitizedUsername = comments[i].username.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        folder.file(`${sanitizedUsername}-${streamDate}-${i + 1}.jpg`, blob);
        exportBtn.textContent = `⏳ ${i + 1}/${comments.length}`;
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ig-live-comments-${streamDate}.zip`;
      a.click();
      URL.revokeObjectURL(url);

      exportBtn.disabled = false;
      exportBtn.textContent = '📸 Export All Images';
    });
  }
  
  function renderCommentToBlob(comment) {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      canvas.width = 600;
      const padding = 30;
      const avatarSize = 50;
      const lineHeight = 24;

      ctx.font = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const words = comment.text.split(' ');
      const maxWidth = canvas.width - padding * 2 - avatarSize - 20;
      let lines = [];
      let currentLine = '';

      for (const word of words) {
        const testLine = currentLine + (currentLine ? ' ' : '') + word;
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxWidth && currentLine !== '') {
          lines.push(currentLine);
          currentLine = word;
        } else {
          currentLine = testLine;
        }
      }
      if (currentLine) lines.push(currentLine);

      const textHeight = lines.length * lineHeight;
      canvas.height = Math.max(padding * 2 + avatarSize + 20, padding * 2 + 20 + textHeight + 30);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#dbdbdb';
      ctx.lineWidth = 1;
      ctx.strokeRect(0, 0, canvas.width, canvas.height);

      const drawRest = () => {
        ctx.fillStyle = '#262626';
        ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(comment.username, padding + avatarSize + 15, padding + 20);

        ctx.fillStyle = '#8e8e8e';
        ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(comment.captured, padding + avatarSize + 15, padding + 38);

        ctx.fillStyle = '#262626';
        ctx.font = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        let yPos = padding + avatarSize + 30;
        for (const line of lines) {
          ctx.fillText(line, padding, yPos);
          yPos += lineHeight;
        }

        canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.95);
      };

      if (comment.profilePhoto) {
        const img = new Image();
        img.onload = () => {
          ctx.save();
          ctx.beginPath();
          ctx.arc(padding + avatarSize / 2, padding + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(img, padding, padding, avatarSize, avatarSize);
          ctx.restore();
          drawRest();
        };
        img.onerror = () => {
          ctx.fillStyle = '#dbdbdb';
          ctx.beginPath();
          ctx.arc(padding + avatarSize / 2, padding + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
          ctx.fill();
          drawRest();
        };
        img.src = comment.profilePhoto;
      } else {
        ctx.fillStyle = '#dbdbdb';
        ctx.beginPath();
        ctx.arc(padding + avatarSize / 2, padding + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
        ctx.fill();
        drawRest();
      }
    });
  }
  
  function exportHtml() {
    chrome.storage.local.get(['capturedComments', 'profilePhotos'], (result) => {
      const comments = mergePhotos(result.capturedComments || [], result.profilePhotos || {});

      if (comments.length === 0) {
        alert('No comments to export');
        return;
      }

      // Comments already have base64 photos from content script
      const html = generateHtmlViewer(comments);

      // Download file
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `instagram-live-comments-${new Date().toISOString().slice(0,10)}.html`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  function exportCsv() {
    chrome.storage.local.get(['capturedComments'], (result) => {
      const comments = result.capturedComments || [];  // CSV doesn't need photos

      if (comments.length === 0) {
        alert('No comments to export');
        return;
      }

      // Generate CSV content
      const csv = generateCsv(comments);

      // Download file
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `instagram-live-comments-${new Date().toISOString().slice(0,10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  function generateCsv(comments) {
    // CSV headers
    const headers = ['Username', 'Comment', 'Timestamp', 'Captured Date'];

    // Escape CSV field (handle quotes, commas, and newlines)
    const escapeCsvField = (field) => {
      if (field == null) return '';
      const str = String(field);
      // If field contains comma, quote, or newline, wrap in quotes and escape quotes
      if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
        return '"' + str.replace(/"/g, '""') + '"';
      }
      return str;
    };

    // Build CSV rows
    const rows = comments.map(comment => [
      escapeCsvField(comment.username),
      escapeCsvField(comment.text),
      escapeCsvField(comment.timestamp),
      escapeCsvField(comment.captured)
    ].join(','));

    // Combine headers and rows
    return [headers.join(','), ...rows].join('\n');
  }
  
  function generateHtmlViewer(comments) {
    const commentsJson = JSON.stringify(comments).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
    const streamDate = comments[0] ? new Date(comments[0].timestamp).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
    
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Instagram Live Comments - ${new Date().toLocaleDateString()}</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: #fafafa;
      padding: 20px;
      line-height: 1.5;
    }
    
    .container {
      max-width: 1200px;
      margin: 0 auto;
    }
    
    .main-panel {
      background: white;
      border-radius: 12px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      overflow: hidden;
      margin-bottom: 20px;
    }
    
    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      text-align: center;
    }
    
    .header h1 {
      font-size: 28px;
      margin-bottom: 10px;
    }
    
    .header p {
      opacity: 0.9;
      font-size: 14px;
    }
    
    .nav-tabs {
      display: flex;
      background: #f8f9fa;
      border-bottom: 2px solid #dbdbdb;
    }
    
    .nav-tab {
      flex: 1;
      padding: 15px;
      text-align: center;
      cursor: pointer;
      font-weight: 600;
      border: none;
      background: transparent;
      transition: all 0.2s;
    }
    
    .nav-tab:hover {
      background: #e9ecef;
    }
    
    .nav-tab.active {
      background: white;
      border-bottom: 3px solid #0095f6;
      color: #0095f6;
    }
    
    .tab-content {
      display: none;
    }
    
    .tab-content.active {
      display: block;
    }
    
    .stats {
      display: flex;
      justify-content: space-around;
      padding: 20px;
      background: #f8f9fa;
      border-bottom: 1px solid #dbdbdb;
    }
    
    .stat {
      text-align: center;
    }
    
    .stat-number {
      font-size: 24px;
      font-weight: 700;
      color: #262626;
    }
    
    .stat-label {
      font-size: 12px;
      color: #8e8e8e;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    
    .controls {
      padding: 20px;
      border-bottom: 1px solid #dbdbdb;
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    
    .search-box {
      flex: 1;
      min-width: 200px;
      padding: 10px 15px;
      border: 1px solid #dbdbdb;
      border-radius: 8px;
      font-size: 14px;
      outline: none;
    }
    
    .search-box:focus {
      border-color: #0095f6;
    }
    
    .btn {
      padding: 10px 20px;
      border: none;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
    }
    
    .btn-primary {
      background: #0095f6;
      color: white;
    }
    
    .btn-primary:hover {
      background: #0081d5;
    }
    
    .btn-secondary {
      background: #efefef;
      color: #262626;
    }
    
    .btn-secondary:hover {
      background: #dbdbdb;
    }
    
    .comments-list {
      padding: 20px;
      max-height: 600px;
      overflow-y: auto;
    }
    
    .comment {
      display: flex;
      gap: 12px;
      padding: 15px;
      border-radius: 8px;
      margin-bottom: 12px;
      background: #fafafa;
      transition: all 0.2s;
    }
    
    .comment:hover {
      background: #f0f0f0;
      transform: translateX(2px);
    }
    
    .comment-avatar {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      object-fit: cover;
      flex-shrink: 0;
      background: #dbdbdb;
      border: 2px solid white;
    }
    
    .comment-content {
      flex: 1;
      min-width: 0;
    }
    
    .comment-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 5px;
    }
    
    .comment-username {
      font-weight: 600;
      color: #262626;
      word-break: break-word;
    }
    
    .comment-time {
      color: #8e8e8e;
      font-size: 12px;
    }
    
    .comment-text {
      color: #262626;
      margin-bottom: 8px;
      word-break: break-word;
    }
    
    .comment-actions {
      display: flex;
      gap: 8px;
    }
    
    .comment-btn {
      padding: 4px 10px;
      font-size: 11px;
      border: 1px solid #dbdbdb;
      background: white;
      border-radius: 4px;
      cursor: pointer;
      transition: all 0.2s;
    }
    
    .comment-btn:hover {
      background: #f0f0f0;
    }
    
    .no-results {
      text-align: center;
      padding: 40px;
      color: #8e8e8e;
    }
    
    .sort-options {
      display: flex;
      gap: 5px;
      align-items: center;
    }
    
    .sort-btn {
      padding: 8px 12px;
      font-size: 12px;
      border: 1px solid #dbdbdb;
      background: white;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.2s;
    }
    
    .sort-btn.active {
      background: #0095f6;
      color: white;
      border-color: #0095f6;
    }
    
    .sort-btn:hover:not(.active) {
      background: #f0f0f0;
    }
    
    /* Analytics styles */
    .analytics-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 20px;
      padding: 20px;
    }
    
    .analytics-card {
      background: white;
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
    
    .analytics-card h3 {
      font-size: 18px;
      margin-bottom: 15px;
      color: #262626;
      border-bottom: 2px solid #0095f6;
      padding-bottom: 10px;
    }
    
    .leaderboard-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
      margin-bottom: 8px;
      background: #fafafa;
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.2s;
    }
    
    .leaderboard-item:hover {
      background: #f0f0f0;
      transform: translateX(3px);
    }
    
    .leaderboard-rank {
      font-size: 18px;
      font-weight: 700;
      color: #8e8e8e;
      min-width: 30px;
    }
    
    .leaderboard-rank.top1 { color: #FFD700; }
    .leaderboard-rank.top2 { color: #C0C0C0; }
    .leaderboard-rank.top3 { color: #CD7F32; }
    
    .leaderboard-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      object-fit: cover;
      background: #dbdbdb;
    }
    
    .leaderboard-info {
      flex: 1;
    }
    
    .leaderboard-username {
      font-weight: 600;
      color: #262626;
    }
    
    .leaderboard-count {
      font-size: 12px;
      color: #8e8e8e;
    }
    
    .leaderboard-badge {
      background: #0095f6;
      color: white;
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 600;
    }
    
    .chart-container {
      padding: 20px;
    }
    
    .chart-bar {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 15px;
    }
    
    .chart-label {
      min-width: 100px;
      font-size: 13px;
      color: #262626;
      font-weight: 500;
    }
    
    .chart-bar-fill {
      height: 24px;
      background: linear-gradient(90deg, #667eea, #764ba2);
      border-radius: 4px;
      transition: width 0.3s ease;
    }
    
    .chart-value {
      font-size: 13px;
      font-weight: 600;
      color: #262626;
      min-width: 30px;
    }
    
    @media (max-width: 768px) {
      .stats {
        flex-direction: column;
        gap: 15px;
      }
      
      .controls {
        flex-direction: column;
      }
      
      .search-box {
        width: 100%;
      }
      
      .analytics-grid {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="main-panel">
      <div class="header">
        <h1>📸 Instagram Live Comments</h1>
        <p>Captured on ${new Date().toLocaleDateString()}</p>
      </div>
      
      <div class="stats">
        <div class="stat">
          <div class="stat-number" id="totalComments">${comments.length}</div>
          <div class="stat-label">Total Comments</div>
        </div>
        <div class="stat">
          <div class="stat-number" id="uniqueUsers">0</div>
          <div class="stat-label">Unique Users</div>
        </div>
        <div class="stat">
          <div class="stat-number" id="visibleComments">${comments.length}</div>
          <div class="stat-label">Showing</div>
        </div>
      </div>
      
      <div class="nav-tabs">
        <button class="nav-tab active" onclick="switchTab('comments')">💬 Comments</button>
        <button class="nav-tab" onclick="switchTab('analytics')">📊 Analytics</button>
        <button class="nav-tab" onclick="switchTab('by-user')">👤 By User</button>
      </div>
      
      <!-- Comments Tab -->
      <div id="comments-tab" class="tab-content active">
        <div class="controls">
          <input type="text" id="searchBox" class="search-box" placeholder="🔍 Search comments or usernames...">
          <div class="sort-options">
            <button class="sort-btn active" data-sort="newest">Newest</button>
            <button class="sort-btn" data-sort="oldest">Oldest</button>
          </div>
          <button class="btn btn-primary" onclick="exportAllAsImages()">📸 Export All as Images</button>
        </div>
        
        <div class="comments-list" id="commentsList"></div>
      </div>
      
      <!-- Analytics Tab -->
      <div id="analytics-tab" class="tab-content">
        <div class="analytics-grid">
          <div class="analytics-card">
            <h3>🏆 Top Commenters</h3>
            <div id="topCommenters"></div>
          </div>
          
          <div class="analytics-card">
            <h3>📈 Comment Distribution</h3>
            <div id="commentChart"></div>
          </div>
        </div>
      </div>
      
      <!-- By User Tab -->
      <div id="by-user-tab" class="tab-content">
        <div class="controls">
          <input type="text" id="userSearchBox" class="search-box" placeholder="🔍 Search users...">
          <select id="userSelect" class="search-box" style="flex: 0 0 200px;">
            <option value="">All Users</option>
          </select>
        </div>
        <div class="comments-list" id="userCommentsList"></div>
      </div>
    </div>
  </div>

  <script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
  <script>
    const allComments = ${commentsJson};
    const streamDate = '${streamDate}';
    let filteredComments = [...allComments];
    let currentSort = 'newest';
    let currentTab = 'comments';
    let selectedUser = '';
    
    function init() {
      calculateStats();
      renderComments();
      buildAnalytics();
      populateUserSelect();
      
      // Search functionality
      document.getElementById('searchBox').addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        filteredComments = allComments.filter(c => 
          c.username.toLowerCase().includes(query) || 
          c.text.toLowerCase().includes(query)
        );
        sortComments();
        renderComments();
      });
      
      // User search
      document.getElementById('userSearchBox').addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        renderUserComments(query);
      });
      
      // User select
      document.getElementById('userSelect').addEventListener('change', (e) => {
        selectedUser = e.target.value;
        renderUserComments();
      });
      
      // Sort buttons
      document.querySelectorAll('.sort-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.sort-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          currentSort = btn.dataset.sort;
          sortComments();
          renderComments();
        });
      });
    }
    
    function switchTab(tab) {
      currentTab = tab;
      document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
      
      event.target.classList.add('active');
      document.getElementById(tab + '-tab').classList.add('active');
      
      if (tab === 'by-user') {
        renderUserComments();
      }
    }
    
    function calculateStats() {
      const uniqueUsers = new Set(allComments.map(c => c.username)).size;
      document.getElementById('uniqueUsers').textContent = uniqueUsers;
    }
    
    function getUserStats() {
      const userCounts = {};
      const userPhotos = {};
      
      allComments.forEach(comment => {
        userCounts[comment.username] = (userCounts[comment.username] || 0) + 1;
        if (comment.profilePhoto && !userPhotos[comment.username]) {
          userPhotos[comment.username] = comment.profilePhoto;
        }
      });
      
      return Object.entries(userCounts)
        .map(([username, count]) => ({
          username,
          count,
          photo: userPhotos[username] || ''
        }))
        .sort((a, b) => b.count - a.count);
    }
    
    function buildAnalytics() {
      const userStats = getUserStats();
      
      // Top commenters leaderboard
      const topCommentersHtml = userStats.slice(0, 10).map((user, index) => {
        const rankClass = index === 0 ? 'top1' : index === 1 ? 'top2' : index === 2 ? 'top3' : '';
        const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '';
        return \`
          <div class="leaderboard-item" onclick="filterByUser('\${escapeHtml(user.username)}')">
            <div class="leaderboard-rank \${rankClass}">\${medal || (index + 1)}</div>
            \${user.photo ? 
              \`<img src="\${escapeHtml(user.photo)}" class="leaderboard-avatar" alt="\${escapeHtml(user.username)}">\` :
              '<div class="leaderboard-avatar"></div>'
            }
            <div class="leaderboard-info">
              <div class="leaderboard-username">@\${escapeHtml(user.username)}</div>
              <div class="leaderboard-count">\${user.count} comment\${user.count !== 1 ? 's' : ''}</div>
            </div>
            <div class="leaderboard-badge">\${user.count}</div>
          </div>
        \`;
      }).join('');
      
      document.getElementById('topCommenters').innerHTML = topCommentersHtml;
      
      // Comment distribution chart
      const maxCount = userStats[0]?.count || 1;
      const chartHtml = userStats.slice(0, 10).map(user => {
        const percentage = (user.count / maxCount) * 100;
        return \`
          <div class="chart-bar">
            <div class="chart-label">\${escapeHtml(user.username)}</div>
            <div class="chart-bar-fill" style="width: \${percentage}%"></div>
            <div class="chart-value">\${user.count}</div>
          </div>
        \`;
      }).join('');
      
      document.getElementById('commentChart').innerHTML = chartHtml;
    }
    
    function populateUserSelect() {
      const userStats = getUserStats();
      const options = userStats.map(user => 
        \`<option value="\${escapeHtml(user.username)}">\${escapeHtml(user.username)} (\${user.count})</option>\`
      ).join('');
      
      document.getElementById('userSelect').innerHTML = '<option value="">All Users</option>' + options;
    }
    
    function filterByUser(username) {
      switchTab('by-user');
      selectedUser = username;
      document.getElementById('userSelect').value = username;
      renderUserComments();
    }
    
    function renderUserComments(searchQuery = '') {
      let comments = selectedUser 
        ? allComments.filter(c => c.username === selectedUser)
        : allComments;
      
      if (searchQuery) {
        comments = comments.filter(c => 
          c.username.toLowerCase().includes(searchQuery) ||
          c.text.toLowerCase().includes(searchQuery)
        );
      }
      
      const container = document.getElementById('userCommentsList');
      
      if (comments.length === 0) {
        container.innerHTML = '<div class="no-results">No comments found</div>';
        return;
      }
      
      // Sort by newest first
      comments.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      
      container.innerHTML = comments.map((comment, index) => \`
        <div class="comment">
          \${comment.profilePhoto ? 
            \`<img src="\${escapeHtml(comment.profilePhoto)}" class="comment-avatar" alt="\${escapeHtml(comment.username)}">\` : 
            '<div class="comment-avatar"></div>'
          }
          <div class="comment-content">
            <div class="comment-header">
              <span class="comment-username">@\${escapeHtml(comment.username)}</span>
              <span class="comment-time">\${comment.captured}</span>
            </div>
            <div class="comment-text">\${escapeHtml(comment.text)}</div>
            <div class="comment-actions">
              <button class="comment-btn" onclick="copyComment(\${allComments.indexOf(comment)})">📋 Copy</button>
              <button class="comment-btn" onclick="exportSingleCommentAsImage(\${allComments.indexOf(comment)})">📸 Export Image</button>
            </div>
          </div>
        </div>
      \`).join('');
    }
    
    function sortComments() {
      if (currentSort === 'newest') {
        filteredComments.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      } else {
        filteredComments.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
      }
    }
    
    function renderComments() {
      const container = document.getElementById('commentsList');
      document.getElementById('visibleComments').textContent = filteredComments.length;
      
      if (filteredComments.length === 0) {
        container.innerHTML = '<div class="no-results">No comments found</div>';
        return;
      }
      
      container.innerHTML = filteredComments.map((comment, index) => \`
        <div class="comment">
          \${comment.profilePhoto ? 
            \`<img src="\${escapeHtml(comment.profilePhoto)}" class="comment-avatar" alt="\${escapeHtml(comment.username)}">\` : 
            '<div class="comment-avatar"></div>'
          }
          <div class="comment-content">
            <div class="comment-header">
              <span class="comment-username">@\${escapeHtml(comment.username)}</span>
              <span class="comment-time">\${comment.captured}</span>
            </div>
            <div class="comment-text">\${escapeHtml(comment.text)}</div>
            <div class="comment-actions">
              <button class="comment-btn" onclick="copyComment(\${allComments.indexOf(comment)})">📋 Copy</button>
              <button class="comment-btn" onclick="exportSingleCommentAsImage(\${allComments.indexOf(comment)})">📸 Export Image</button>
            </div>
          </div>
        </div>
      \`).join('');
    }
    
    function escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }
    
    function copyComment(index) {
      const comment = allComments[index];
      const text = \`@\${comment.username}: \${comment.text}\`;
      navigator.clipboard.writeText(text).then(() => {
        alert('Comment copied to clipboard!');
      });
    }
    
    function renderCommentToBlob(comment) {
      return new Promise((resolve) => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        canvas.width = 600;
        const padding = 30;
        const avatarSize = 50;
        const lineHeight = 24;

        ctx.font = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        const words = comment.text.split(' ');
        const maxWidth = canvas.width - padding * 2 - avatarSize - 20;
        let lines = [];
        let currentLine = '';

        for (const word of words) {
          const testLine = currentLine + (currentLine ? ' ' : '') + word;
          const metrics = ctx.measureText(testLine);
          if (metrics.width > maxWidth && currentLine !== '') {
            lines.push(currentLine);
            currentLine = word;
          } else {
            currentLine = testLine;
          }
        }
        if (currentLine) lines.push(currentLine);

        const textHeight = lines.length * lineHeight;
        canvas.height = Math.max(padding * 2 + avatarSize + 20, padding * 2 + 20 + textHeight + 30);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#dbdbdb';
        ctx.lineWidth = 1;
        ctx.strokeRect(0, 0, canvas.width, canvas.height);

        const drawRest = () => {
          ctx.fillStyle = '#262626';
          ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(comment.username, padding + avatarSize + 15, padding + 20);

          ctx.fillStyle = '#8e8e8e';
          ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(comment.captured, padding + avatarSize + 15, padding + 38);

          ctx.fillStyle = '#262626';
          ctx.font = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          let yPos = padding + avatarSize + 30;
          for (const line of lines) {
            ctx.fillText(line, padding, yPos);
            yPos += lineHeight;
          }

          canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.95);
        };

        if (comment.profilePhoto) {
          const img = new Image();
          img.onload = () => {
            ctx.save();
            ctx.beginPath();
            ctx.arc(padding + avatarSize / 2, padding + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(img, padding, padding, avatarSize, avatarSize);
            ctx.restore();
            drawRest();
          };
          img.onerror = () => {
            ctx.fillStyle = '#dbdbdb';
            ctx.beginPath();
            ctx.arc(padding + avatarSize / 2, padding + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
            ctx.fill();
            drawRest();
          };
          img.src = comment.profilePhoto;
        } else {
          ctx.fillStyle = '#dbdbdb';
          ctx.beginPath();
          ctx.arc(padding + avatarSize / 2, padding + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
          ctx.fill();
          drawRest();
        }
      });
    }

    async function exportAllAsImages() {
      if (filteredComments.length === 0) {
        alert('No comments to export');
        return;
      }

      const btn = event.target;
      btn.disabled = true;
      btn.textContent = '⏳ Exporting...';

      const zip = new JSZip();
      const folder = zip.folder(\`ig-live-comments-\${streamDate}\`);

      for (let i = 0; i < filteredComments.length; i++) {
        const blob = await renderCommentToBlob(filteredComments[i]);
        const sanitizedUsername = filteredComments[i].username.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        folder.file(\`\${sanitizedUsername}-\${streamDate}-\${i + 1}.jpg\`, blob);
        btn.textContent = \`⏳ \${i + 1}/\${filteredComments.length}\`;
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = \`ig-live-comments-\${streamDate}.zip\`;
      a.click();
      URL.revokeObjectURL(url);

      btn.disabled = false;
      btn.textContent = '📸 Export All as Images';
    }

    async function exportSingleCommentAsImage(index) {
      const comment = allComments[index];
      const blob = await renderCommentToBlob(comment);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const sanitizedUsername = comment.username.replace(/[^a-z0-9]/gi, '_').toLowerCase();
      a.download = \`\${sanitizedUsername}-\${streamDate}-\${index + 1}.jpg\`;
      a.click();
      URL.revokeObjectURL(url);
    }
    
    init();
  </script>
</body>
</html>`;
  }
  
  function clearComments() {
    if (confirm('Are you sure you want to clear all captured comments?')) {
      chrome.storage.local.set({ capturedComments: [], profilePhotos: {} }, () => {
        cachedPhotos = {};
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (!tabs[0]) { loadState(); return; }
          chrome.tabs.sendMessage(tabs[0].id, { action: 'clearComments' }, () => {
            if (chrome.runtime.lastError) {
              console.log('Storage cleared');
            }
            loadState();
          });
        });
      });
    }
  }
  
  function showNotOnInstagram() {
    if (commentsPreviewEl) {
      commentsPreviewEl.innerHTML = '<div class="empty-state">Please navigate to Instagram to use this extension</div>';
    }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
  } // End of initializeExtension function
});