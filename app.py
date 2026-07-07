import os
import re
import json
import logging
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

CONFIG_FILE = os.path.join(os.path.dirname(__file__), 'config.json')
CACHE_FILE = os.path.join(os.path.dirname(__file__), 'release_notes_cache.json')
SENT_EMAILS_FILE = os.path.join(os.path.dirname(__file__), 'emails_sent.json')
SENT_TWEETS_FILE = os.path.join(os.path.dirname(__file__), 'tweets_sent.json')

# XML Feed URL
BQ_FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def get_config():
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, 'r') as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading config: {e}")
    return {
        "smtp_server": "smtp.gmail.com",
        "smtp_port": 587,
        "smtp_username": "",
        "smtp_password": "",
        "sender_email": "",
        "recipient_email": "",
        "simulation_mode": True
    }

def save_config(config_data):
    try:
        with open(CONFIG_FILE, 'w') as f:
            json.dump(config_data, f, indent=4)
        return True
    except Exception as e:
        logger.error(f"Error saving config: {e}")
        return False

def parse_html_content(html_content):
    parts = []
    # Find all <h3> tags
    matches = list(re.finditer(r'<h3>(.*?)</h3>', html_content, re.IGNORECASE))
    
    for i in range(len(matches)):
        category = matches[i].group(1).strip()
        start = matches[i].end()
        end = matches[i+1].start() if i + 1 < len(matches) else len(html_content)
        detail_html = html_content[start:end].strip()
        
        # Clean detail_html
        if detail_html.endswith(']]>'):
            detail_html = detail_html[:-3].strip()
            
        parts.append({
            "category": category,
            "html": detail_html,
            "text": re.sub('<[^<]+?>', '', detail_html).strip()
        })
        
    if not parts:
        clean_html = html_content
        if clean_html.endswith(']]>'):
            clean_html = clean_html[:-3].strip()
        parts.append({
            "category": "Update",
            "html": clean_html,
            "text": re.sub('<[^<]+?>', '', clean_html).strip()
        })
        
    return parts

def fetch_and_parse_feed():
    try:
        logger.info("Fetching BigQuery release notes RSS feed...")
        req = urllib.request.Request(
            BQ_FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry in root.findall('atom:entry', ns):
            title = entry.find('atom:title', ns).text
            entry_id = entry.find('atom:id', ns).text
            updated = entry.find('atom:updated', ns).text
            
            link_elem = entry.find('atom:link[@rel="alternate"]', ns)
            link = link_elem.get('href') if link_elem is not None else ""
            
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            updates = parse_html_content(content_html)
            
            for idx, update in enumerate(updates):
                unique_id = f"{entry_id}#{idx}"
                entries.append({
                    "id": unique_id,
                    "date": title,
                    "raw_updated": updated,
                    "category": update["category"],
                    "html": update["html"],
                    "text": update["text"],
                    "link": link
                })
                
        with open(CACHE_FILE, 'w') as f:
            json.dump(entries, f, indent=4)
            
        return entries, None
    except Exception as e:
        logger.error(f"Error fetching/parsing feed: {e}")
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, 'r') as f:
                    entries = json.load(f)
                return entries, f"Failed to fetch live feed ({str(e)}). Loaded cached data."
            except Exception as cache_err:
                logger.error(f"Error loading cache: {cache_err}")
        return [], f"Failed to fetch feed: {str(e)}. No cache available."

def log_sent_email(email_record):
    try:
        records = []
        if os.path.exists(SENT_EMAILS_FILE):
            with open(SENT_EMAILS_FILE, 'r') as f:
                records = json.load(f)
        records.insert(0, email_record)
        with open(SENT_EMAILS_FILE, 'w') as f:
            json.dump(records, f, indent=4)
    except Exception as e:
        logger.error(f"Error logging sent email: {e}")

def log_sent_tweet(tweet_record):
    try:
        records = []
        if os.path.exists(SENT_TWEETS_FILE):
            with open(SENT_TWEETS_FILE, 'r') as f:
                records = json.load(f)
        records.insert(0, tweet_record)
        with open(SENT_TWEETS_FILE, 'w') as f:
            json.dump(records, f, indent=4)
    except Exception as e:
        logger.error(f"Error logging sent tweet: {e}")

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes', methods=['GET'])
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if not force_refresh and os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, 'r') as f:
                entries = json.load(f)
            return jsonify({"success": True, "entries": entries, "cached": True})
        except Exception as e:
            logger.error(f"Error reading cache: {e}")
            
    entries, error = fetch_and_parse_feed()
    if error and not entries:
        return jsonify({"success": False, "error": error})
    return jsonify({"success": True, "entries": entries, "cached": False, "warning": error})

@app.route('/api/config', methods=['GET', 'POST'])
def handle_config():
    if request.method == 'GET':
        config = get_config()
        config_to_send = config.copy()
        if config_to_send.get("smtp_password"):
            config_to_send["smtp_password"] = "********"
        return jsonify({"success": True, "config": config_to_send})
    else:
        new_config = request.json
        current_config = get_config()
        if new_config.get("smtp_password") == "********":
            new_config["smtp_password"] = current_config.get("smtp_password", "")
        success = save_config(new_config)
        return jsonify({"success": success})

@app.route('/api/send-email', methods=['POST'])
def send_email():
    data = request.json
    update_id = data.get("id")
    custom_recipient = data.get("recipient")
    
    if not os.path.exists(CACHE_FILE):
        return jsonify({"success": False, "error": "Release notes cache not found. Please refresh first."})
        
    with open(CACHE_FILE, 'r') as f:
        entries = json.load(f)
        
    selected_update = next((item for item in entries if item["id"] == update_id), None)
    if not selected_update:
        return jsonify({"success": False, "error": "Selected update not found."})
        
    config = get_config()
    recipient = custom_recipient or config.get("recipient_email") or config.get("smtp_username")
    
    if not recipient:
        return jsonify({"success": False, "error": "No recipient email address specified."})
        
    subject = f"BigQuery Update: [{selected_update['category']}] - {selected_update['date']}"
    
    email_body_html = f"""
    <html>
      <body style="font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; background-color: #f8fafc; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); border: 1px solid #e2e8f0; overflow: hidden;">
          <div style="background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); padding: 24px; color: #ffffff;">
            <p style="margin: 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; opacity: 0.9;">BigQuery Release Notes</p>
            <h1 style="margin: 8px 0 0 0; font-size: 24px; font-weight: 700; line-height: 1.2;">New Update Available</h1>
          </div>
          <div style="padding: 24px;">
            <div style="display: flex; align-items: center; margin-bottom: 20px;">
              <span style="font-size: 14px; font-weight: 600; background-color: #eff6ff; color: #1d4ed8; padding: 6px 12px; border-radius: 9999px; margin-right: 12px; border: 1px solid #bfdbfe;">
                {selected_update['category']}
              </span>
              <span style="color: #64748b; font-size: 14px; font-weight: 500;">
                {selected_update['date']}
              </span>
            </div>
            
            <div style="line-height: 1.6; color: #334155; font-size: 16px; margin-bottom: 24px;">
              {selected_update['html']}
            </div>
            
            <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
            
            <div style="text-align: center;">
              <a href="{selected_update['link']}" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 600; font-size: 14px; transition: background-color 0.2s;">
                View Release Notes on Google Cloud
              </a>
            </div>
          </div>
          <div style="background-color: #f1f5f9; padding: 16px 24px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
            Sent automatically by BigQuery Release Notes Web App.
          </div>
        </div>
      </body>
    </html>
    """
    
    email_body_text = f"""
    BIGQUERY UPDATE: [{selected_update['category']}] - {selected_update['date']}
    
    {selected_update['text']}
    
    View on Google Cloud: {selected_update['link']}
    """
    
    is_simulation = config.get("simulation_mode", True) or not config.get("smtp_username") or not config.get("smtp_password")
    
    email_record = {
        "timestamp": datetime.now().isoformat(),
        "recipient": recipient,
        "subject": subject,
        "category": selected_update['category'],
        "date": selected_update['date'],
        "body_html": email_body_html,
        "body_text": email_body_text,
        "status": "Simulated" if is_simulation else "Sent Successfully"
    }
    
    if is_simulation:
        log_sent_email(email_record)
        return jsonify({
            "success": True, 
            "simulated": True, 
            "message": "Email simulation successful! Check the Sent Mailbox history.",
            "record": email_record
        })
        
    try:
        send_email_via_smtp_process(config, subject, email_body_html, email_body_text, recipient)
        log_sent_email(email_record)
        return jsonify({
            "success": True, 
            "simulated": False, 
            "message": f"Email successfully sent to {recipient}!"
        })
    except Exception as e:
        logger.error(f"SMTP Error: {e}")
        email_record["status"] = f"Failed: {str(e)}"
        log_sent_email(email_record)
        return jsonify({
            "success": False, 
            "error": f"Failed to send email: {str(e)}. Email details saved to simulation logs.",
            "simulated": False,
            "record": email_record
        })

def send_email_via_smtp_process(config, subject, body_html, body_text, recipient):
    smtp_server = config.get("smtp_server")
    smtp_port = int(config.get("smtp_port", 587))
    username = config.get("smtp_username")
    password = config.get("smtp_password")
    sender = config.get("sender_email") or username
    
    msg = MIMEMultipart('alternative')
    msg['Subject'] = subject
    msg['From'] = sender
    msg['To'] = recipient
    
    part1 = MIMEText(body_text, 'plain')
    part2 = MIMEText(body_html, 'html')
    msg.attach(part1)
    msg.attach(part2)
    
    if smtp_port == 465:
        server = smtplib.SMTP_SSL(smtp_server, smtp_port, timeout=10)
    else:
        server = smtplib.SMTP(smtp_server, smtp_port, timeout=10)
        server.ehlo()
        server.starttls()
        server.ehlo()
        
    if username and password:
        server.login(username, password)
        
    server.sendmail(sender, recipient, msg.as_string())
    server.quit()

@app.route('/api/sent-emails', methods=['GET', 'DELETE'])
def handle_sent_emails():
    if request.method == 'GET':
        if os.path.exists(SENT_EMAILS_FILE):
            try:
                with open(SENT_EMAILS_FILE, 'r') as f:
                    records = json.load(f)
                return jsonify({"success": True, "records": records})
            except Exception as e:
                logger.error(f"Error loading sent emails: {e}")
        return jsonify({"success": True, "records": []})
    else:
        try:
            with open(SENT_EMAILS_FILE, 'w') as f:
                json.dump([], f)
            return jsonify({"success": True})
        except Exception as e:
            return jsonify({"success": False, "error": str(e)})

@app.route('/api/send-tweet', methods=['POST'])
def send_tweet():
    data = request.json
    tweet_text = data.get("text")
    update_id = data.get("id")
    status = data.get("status", "Posted")  # "Posted" or "Simulated" or "Shared via Intent"
    
    tweet_record = {
        "timestamp": datetime.now().isoformat(),
        "text": tweet_text,
        "update_id": update_id,
        "status": status
    }
    
    log_sent_tweet(tweet_record)
    return jsonify({
        "success": True,
        "message": "Tweet logged successfully!",
        "record": tweet_record
    })

@app.route('/api/sent-tweets', methods=['GET', 'DELETE'])
def handle_sent_tweets():
    if request.method == 'GET':
        if os.path.exists(SENT_TWEETS_FILE):
            try:
                with open(SENT_TWEETS_FILE, 'r') as f:
                    records = json.load(f)
                return jsonify({"success": True, "records": records})
            except Exception as e:
                logger.error(f"Error loading sent tweets: {e}")
        return jsonify({"success": True, "records": []})
    else:
        try:
            with open(SENT_TWEETS_FILE, 'w') as f:
                json.dump([], f)
            return jsonify({"success": True})
        except Exception as e:
            return jsonify({"success": False, "error": str(e)})

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
