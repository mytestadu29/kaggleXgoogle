document.addEventListener('DOMContentLoaded', () => {
    // State Variables
    let allEntries = [];
    let selectedEntryId = null;
    let currentFilter = 'all';
    let searchQuery = '';
    
    // DOM Elements
    const notesContainer = document.getElementById('notes-container');
    const refreshBtn = document.getElementById('refresh-btn');
    const searchInput = document.getElementById('search-input');
    const filterPills = document.querySelectorAll('.filter-pill');
    const warningBanner = document.getElementById('warning-banner');
    const warningText = document.getElementById('warning-text');
    
    // Sidebar DOM Elements
    const actionCountText = document.getElementById('action-count-text');
    const emailRecipientInput = document.getElementById('email-recipient');
    const sendEmailBtn = document.getElementById('send-email-btn');
    const emailHistoryContainer = document.getElementById('email-history');
    const tweetHistoryContainer = document.getElementById('tweet-history');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    
    // Twitter DOM Elements
    const tweetTextarea = document.getElementById('tweet-textarea');
    const tweetCharCount = document.getElementById('tweet-char-count');
    const shareTwitterBtn = document.getElementById('share-twitter-btn');
    const simulateTwitterBtn = document.getElementById('simulate-twitter-btn');
    
    // Modal DOM Elements
    const settingsModal = document.getElementById('settings-modal');
    const openSettingsBtn = document.getElementById('open-settings-btn');
    const closeSettingsBtn = document.getElementById('close-settings-btn');
    const cancelSettingsBtn = document.getElementById('cancel-settings-btn');
    const saveSettingsBtn = document.getElementById('save-settings-btn');
    const settingsForm = document.getElementById('settings-form');
    
    // Email Simulation Modal DOM Elements
    const simModal = document.getElementById('sim-modal');
    const closeSimBtn = document.getElementById('close-sim-btn');
    const okSimBtn = document.getElementById('ok-sim-btn');
    const simFrom = document.getElementById('sim-from');
    const simTo = document.getElementById('sim-to');
    const simSubject = document.getElementById('sim-subject');
    const simBody = document.getElementById('sim-body');
    
    // Toast DOM Element
    const toast = document.getElementById('toast');
    const toastTitle = document.getElementById('toast-title');
    const toastMsg = document.getElementById('toast-msg');
    
    // ----------------------------------------------------
    // Toast Notification System
    // ----------------------------------------------------
    function showToast(title, message, type = 'success') {
        toast.className = `toast active ${type}`;
        toastTitle.textContent = title;
        toastMsg.textContent = message;
        
        setTimeout(() => {
            toast.classList.remove('active');
        }, 5000);
    }
    
    // ----------------------------------------------------
    // Tab Switching Logic
    // ----------------------------------------------------
    document.querySelectorAll('.tabs-header').forEach(header => {
        const tabs = header.querySelectorAll('.tab-btn');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                // Remove active classes
                tabs.forEach(t => t.classList.remove('active'));
                
                // Get all sibling contents
                const parent = header.parentElement;
                const tabContents = parent.querySelectorAll('.tab-content');
                tabContents.forEach(tc => tc.classList.remove('active'));
                
                // Set active tab
                tab.classList.add('active');
                const targetId = tab.getAttribute('data-tab');
                const targetContent = document.getElementById(targetId) || parent.querySelector(`#${targetId}`);
                if (targetContent) {
                    targetContent.classList.add('active');
                }
            });
        });
    });
    
    // ----------------------------------------------------
    // Load Configuration
    // ----------------------------------------------------
    async function loadConfig() {
        try {
            const res = await fetch('/api/config');
            const data = await res.json();
            if (data.success) {
                // Populate Config Form
                document.getElementById('smtp-server').value = data.config.smtp_server || '';
                document.getElementById('smtp-port').value = data.config.smtp_port || 587;
                document.getElementById('smtp-username').value = data.config.smtp_username || '';
                document.getElementById('smtp-password').value = data.config.smtp_password || '';
                document.getElementById('sender-email').value = data.config.sender_email || '';
                document.getElementById('recipient-email').value = data.config.recipient_email || '';
                document.getElementById('simulation-mode').checked = data.config.simulation_mode !== false;
                
                if (data.config.recipient_email) {
                    emailRecipientInput.value = data.config.recipient_email;
                } else if (data.config.smtp_username) {
                    emailRecipientInput.value = data.config.smtp_username;
                }
            }
        } catch (err) {
            console.error('Error loading configuration:', err);
        }
    }
    
    // Save Configuration
    async function saveConfig() {
        const configData = {
            smtp_server: document.getElementById('smtp-server').value,
            smtp_port: parseInt(document.getElementById('smtp-port').value) || 587,
            smtp_username: document.getElementById('smtp-username').value,
            smtp_password: document.getElementById('smtp-password').value,
            sender_email: document.getElementById('sender-email').value,
            recipient_email: document.getElementById('recipient-email').value,
            simulation_mode: document.getElementById('simulation-mode').checked
        };
        
        try {
            const res = await fetch('/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(configData)
            });
            const data = await res.json();
            if (data.success) {
                showToast('Settings Saved', 'SMTP settings updated successfully.', 'success');
                if (configData.recipient_email) {
                    emailRecipientInput.value = configData.recipient_email;
                }
                closeModal(settingsModal);
            } else {
                showToast('Save Failed', 'Failed to save settings.', 'error');
            }
        } catch (err) {
            showToast('Error', 'An error occurred while saving configuration.', 'error');
        }
    }
    
    // ----------------------------------------------------
    // Load Logs & History
    // ----------------------------------------------------
    async function loadSentHistory() {
        try {
            // Load Emails
            const resEmail = await fetch('/api/sent-emails');
            const dataEmail = await resEmail.json();
            if (dataEmail.success) {
                renderSentHistory(dataEmail.records);
            }
            
            // Load Tweets
            const resTweet = await fetch('/api/sent-tweets');
            const dataTweet = await resTweet.json();
            if (dataTweet.success) {
                renderTweetHistory(dataTweet.records);
            }
        } catch (err) {
            console.error('Error loading history:', err);
        }
    }
    
    function renderSentHistory(records) {
        emailHistoryContainer.innerHTML = '';
        if (records.length === 0) {
            emailHistoryContainer.innerHTML = `
                <div style="text-align: center; color: var(--text-muted); font-size: 0.8rem; padding: 1rem 0;">
                    No emails sent yet
                </div>
            `;
            return;
        }
        
        records.forEach(rec => {
            const item = document.createElement('div');
            item.className = 'sent-email-item';
            
            const isSimulated = rec.status === 'Simulated';
            const isSuccess = rec.status === 'Sent Successfully';
            const statusClass = isSimulated ? 'simulated' : (isSuccess ? 'sent' : 'failed');
            const statusLabel = isSimulated ? 'SIMULATED' : (isSuccess ? 'SENT' : 'FAILED');
            
            const dateObj = new Date(rec.timestamp);
            const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + dateObj.toLocaleDateString([], { month: 'short', day: 'numeric' });
            
            item.innerHTML = `
                <div class="sent-email-header">
                    <span class="sent-email-recipient">${escapeHTML(rec.recipient)}</span>
                    <span class="sent-email-status ${statusClass}">${statusLabel}</span>
                </div>
                <div class="sent-email-subject">${escapeHTML(rec.subject)}</div>
                <span class="sent-email-time">${timeStr}</span>
            `;
            
            item.addEventListener('click', () => {
                showEmailSimulation(
                    rec.sender || 'app@release-notes.local',
                    rec.recipient,
                    rec.subject,
                    rec.body_html
                );
            });
            
            emailHistoryContainer.appendChild(item);
        });
    }
    
    function renderTweetHistory(records) {
        tweetHistoryContainer.innerHTML = '';
        if (records.length === 0) {
            tweetHistoryContainer.innerHTML = `
                <div style="text-align: center; color: var(--text-muted); font-size: 0.8rem; padding: 1rem 0;">
                    No tweets logged yet
                </div>
            `;
            return;
        }
        
        records.forEach(rec => {
            const item = document.createElement('div');
            item.className = 'sent-email-item';
            
            const isIntent = rec.status === 'Shared via Intent';
            const statusClass = isIntent ? 'sent' : 'simulated';
            const statusLabel = isIntent ? 'POSTED' : 'SIMULATED';
            
            const dateObj = new Date(rec.timestamp);
            const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + dateObj.toLocaleDateString([], { month: 'short', day: 'numeric' });
            
            item.innerHTML = `
                <div class="sent-email-header">
                    <span class="sent-email-recipient">@release_notes</span>
                    <span class="sent-email-status ${statusClass}">${statusLabel}</span>
                </div>
                <div class="sent-email-subject" style="white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;">
                    ${escapeHTML(rec.text)}
                </div>
                <span class="sent-email-time">${timeStr}</span>
            `;
            
            // Allow clicking to preview the tweet text
            item.addEventListener('click', () => {
                alert(`Logged Tweet:\n\n${rec.text}`);
            });
            
            tweetHistoryContainer.appendChild(item);
        });
    }
    
    async function handleClearHistory() {
        // Find which history tab is active
        const activeTab = document.querySelector('.tabs-header button.active[data-tab^="history-"]');
        const targetType = activeTab.getAttribute('data-tab') === 'history-tweets' ? 'tweets' : 'emails';
        
        if (!confirm(`Are you sure you want to clear your ${targetType} history?`)) return;
        
        try {
            const endpoint = targetType === 'tweets' ? '/api/sent-tweets' : '/api/sent-emails';
            const res = await fetch(endpoint, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
                showToast('History Cleared', `${targetType} history deleted successfully.`, 'success');
                loadSentHistory();
            }
        } catch (err) {
            showToast('Error', 'Failed to clear history log.', 'error');
        }
    }
    
    // ----------------------------------------------------
    // Fetch and Load Release Notes
    // ----------------------------------------------------
    async function loadReleaseNotes(refresh = false) {
        setLoading(true);
        try {
            const res = await fetch(`/api/release-notes?refresh=${refresh}`);
            const data = await res.json();
            
            if (data.success) {
                allEntries = data.entries;
                
                if (data.warning) {
                    warningText.textContent = data.warning;
                    warningBanner.style.display = 'flex';
                } else {
                    warningBanner.style.display = 'none';
                }
                
                renderEntries();
                
                if (refresh) {
                    showToast('Refresh Complete', `Fetched ${allEntries.length} release updates successfully.`, 'success');
                }
            } else {
                showToast('Fetch Failed', data.error || 'Failed to fetch release notes.', 'error');
            }
        } catch (err) {
            showToast('Connection Error', 'Failed to communicate with Flask server.', 'error');
        } finally {
            setLoading(false);
        }
    }
    
    function setLoading(isLoading) {
        if (isLoading) {
            refreshBtn.disabled = true;
            refreshBtn.querySelector('svg').classList.add('spinner');
            notesContainer.innerHTML = `
                <div class="empty-state">
                    <svg class="spinner" viewBox="0 0 50 50">
                        <circle cx="25" cy="25" r="20" fill="none" stroke-width="4"></circle>
                    </svg>
                    <h3>Loading release notes...</h3>
                    <p>Fetching data from Google Cloud Platform feeds</p>
                </div>
            `;
        } else {
            refreshBtn.disabled = false;
            refreshBtn.querySelector('svg').classList.remove('spinner');
        }
    }
    
    // ----------------------------------------------------
    // Render and Filter Entries
    // ----------------------------------------------------
    function renderEntries() {
        notesContainer.innerHTML = '';
        
        const filtered = allEntries.filter(entry => {
            const categoryMatch = currentFilter === 'all' || entry.category.toLowerCase() === currentFilter.toLowerCase();
            const searchQueryMatch = !searchQuery || 
                entry.date.toLowerCase().includes(searchQuery) ||
                entry.category.toLowerCase().includes(searchQuery) ||
                entry.text.toLowerCase().includes(searchQuery);
            return categoryMatch && searchQueryMatch;
        });
        
        if (filtered.length === 0) {
            notesContainer.innerHTML = `
                <div class="empty-state">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <h3>No results found</h3>
                    <p>Try adjustments to your search terms or filter pills.</p>
                </div>
            `;
            return;
        }
        
        filtered.forEach(entry => {
            const card = document.createElement('div');
            const catClass = entry.category.toLowerCase();
            const isSelected = selectedEntryId === entry.id;
            
            card.className = `note-card ${catClass} ${isSelected ? 'selected' : ''}`;
            card.setAttribute('data-id', entry.id);
            
            card.innerHTML = `
                <div class="note-card-selector">
                    <div class="checkbox-custom">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                        </svg>
                    </div>
                </div>
                <div class="note-card-content">
                    <div class="note-card-header">
                        <div class="note-date-badge">
                            <svg xmlns="http://www.w3.org/2000/svg" style="width:16px;height:16px" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            <span>${entry.date}</span>
                        </div>
                        <span class="note-category-badge">${entry.category}</span>
                    </div>
                    <div class="note-card-body">
                        ${entry.html}
                    </div>
                    <div class="note-card-footer">
                        <a href="${entry.link}" target="_blank" class="source-link-btn" onclick="event.stopPropagation()">
                            <span>Feed Source</span>
                            <svg xmlns="http://www.w3.org/2000/svg" style="width:12px;height:12px" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                            </svg>
                        </a>
                    </div>
                </div>
            `;
            
            card.addEventListener('click', () => {
                toggleCardSelection(entry.id);
            });
            
            notesContainer.appendChild(card);
        });
    }
    
    function toggleCardSelection(id) {
        if (selectedEntryId === id) {
            selectedEntryId = null;
        } else {
            selectedEntryId = id;
        }
        
        document.querySelectorAll('.note-card').forEach(card => {
            const cardId = card.getAttribute('data-id');
            if (cardId === selectedEntryId) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        });
        
        updateSidebarActionState();
    }
    
    function updateSidebarActionState() {
        if (selectedEntryId) {
            const entry = allEntries.find(e => e.id === selectedEntryId);
            actionCountText.textContent = `Selected: [${entry.category}] - ${entry.date}`;
            sendEmailBtn.disabled = false;
            shareTwitterBtn.disabled = false;
            simulateTwitterBtn.disabled = false;
            
            // Auto generate tweet text
            generateTweetText(entry);
        } else {
            actionCountText.textContent = 'Select an update card to share';
            sendEmailBtn.disabled = true;
            shareTwitterBtn.disabled = true;
            simulateTwitterBtn.disabled = true;
            tweetTextarea.value = '';
            updateTweetCharCounter();
        }
    }
    
    // ----------------------------------------------------
    // Tweet Generation and Character Counter
    // ----------------------------------------------------
    function generateTweetText(entry) {
        // Build Tweet
        // X link wrap counts as exactly 23 characters.
        // We calculate remaining limits.
        const baseTags = ' #BigQuery #GoogleCloud';
        const titlePart = `BigQuery [${entry.category}] (${entry.date}): `;
        const linkPlaceholder = ' https://t.co/xxxxxxxxxx'; // 23 chars proxy for sizing
        
        const fixedLength = titlePart.length + baseTags.length + linkPlaceholder.length;
        const maxDescLength = 280 - fixedLength - 5; // buffer
        
        let desc = entry.text;
        if (desc.length > maxDescLength) {
            desc = desc.substring(0, maxDescLength - 3) + '...';
        }
        
        const generatedText = `${titlePart}${desc}${baseTags}`;
        tweetTextarea.value = generatedText;
        updateTweetCharCounter();
    }
    
    function updateTweetCharCounter() {
        const text = tweetTextarea.value;
        // X counts all URLs as 23 characters. Let's find URL matches and substitute for character count.
        const urlRegex = /https?:\/\/[^\s]+/g;
        let proxyText = text;
        const urls = text.match(urlRegex) || [];
        urls.forEach(url => {
            proxyText = proxyText.replace(url, 'x'.repeat(23));
        });
        
        // Also append the feed source link if not already inside the tweet
        const currentEntry = allEntries.find(e => e.id === selectedEntryId);
        let count = proxyText.length;
        
        if (currentEntry && !text.includes(currentEntry.link)) {
            // Count link addition
            count += 24; // 1 space + 23 chars t.co link
        }
        
        tweetCharCount.textContent = `${count} / 280`;
        
        if (count > 280) {
            tweetCharCount.classList.add('error');
            shareTwitterBtn.disabled = true;
            simulateTwitterBtn.disabled = true;
        } else if (selectedEntryId) {
            tweetCharCount.classList.remove('error');
            shareTwitterBtn.disabled = false;
            simulateTwitterBtn.disabled = false;
        }
    }
    
    tweetTextarea.addEventListener('input', updateTweetCharCounter);
    
    // ----------------------------------------------------
    // Send Email Action
    // ----------------------------------------------------
    async function handleSendEmail() {
        if (!selectedEntryId) return;
        
        const recipient = emailRecipientInput.value.trim();
        if (!recipient) {
            showToast('Recipient Missing', 'Please enter a valid email address.', 'warning');
            return;
        }
        
        sendEmailBtn.disabled = true;
        sendEmailBtn.textContent = 'Sending...';
        
        try {
            const res = await fetch('/api/send-email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: selectedEntryId,
                    recipient: recipient
                })
            });
            const data = await res.json();
            
            if (data.success) {
                showToast(
                    data.simulated ? 'Email Simulation' : 'Success',
                    data.message || 'Email sent successfully!',
                    'success'
                );
                
                if (data.simulated && data.record) {
                    showEmailSimulation(
                        'app@release-notes.local',
                        data.record.recipient,
                        data.record.subject,
                        data.record.body_html
                    );
                }
                loadSentHistory();
            } else {
                if (data.record) {
                    showToast('SMTP Failed', data.error || 'SMTP failed. Email saved to simulated inbox.', 'error');
                    showEmailSimulation(
                        'app@release-notes.local',
                        data.record.recipient,
                        data.record.subject,
                        data.record.body_html
                    );
                    loadSentHistory();
                } else {
                    showToast('Failed to Send', data.error || 'An error occurred during SMTP.', 'error');
                }
            }
        } catch (err) {
            showToast('Error', 'An error occurred while sending email.', 'error');
        } finally {
            sendEmailBtn.textContent = 'Email Selected Update';
            updateSidebarActionState();
        }
    }
    
    // ----------------------------------------------------
    // Tweet / X Sharing Action
    // ----------------------------------------------------
    async function handleTweetIntent() {
        if (!selectedEntryId) return;
        const text = tweetTextarea.value;
        const entry = allEntries.find(e => e.id === selectedEntryId);
        
        // Append link if not already present
        let tweetFullText = text;
        if (entry && !text.includes(entry.link)) {
            tweetFullText += ` ${entry.link}`;
        }
        
        // Log to backend
        try {
            await fetch('/api/send-tweet', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: selectedEntryId,
                    text: tweetFullText,
                    status: 'Shared via Intent'
                })
            });
            loadSentHistory();
        } catch (err) {
            console.error('Error logging intent tweet:', err);
        }
        
        // Open X Intent
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetFullText)}`;
        window.open(twitterIntentUrl, '_blank');
        showToast('X / Twitter Intent Opened', 'Draft loaded into X post composer.', 'success');
    }
    
    async function handleSimulateTweet() {
        if (!selectedEntryId) return;
        const text = tweetTextarea.value;
        const entry = allEntries.find(e => e.id === selectedEntryId);
        
        let tweetFullText = text;
        if (entry && !text.includes(entry.link)) {
            tweetFullText += ` ${entry.link}`;
        }
        
        try {
            const res = await fetch('/api/send-tweet', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: selectedEntryId,
                    text: tweetFullText,
                    status: 'Simulated'
                })
            });
            const data = await res.json();
            if (data.success) {
                showToast('Tweet Simulated', 'Tweet added to your simulated Twitter Feed.', 'success');
                loadSentHistory();
            }
        } catch (err) {
            showToast('Error', 'Failed to simulate tweet.', 'error');
        }
    }
    
    function showEmailSimulation(from, to, subject, htmlBody) {
        simFrom.textContent = from;
        simTo.textContent = to;
        simSubject.textContent = subject;
        simBody.innerHTML = htmlBody;
        openModal(simModal);
    }
    
    // ----------------------------------------------------
    // Modal Helpers
    // ----------------------------------------------------
    function openModal(modal) {
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
    
    function closeModal(modal) {
        modal.classList.remove('active');
        document.body.style.overflow = '';
    }
    
    // ----------------------------------------------------
    // Event Listeners
    // ----------------------------------------------------
    refreshBtn.addEventListener('click', () => loadReleaseNotes(true));
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        renderEntries();
    });
    
    filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            filterPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            currentFilter = pill.getAttribute('data-category');
            renderEntries();
        });
    });
    
    sendEmailBtn.addEventListener('click', handleSendEmail);
    shareTwitterBtn.addEventListener('click', handleTweetIntent);
    simulateTwitterBtn.addEventListener('click', handleSimulateTweet);
    clearHistoryBtn.addEventListener('click', handleClearHistory);
    
    // Settings Modal
    openSettingsBtn.addEventListener('click', () => openModal(settingsModal));
    closeSettingsBtn.addEventListener('click', () => closeModal(settingsModal));
    cancelSettingsBtn.addEventListener('click', () => closeModal(settingsModal));
    saveSettingsBtn.addEventListener('click', saveConfig);
    
    // Simulation Modal
    closeSimBtn.addEventListener('click', () => closeModal(simModal));
    okSimBtn.addEventListener('click', () => closeModal(simModal));
    
    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal-overlay')) {
            closeModal(e.target);
        }
    });
    
    function escapeHTML(str) {
        return str.replace(/[&<>'"]/g, 
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag] || tag)
        );
    }
    
    // ----------------------------------------------------
    // Initialization
    // ----------------------------------------------------
    loadConfig();
    loadReleaseNotes(false);
    loadSentHistory();
});
