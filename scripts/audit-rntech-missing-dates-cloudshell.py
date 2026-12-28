#!/usr/bin/env python3
"""
Read-only Cloud Shell audit for RN-TECH students missing a valid registration date
in Firestore `users/{uid}` (`createdAt` / `signupAt` / `registeredAt`).

Uses:
  - Signed-in `gcloud auth print-access-token` (no service-account key)
  - Official Firestore REST API v1 (`documents/institutes`, `documents:runQuery`)
  - Official Firebase Auth Identity Toolkit REST API v1 (`accounts:lookup`)

Strictly READ-ONLY: performs zero writes and retrieves only UID + Auth creation timestamp.
"""

import argparse
import datetime
import json
import re
import subprocess
import sys
import urllib.error
import urllib.request

PROJECT_ID = "attendance-app-22f96"
FIRESTORE_BASE = f"https://firestore.googleapis.com/v1/projects/{PROJECT_ID}/databases/(default)/documents"
AUTH_LOOKUP_URL = f"https://identitytoolkit.googleapis.com/v1/projects/{PROJECT_ID}/accounts:lookup"


def get_access_token() -> str:
    try:
        out = subprocess.check_output(
            ["gcloud", "auth", "print-access-token"],
            stderr=subprocess.STDOUT,
            text=True,
        ).strip()
    except FileNotFoundError:
        raise RuntimeError("gcloud CLI not found. Run this script in Google Cloud Shell.")
    except subprocess.CalledProcessError as exc:
        raise RuntimeError(f"gcloud auth print-access-token failed: {exc.output.strip()}")
    if not out:
        raise RuntimeError("Empty access token returned by gcloud.")
    return out


def api_request(url: str, token: str, method: str = "GET", body: dict | None = None) -> dict:
    headers = {
        "Authorization": f"Bearer {token}",
        "X-Goog-User-Project": PROJECT_ID,
        "Accept": "application/json",
    }
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code} on {url}: {err_body}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Network error on {url}: {exc.reason}") from exc


def fs_str(field: dict | None) -> str:
    if not isinstance(field, dict):
        return ""
    if "stringValue" in field:
        return str(field["stringValue"])
    return ""


def fs_field_summary(field: dict | None) -> str:
    if not isinstance(field, dict) or not field or "nullValue" in field:
        return "<missing/null>"
    for k, v in field.items():
        return f"{k}={v}"
    return "<unknown>"


def fs_to_ymd(field: dict | None) -> str:
    """Mirrors toYmd() in js/adminAttendance.js for Firestore REST API field values."""
    if not isinstance(field, dict) or not field or "nullValue" in field:
        return ""
    if "timestampValue" in field:
        raw = str(field["timestampValue"])
        return raw[:10] if re.match(r"^\d{4}-\d{2}-\d{2}", raw) else ""
    if "stringValue" in field:
        raw = str(field["stringValue"])
        return raw[:10] if re.match(r"^\d{4}-\d{2}-\d{2}", raw) else ""
    if "integerValue" in field:
        ms = int(field["integerValue"])
        return datetime.datetime.fromtimestamp(ms / 1000.0, tz=datetime.timezone.utc).strftime("%Y-%m-%d")
    if "doubleValue" in field:
        ms = float(field["doubleValue"])
        return datetime.datetime.fromtimestamp(ms / 1000.0, tz=datetime.timezone.utc).strftime("%Y-%m-%d")
    if "mapValue" in field:
        sec_field = (field["mapValue"].get("fields") or {}).get("seconds")
        if isinstance(sec_field, dict) and ("integerValue" in sec_field or "doubleValue" in sec_field):
            sec = float(sec_field.get("integerValue", sec_field.get("doubleValue")))
            return datetime.datetime.fromtimestamp(sec, tz=datetime.timezone.utc).strftime("%Y-%m-%d")
    return ""


def list_institutes(token: str) -> list[dict]:
    institutes = []
    page_token = ""
    while True:
        url = f"{FIRESTORE_BASE}/institutes?pageSize=100"
        if page_token:
            url += f"&pageToken={page_token}"
        res = api_request(url, token)
        for doc in res.get("documents", []):
            inst_id = doc["name"].rsplit("/", 1)[-1]
            fields = doc.get("fields", {})
            institutes.append({
                "id": inst_id,
                "name": fs_str(fields.get("name")) or fs_str(fields.get("displayName")) or inst_id,
            })
        page_token = res.get("nextPageToken", "")
        if not page_token:
            break
    return institutes


def query_students_by_institute(token: str, institute_id: str) -> list[dict]:
    body = {
        "structuredQuery": {
            "from": [{"collectionId": "users"}],
            "where": {
                "compositeFilter": {
                    "op": "AND",
                    "filters": [
                        {
                            "fieldFilter": {
                                "field": {"fieldPath": "role"},
                                "op": "EQUAL",
                                "value": {"stringValue": "student"},
                            }
                        },
                        {
                            "fieldFilter": {
                                "field": {"fieldPath": "instituteId"},
                                "op": "EQUAL",
                                "value": {"stringValue": institute_id},
                            }
                        },
                    ],
                }
            },
        }
    }
    res = api_request(f"{FIRESTORE_BASE}:runQuery", token, method="POST", body=body)
    docs = []
    if isinstance(res, list):
        for row in res:
            if "document" in row:
                docs.append(row["document"])
    return docs


def lookup_auth_creation_times(token: str, uids: list[str]) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for i in range(0, len(uids), 100):
        batch = uids[i : i + 100]
        res = api_request(AUTH_LOOKUP_URL, token, method="POST", body={"localId": batch})
        for user in res.get("users", []):
            uid = user.get("localId")
            created_ms_str = user.get("createdAt")
            if uid:
                found[uid] = {
                    "uid": uid,
                    "createdAtMs": created_ms_str,
                }
    return found


def main() -> int:
    parser = argparse.ArgumentParser(description="Read-only audit of missing student registration dates.")
    parser.add_argument("--institute-id", default="", help="Optional exact Firestore instituteId")
    parser.add_argument("--match", default="RN-TECH", help="Institute name substring filter (default: RN-TECH)")
    args = parser.parse_args()

    token = get_access_token()
    institutes = list_institutes(token)

    if args.institute_id:
        selected = [i for i in institutes if i["id"] == args.institute_id]
        if not selected:
            print(f"ERROR: Institute ID '{args.institute_id}' not found.", file=sys.stderr)
            return 1
    else:
        needle = args.match.strip().lower()
        selected = [i for i in institutes if needle in i["name"].lower() or needle in i["id"].lower()]
        if len(selected) != 1:
            print("Matched institutes:", json.dumps(selected, indent=2))
            print("ERROR: Re-run with --institute-id=<ID> to select the exact institute.", file=sys.stderr)
            return 1

    inst = selected[0]
    student_docs = query_students_by_institute(token, inst["id"])

    valid_students = []
    missing_students = []
    uid_mismatches = []

    for doc in student_docs:
        doc_uid = doc["name"].rsplit("/", 1)[-1]
        fields = doc.get("fields", {})
        field_uid = fs_str(fields.get("uid")) or doc_uid

        if field_uid != doc_uid:
            uid_mismatches.append({"docId": doc_uid, "fieldUid": field_uid})
            continue

        c_ymd = fs_to_ymd(fields.get("createdAt"))
        s_ymd = fs_to_ymd(fields.get("signupAt"))
        r_ymd = fs_to_ymd(fields.get("registeredAt"))
        resolved = c_ymd or s_ymd or r_ymd

        if resolved:
            valid_students.append({"uid": doc_uid, "resolvedYmd": resolved})
            continue

        missing_students.append({
            "uid": doc_uid,
            "createdAt": fs_field_summary(fields.get("createdAt")),
            "signupAt": fs_field_summary(fields.get("signupAt")),
            "registeredAt": fs_field_summary(fields.get("registeredAt")),
        })

    missing_uids = [m["uid"] for m in missing_students]
    auth_map = lookup_auth_creation_times(token, missing_uids) if missing_uids else {}

    proposed = []
    unmatched = []
    for item in missing_students:
        uid = item["uid"]
        auth_info = auth_map.get(uid)
        ms_str = (auth_info or {}).get("createdAtMs")
        if not ms_str or not str(ms_str).isdigit():
            unmatched.append({**item, "reason": "No Auth record or missing createdAt metadata"})
            continue

        dt = datetime.datetime.fromtimestamp(int(ms_str) / 1000.0, tz=datetime.timezone.utc)
        iso_utc = dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"
        proposed.append({
            "uid": uid,
            "existing": {
                "createdAt": item["createdAt"],
                "signupAt": item["signupAt"],
                "registeredAt": item["registeredAt"],
            },
            "authCreationTimeUtc": iso_utc,
            "proposedWrite": {"createdAt": {"timestampValue": iso_utc}},
            "resultingTrackingYmd": iso_utc[:10],
        })

    report = {
        "projectId": PROJECT_ID,
        "institute": inst,
        "mode": "READ_ONLY_AUDIT",
        "counts": {
            "totalStudentsInInstitute": len(student_docs),
            "alreadyValid": len(valid_students),
            "missingRegistrationDate": len(missing_students),
            "matchedAuthRecords": len(proposed),
            "unmatchedOrMissingAuth": len(unmatched),
            "uidMismatches": len(uid_mismatches),
        },
        "proposedBackfill": proposed,
        "unmatched": unmatched,
        "uidMismatches": uid_mismatches,
    }
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"AUDIT_FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
