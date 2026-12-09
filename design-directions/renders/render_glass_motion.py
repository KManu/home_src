"""Render the 2x2 glass-motion options sheet via OpenRouter images API.

Same credential handling as before: read OPENROUTER_API_KEY from the
credentials YAML into the process environment only (never printed/logged).
One attempt only.
"""
import base64
import json
import os
import sys
from pathlib import Path

import requests
import yaml

ROOT = Path(r"C:\Users\kobby\Dev\home_src\design-directions\renders")
CRED = Path(r"C:\Users\kobby\.dsh\.credentials.yaml")
PROMPT = ROOT / "glass-motion-options-nano3-prompt.txt"
RAW = ROOT / "glass-motion-options-nano3-response.json"
OUT = ROOT / "glass-motion-options-nano3.png"
TMP = ROOT / "_glass_payload.bin"
MODEL = "google/gemini-nano-banana-3"
URL = "https://openrouter.ai/api/v1/images"


def find_key(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if str(k).upper() == "OPENROUTER_API_KEY" and isinstance(v, str):
                return v
            got = find_key(v)
            if got:
                return got
    elif isinstance(obj, list):
        for item in obj:
            got = find_key(item)
            if got:
                return got
    return None


def main():
    try:
        creds = yaml.safe_load(CRED.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"CREDENTIAL_READ_ERROR: {type(exc).__name__}")
        return 2
    key = find_key(creds)
    if not key:
        print("CREDENTIAL_KEY_MISSING")
        return 2
    os.environ["OPENROUTER_API_KEY"] = key

    prompt = PROMPT.read_text(encoding="utf-8")
    payload = {
        "model": MODEL,
        "prompt": prompt,
        "aspect_ratio": "1:1",
        "size": "2K",
        "response_format": "b64_json",
        "n": 1,
    }
    headers = {
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json",
        "HTTP-Referer": "http://127.0.0.1:23443",
        "X-Title": "glass motion options contact sheet",
    }
    print(f"POST {URL} model={MODEL} prompt_chars={len(prompt)}")
    try:
        resp = requests.post(URL, headers=headers, json=payload, timeout=300)
    except Exception as exc:
        print(f"REQUEST_ERROR: {type(exc).__name__}: {exc}")
        return 3

    RAW.write_text(resp.text, encoding="utf-8")
    print(f"HTTP {resp.status_code} raw_bytes={len(resp.text)}")
    try:
        body = resp.json()
    except Exception:
        print("NON_JSON_RESPONSE:", resp.text[:600])
        return 4
    if resp.status_code >= 400 or "error" in body:
        print("API_ERROR:", json.dumps(body.get("error", body))[:800])
        return 5

    print("top_level_keys:", sorted(body.keys()))
    if "usage" in body:
        u = body["usage"]
        safe = {k: v for k, v in u.items() if k.lower() != "cost_details"} if isinstance(u, dict) else u
        print("usage:", json.dumps(safe)[:600])
    data = body.get("data") or []
    if not data:
        print("NO_DATA_ARRAY")
        return 6
    item = data[0]
    print("item_keys:", sorted(item.keys()) if isinstance(item, dict) else type(item).__name__)
    print("media_type:", item.get("media_type"))

    if item.get("b64_json"):
        blob = base64.b64decode(item["b64_json"])
        if blob[:8] == b"\x89PNG\r\n\x1a\n":
            OUT.write_bytes(blob)
            print("decoded b64_json straight to PNG ->", OUT)
        else:
            TMP.write_bytes(blob)
            print("decoded b64_json -> temp payload:", len(blob), "bytes, magic:", blob[:4].hex())
    elif item.get("url"):
        r = requests.get(item["url"], timeout=180)
        r.raise_for_status()
        blob = r.content
        if blob[:8] == b"\x89PNG\r\n\x1a\n":
            OUT.write_bytes(blob)
        else:
            TMP.write_bytes(blob)
        print("downloaded url ->", len(blob), "bytes")
    else:
        print("NO_IMAGE_PAYLOAD")
        return 7
    return 0


if __name__ == "__main__":
    sys.exit(main())
