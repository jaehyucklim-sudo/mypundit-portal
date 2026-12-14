"""Import the source case snapshot captured when the user resumed on December 14."""
from pathlib import Path
from copy import deepcopy
from datetime import datetime, timezone
import json
import shutil

root = Path(__file__).resolve().parents[1]
captures = Path(r"C:\Users\user\.codex\visualizations\2026\12\10\01a25f23-da6c-7651-988a-7343c8a85ba4\fidelity-recheck")
seed_path = root / "public/workflow-seed.json"
state_path = root / ".local-data/state.json"
evidence_path = root / "reference/approved-source-inputs.json"
seed = json.loads(seed_path.read_text(encoding="utf-8"))
state = json.loads(state_path.read_text(encoding="utf-8"))
evidence = json.loads(evidence_path.read_text(encoding="utf-8"))
assert state["cases"]["39"] == seed["cases"]["39"], "Case 39 has local edits; do not overwrite."

def read(name, envelope=True):
    result = json.loads((captures / f"resume-source-case39-{name}.json").read_text(encoding="utf-8"))
    if envelope:
        assert result["ok"] is True
        return result["data"]
    return result

case = deepcopy(seed["cases"]["39"])
case["context"] = read("current")
reviews = read("reviews", False)
case["context"]["reviews"] = [{**review, **reviews[str(review["id"])], "snapshot_captured": True} for review in case["context"]["reviews"]]
case["status"] = read("workbook_status")
workbooks = read("workbooks", False)
case["workbooks"] = {key: {k: value[k] for k in ("body", "revision", "saved")} for key, value in workbooks.items()}
case["files"] = [{**file, "external_missing": True} for file in read("files")]
for key in ("quote", "receipt", "signatures"):
    case[key] = read(key)
case["events"] = [{**event, "source_capture": True} for event in read("events")]
case["inputs_capture_id"] = "2026-12-14-case39-recheck-v1"
assert len(case["status"]) == len(case["workbooks"]) == 20
assert len(case["files"]) == 6
assert case["context"]["case"]["stage"] == "COMPLETED"

backup = root / "qa/fidelity-resume-before"
backup.mkdir(exist_ok=True)
for src in (seed_path, state_path, evidence_path):
    dst = backup / src.name
    assert not dst.exists(), f"Backup already exists: {dst}"
    shutil.copy2(src, dst)

seed["cases"]["39"] = case
seed["source_revision"] = case["inputs_capture_id"]
detail = evidence["details"]["39"]
detail.update(context=read("current"), status=case["status"], workbooks=workbooks,
              reviews={key: value for key, value in reviews.items() if value["target_type"] == "WORKBOOK"})
evidence.setdefault("rechecks", []).append({"case_id": 39, "captured_at": datetime.now(timezone.utc).isoformat(),
    "source_files": "fidelity-recheck/resume-source-case39-*.json", "reason": "Source case reached completion while the comparison was paused."})
for path, value in ((seed_path, seed), (evidence_path, evidence)):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
print("Case 39 refreshed: 20 workbooks, 4 review snapshots, 6 attachment metadata; original file bytes excluded.")
