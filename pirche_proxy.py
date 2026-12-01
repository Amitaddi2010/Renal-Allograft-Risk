"""
pirche_proxy.py — Local proxy server that forwards HLA pair data to the PIRCHE API
and returns the PIRCHE-II score to the RAMRT frontend.

HOW TO USE
----------
1. Set PIRCHE_API_URL below (find it in your PIRCHE account dashboard → API section).
2. Run:
       py pirche_proxy.py
   The proxy starts on http://localhost:8766 (separate from the main HTTP server on 8765).
3. Open RAMRT at http://localhost:8765 — the "Fetch PIRCHE-II" button will appear
   and auto-submit the current pair on each analysis.

PIRCHE_API_URL placeholder
--------------------------
Log in to https://www.pirche.com → Account / API → copy the endpoint URL shown there.
It will look like:  https://app.pirche.com/api/score/
                or: https://[your-org].pirche.com/api/calculate/
Paste it below as PIRCHE_API_URL.

API key: 71253e56-fc00-4966-aace-7e4e6a93dfbe
"""

import json
import sys
import urllib.request
import urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

# ── CONFIGURE HERE ──────────────────────────────────────────────────────────
PIRCHE_API_URL = "PASTE_PIRCHE_API_ENDPOINT_HERE"   # ← fill in from your dashboard
PIRCHE_API_KEY = "71253e56-fc00-4966-aace-7e4e6a93dfbe"
PROXY_PORT     = 8766          # frontend calls http://localhost:8766/pirche
# ────────────────────────────────────────────────────────────────────────────

CORS_HEADERS = {
    "Access-Control-Allow-Origin":  "http://localhost:8765",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
}


def build_pirche_payload(recipient_alleles: list, donor_alleles: list) -> dict:
    """
    Convert flat allele lists into the PIRCHE API request body.
    Adjust if PIRCHE's actual schema differs — common variants shown below.
    """
    def by_locus(alleles):
        out = {}
        for a in alleles:
            if "*" not in a:
                continue
            locus = a.split("*")[0]
            out.setdefault(locus, []).append(a)
        return out

    # Schema A: flat lists  {"patient": [...], "donor": [...]}
    # Schema B: by-locus    {"patient": {"A": [...], "B": [...], ...}, "donor": {...}}
    # We send Schema A (most common); adjust to B if PIRCHE returns a 400 error.
    return {
        "patient": recipient_alleles,
        "donor":   donor_alleles,
    }


def call_pirche(recipient_alleles: list, donor_alleles: list):
    """
    POST to the PIRCHE REST API and return parsed JSON response.
    Returns (result_dict, error_string). Exactly one will be None.
    """
    if PIRCHE_API_URL == "PASTE_PIRCHE_API_ENDPOINT_HERE":
        return None, "PIRCHE_API_URL not configured. Edit pirche_proxy.py line 32."

    payload = build_pirche_payload(recipient_alleles, donor_alleles)
    body    = json.dumps(payload).encode("utf-8")

    req = urllib.request.Request(
        PIRCHE_API_URL,
        data    = body,
        method  = "POST",
        headers = {
            "Content-Type":  "application/json",
            "Authorization": f"Bearer {PIRCHE_API_KEY}",
            "X-API-Key":     PIRCHE_API_KEY,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8")), None
    except urllib.error.HTTPError as e:
        body_text = e.read().decode("utf-8", errors="replace")[:500]
        return None, f"PIRCHE HTTP {e.code}: {body_text}"
    except urllib.error.URLError as e:
        return None, f"PIRCHE connection error: {e.reason}"
    except Exception as e:
        return None, f"Unexpected error: {e}"


def extract_score(pirche_response: dict):
    """
    Pull the PIRCHE-II score out of the API response.
    PIRCHE returns different field names depending on the endpoint version —
    we try the most common ones. Extend this list once you see a real response.
    """
    for key in ("pirche_ii", "pirche", "score", "total_score", "result", "PIRCHE_II"):
        if key in pirche_response:
            val = pirche_response[key]
            # Sometimes the score is nested, e.g. {"score": {"total": 42}}
            if isinstance(val, dict):
                for sub in ("total", "value", "score"):
                    if sub in val:
                        return val[sub]
            return val
    # Return the whole response so the caller can inspect it
    return pirche_response


class PircheProxyHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print(f"[pirche_proxy] {fmt % args}")

    def send_cors(self, status=200, content_type="application/json"):
        self.send_response(status)
        for k, v in CORS_HEADERS.items():
            self.send_header(k, v)
        self.send_header("Content-Type", content_type)
        self.end_headers()

    def do_OPTIONS(self):
        self.send_cors(204)

    def do_POST(self):
        if self.path.rstrip("/") != "/pirche":
            self.send_cors(404)
            self.wfile.write(json.dumps({"error": "Not found"}).encode())
            return

        length = int(self.headers.get("Content-Length", 0))
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception as e:
            self.send_cors(400)
            self.wfile.write(json.dumps({"error": f"Bad JSON: {e}"}).encode())
            return

        recipient = data.get("recipient", [])
        donor     = data.get("donor", [])

        if not recipient or not donor:
            self.send_cors(400)
            self.wfile.write(json.dumps({"error": "recipient and donor allele lists required"}).encode())
            return

        pirche_resp, err = call_pirche(recipient, donor)
        if err:
            self.send_cors(502)
            self.wfile.write(json.dumps({"error": err}).encode())
            return

        score = extract_score(pirche_resp)
        self.send_cors(200)
        self.wfile.write(json.dumps({
            "pirche_ii_score": score,
            "raw": pirche_resp,
        }).encode())

    def do_GET(self):
        if self.path.rstrip("/") == "/health":
            self.send_cors(200)
            configured = PIRCHE_API_URL != "PASTE_PIRCHE_API_ENDPOINT_HERE"
            self.wfile.write(json.dumps({
                "status":     "ok",
                "configured": configured,
                "endpoint":   PIRCHE_API_URL if configured else "(not set)",
                "key_prefix": PIRCHE_API_KEY[:8] + "...",
            }).encode())
        else:
            self.send_cors(404)
            self.wfile.write(json.dumps({"error": "Not found"}).encode())


if __name__ == "__main__":
    server = HTTPServer(("127.0.0.1", PROXY_PORT), PircheProxyHandler)
    configured = PIRCHE_API_URL != "PASTE_PIRCHE_API_ENDPOINT_HERE"
    print(f"PIRCHE proxy listening on http://localhost:{PROXY_PORT}")
    print(f"  → Endpoint : {PIRCHE_API_URL}")
    print(f"  → API key  : {PIRCHE_API_KEY[:8]}...")
    if not configured:
        print()
        print("  ⚠  PIRCHE_API_URL is not set.")
        print("     Log in to https://www.pirche.com → Account / API and paste the")
        print("     endpoint URL into pirche_proxy.py at line 32, then restart.")
        print()
    print("Health check: http://localhost:8766/health")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Proxy stopped.")
        sys.exit(0)
