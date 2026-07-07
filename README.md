# BigQuery Release Notes Monitor & Share Dashboard

A premium web application built using **Python Flask** and **plain vanilla HTML, CSS, and JavaScript** that parses the official Google Cloud BigQuery RSS feed, presents it in a beautiful responsive dashboard, and allows sharing specific updates via Email alerts or X/Twitter posts.

---

## 🌟 Key Features

* **Live RSS Parsing**: Fetches the official [BigQuery Release Notes Atom Feed](https://docs.cloud.google.com/feeds/bigquery-release-notes.xml) and splits complex daily logs into separate, individually actionable cards.
* **Vibrant Accent-Coded Badges**: Color-coded category tags identify update classes at a glance (Feature, Change, Deprecation, Update).
* **Real-time Search & Filtering**: Instant fuzzy text search and categorization pills filter cards dynamically without page reloads.
* **One-Click Refresh with Spinner**: A loading wheel runs while asynchronously fetching and caching feed updates.
* **Dual Dispatcher Widgets (Tabs)**:
  * **📧 Email Alert**: Send a beautifully styled HTML template update to any recipient. Features a **Simulation Mode** (logs sent emails to a simulated inbox) and **Real SMTP** configuration (connects directly to Gmail, Outlook, etc.).
  * **🐦 X / Twitter Post**: Automatically generates a concise draft of the selected update, trims descriptions to respect X's 280-character limit, calculates standard URL lengths (X proxy), and opens X Post composer in a new tab. Also supports simulated logging.
* **Interactive Logs**: Keeps a persistent history of sent emails and tweets in a sidebar widget. Clicking any history log entry opens its layout envelope again.

---

## 📂 Project Structure

```text
bq-releases-notes/
├── app.py                     # Flask server with feed parsing, caching, and SMTP/Tweet endpoints
├── config.json                # User settings (masked passwords, simulation flags)
├── release_notes_cache.json   # Local RSS feed cache
├── emails_sent.json           # Log file for dispatched/simulated emails
├── tweets_sent.json           # Log file for simulated and intent-shared tweets
├── templates/
│   └── index.html             # Dashboard page with modals, tabs, and SVGs
└── static/
    ├── css/
    │   └── style.css          # Slate dark-mode tokens, keyframes, and transitions
    └── js/
        └── app.js             # Client state handling, X character proxy, and AJAX dispatchers
```

---

## 🚀 Setup & Launch Guide

### 1. Requirements
Ensure you have **Python 3.x** installed. The application depends on Flask, which is already installed in your environment.

### 2. Startup
Navigate to the directory and run the Flask server:
```bash
cd bq-releases-notes
python app.py
```

The application will launch on:
👉 **[http://127.0.0.1:5000](http://127.0.0.1:5000)**

### 3. File References
* **Backend logic**: [app.py](file:///C:/Users/16478/agy-cli-projects/bq-releases-notes/app.py)
* **Frontend layout**: [index.html](file:///C:/Users/16478/agy-cli-projects/bq-releases-notes/templates/index.html)
* **Interactive script**: [app.js](file:///C:/Users/16478/agy-cli-projects/bq-releases-notes/static/js/app.js)
* **Styles**: [style.css](file:///C:/Users/16478/agy-cli-projects/bq-releases-notes/static/css/style.css)
