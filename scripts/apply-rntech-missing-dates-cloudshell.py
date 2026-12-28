#!/usr/bin/env python3
"""
Separate Cloud Shell REST apply script for the 27 verified RN-TECH students
missing `createdAt` in Firestore `users/{uid}`.

Scope:
  - Project:   attendance-app-22f96
  - Institute: Mes7zJI4N6RGtVb0L8u5 (RN-TECH COMPUTER ACADEMY)
  - Targets:   Exact 27 UIDs + Auth creation timestamps from approved audit

Safety:
  - Default mode is READ-ONLY DRY-RUN (pass --apply to write).
  - Re-reads every target doc before any write and aborts on ANY mismatch
    (missing doc, role != student, instituteId != Mes7zJI4N6RGtVb0L8u5,
    uid mismatch, or any of createdAt/signupAt/registeredAt already set).
  - Saves a local JSON before-state backup before writing.
  - Requires exact typed confirmation: APPLY 27
  - Uses Firestore updateMask.fieldPaths=createdAt and
    currentDocument.updateTime preconditions to write ONLY `createdAt`.
  - Verifies all 27 updated docs afterward and prints final totals.
"""

import argparse
import datetime
import json
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

PROJECT_ID = "attendance-app-22f96"
INSTITUTE_ID = "Mes7zJI4N6RGtVb0L8u5"
FIRESTORE_BASE = f"https://firestore.googleapis.com/v1/projects/{PROJECT_ID}/databases/(default)/documents"

TARGETS = [
    ("1OaOwodah6gBydGzZz2aF4S52Ii1", "2026-05-07T03:32:42.234Z"),
    ("47ruuuuB4bTx2HAueAR4yHlfpyP2", "2026-06-23T03:41:38.258Z"),
    ("4HgSu5mfVZdQgcgoFFMfAw5wFQo2", "2026-06-06T19:35:10.460Z"),
    ("A5LDGUtn53b5NUHXT0KttNowm5i2", "2026-06-01T03:16:43.435Z"),
    ("B0nPS6nppRRnqWSIvOF0ghCAkOn1", "2026-07-01T04:13:06.282Z"),
    ("Idnid7HgghdapdhhBWuWnbMGVSx2", "2026-05-06T03:06:18.585Z"),
    ("Lm56lwhvgHSNKrr4O8kYd1YxcOy2", "2026-05-07T02:33:34.314Z"),
    ("NeoSdSBxBdgMgNKxl4O6GddZrvh1", "2026-07-02T03:13:03.612Z"),
    ("SiTxuYkj3rdpxJyhfR65FAJyrqz2", "2026-05-27T03:45:17.301Z"),
    ("TibJt9KlPYPfxivl75AIKBIBHOt1", "2026-06-02T03:39:24.982Z"),
    ("WUfGYHeou4ZzLaLSX3MC7WlgeFf2", "2026-05-21T03:53:20.406Z"),
    ("aIkovv7LrlREldURT3Ggn8V6OW22", "2026-07-01T05:02:05.954Z"),
    ("bEd7LygV4mRRCA9X3UhnM6OgOUm2", "2026-05-08T02:52:00.701Z"),
    ("brsPREnNJZMcN7tqFwUtWzUm0sv1", "2026-06-01T15:46:59.081Z"),
    ("ceREuzUmNIZOR6AKohM8MP4amvu2", "2026-05-23T04:45:19.150Z"),
    ("dKQ09pNFM2VnX5ws1hUFOOHkZZ63", "2026-05-06T02:48:59.132Z"),
    ("dakHCkSvkMexrG1O3BelsiY9ZxB3", "2026-07-01T05:08:17.815Z"),
    ("fILlCEE6m9a1tr8HdQDTzRgeskv2", "2026-09-15T06:36:15.040Z"),
    ("fqI7o7052DMW1SpidyiIAb3lk7N2", "2026-05-07T02:37:37.270Z"),
    ("hmRK6KqjfQXcUWdtfbs13omSHae2", "2026-05-23T04:47:32.072Z"),
    ("hwxsMucVZXbLhUkn8JvRMboCMbj1", "2026-06-23T03:42:30.443Z"),
    ("iOElEpZ46wecCwQXCWGzgqPza8D3", "2026-05-07T03:37:36.918Z"),
    ("iPGCX9H989cv1JCjLJFkUiNwH1Y2", "2026-05-08T03:35:35.604Z"),
    ("kKuc5JpA7NPdOAH3QfCg4sI4kGr1", "2026-06-22T05:11:54.937Z"),
    ("oGXyocBhaXSvzGOkMrIa2wAdcF03", "2026-05-06T03:44:27.806Z"),
    ("qeyakdelenSPJKDSNNeQxhibK2s1", "2026-05-06T03:44:18.510Z"),
    ("vgihRs0xemSabLBVka22QA6zZff1", "2026-07-01T04:20:30.605Z"),
]


def get_access_token() -> str:
    out = subprocess.check_output(
        ["gcloud", "auth", "print-access-token"],
        stderr=subprocess.STDOUT,
        text=True,
    ).strip()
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
        raise RuntimeError(f"HTTP {exc.code} on {method} {url}: {err_body}") from exc


def fs_str(field: dict | None) -> str:
    if isinstance(field, dict) and "stringValue" in field:
        return str(field["stringValue"])
    return ""


def is_missing_date_field(field: dict | None) -> bool:
    if field is None or not isinstance(field, dict) or not field:
        return True
    if "nullValue" in field:
        return True
    if "stringValue" in field and str(field["stringValue"]).strip() == "":
        return True
    return False


def parse_iso_ms(iso_str: str) -> int:
    norm = iso_str.replace("Z", "+00:00")
    dt = datetime.datetime.fromisoformat(norm)
    return int(round(dt.timestamp() * 1000))


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply verified createdAt backfill for 27 RN-TECH students.")
    parser.add_argument("--apply", action="store_true", help="Execute Firestore PATCH updates (default is dry-run).")
    args = parser.parse_args()

    assert len(TARGETS) == 27, f"Expected 27 targets, found {len(TARGETS)}"
    token = get_access_token()

    print(f"Project:   {PROJECT_ID}")
    print(f"Institute: {INSTITUTE_ID}")
    print(f"Mode:      {'APPLY' if args.apply else 'DRY-RUN (read-only)'}")
    print(f"Re-reading and verifying all {len(TARGETS)} target documents...")

    verified = []
    mismatches = []
    before_backup = []

    for uid, expected_ts in TARGETS:
        doc_url = f"{FIRESTORE_BASE}/users/{urllib.parse.quote(uid, safe='')}"
        try:
            doc = api_request(doc_url, token, method="GET")
        except Exception as exc:
            mismatches.append({"uid": uid, "reason": str(exc)})
            continue

        fields = doc.get("fields", {})
        role = fs_str(fields.get("role")).strip().lower()
        inst = fs_str(fields.get("instituteId")).strip()
        field_uid = fs_str(fields.get("uid")).strip() or uid
        update_time = doc.get("updateTime", "")

        reasons = []
        if role != "student":
            reasons.append(f"role={role!r} != 'student'")
        if inst != INSTITUTE_ID:
            reasons.append(f"instituteId={inst!r} != {INSTITUTE_ID!r}")
        if field_uid != uid:
            reasons.append(f"fields.uid={field_uid!r} != {uid!r}")
        if not update_time:
            reasons.append("missing document updateTime")
        for key in ("createdAt", "signupAt", "registeredAt"):
            if not is_missing_date_field(fields.get(key)):
                reasons.append(f"{key} already present: {fields.get(key)}")

        if reasons:
            mismatches.append({"uid": uid, "reasons": reasons})
            continue

        before_backup.append({"uid": uid, "document": doc})
        verified.append({
            "uid": uid,
            "updateTime": update_time,
            "createdAt": expected_ts,
        })

    print(f"Pre-check complete: verified={len(verified)}/{len(TARGETS)}, mismatches={len(mismatches)}")
    if mismatches:
        print("ABORTING: Verification mismatches detected (zero writes performed):", file=sys.stderr)
        print(json.dumps(mismatches, indent=2), file=sys.stderr)
        return 1

    if not args.apply:
        print("Dry-run passed. All 27 targets verified eligible for createdAt-only PATCH:")
        for item in verified:
            print(f"  {item['uid']} -> createdAt={item['createdAt']} (precondition updateTime={item['updateTime']})")
        print("No Firestore writes were performed. Re-run with --apply when ready.")
        return 0

    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_path = f"backup-rntech-users-before-createdAt-{stamp}.json"
    with open(backup_path, "w", encoding="utf-8") as fh:
        json.dump(
            {
                "projectId": PROJECT_ID,
                "instituteId": INSTITUTE_ID,
                "capturedAtUtc": stamp,
                "count": len(before_backup),
                "documents": before_backup,
            },
            fh,
            indent=2,
        )
    print(f"Saved local before-state backup: {backup_path}")

    confirm = input("Type APPLY 27 to patch ONLY createdAt on these 27 student documents: ").strip()
    if confirm != "APPLY 27":
        print("Confirmation did not match 'APPLY 27'. Aborted with zero writes.")
        return 1

    patched = 0
    patch_errors = []
    for item in verified:
        uid = item["uid"]
        q_update_time = urllib.parse.quote(item["updateTime"], safe="")
        patch_url = (
            f"{FIRESTORE_BASE}/users/{urllib.parse.quote(uid, safe='')}"
            f"?updateMask.fieldPaths=createdAt&currentDocument.updateTime={q_update_time}"
        )
        body = {"fields": {"createdAt": {"timestampValue": item["createdAt"]}}}
        try:
            api_request(patch_url, token, method="PATCH", body=body)
            patched += 1
        except Exception as exc:
            patch_errors.append({"uid": uid, "error": str(exc)})

    post_verified = 0
    post_errors = []
    for item in verified:
        uid = item["uid"]
        doc_url = f"{FIRESTORE_BASE}/users/{urllib.parse.quote(uid, safe='')}"
        try:
            after_doc = api_request(doc_url, token, method="GET")
            after_fields = after_doc.get("fields", {})
            actual_ts = (after_fields.get("createdAt") or {}).get("timestampValue", "")
            role = fs_str(after_fields.get("role")).strip().lower()
            inst = fs_str(after_fields.get("instituteId")).strip()
            if (
                actual_ts
                and parse_iso_ms(actual_ts) == parse_iso_ms(item["createdAt"])
                and role == "student"
                and inst == INSTITUTE_ID
            ):
                post_verified += 1
            else:
                post_errors.append({
                    "uid": uid,
                    "expected": item["createdAt"],
                    "actual": actual_ts,
                    "role": role,
                    "instituteId": inst,
                })
        except Exception as exc:
            post_errors.append({"uid": uid, "error": str(exc)})

    print("\n=== Final Summary ===")
    print(f"Targets:          {len(TARGETS)}")
    print(f"Pre-verified:     {len(verified)}")
    print(f"Backup file:      {backup_path}")
    print(f"Patched:          {patched}")
    print(f"Patch errors:     {len(patch_errors)}")
    print(f"Post-verified:    {post_verified}")
    print(f"Post-verify errs: {len(post_errors)}")

    if patch_errors or post_errors:
        print("Errors:", json.dumps({"patch_errors": patch_errors, "post_errors": post_errors}, indent=2), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"APPLY_FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
