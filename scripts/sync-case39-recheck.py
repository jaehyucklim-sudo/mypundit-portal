"""Import the explicitly captured 2026-12-11 source changes, preserving local edits."""
from pathlib import Path
from copy import deepcopy
import json
import shutil

root = Path(__file__).resolve().parents[1]
captures = Path(r"C:\Users\user\.codex\visualizations\2026\12\10\01a25f23-da6c-7651-988a-7343c8a85ba4\fidelity-recheck")
seed_path = root / "public/workflow-seed.json"
state_path = root / ".local-data/state.json"
seed = json.loads(seed_path.read_text(encoding="utf-8"))
state = json.loads(state_path.read_text(encoding="utf-8"))
assert state["cases"]["39"] == seed["cases"]["39"], "Case 39 has local edits; do not overwrite."

def captured(name):
    result = json.loads((captures / f"source-case39-{name}.json").read_text(encoding="utf-8"))
    assert result["ok"] is True
    return result["data"]

case = deepcopy(seed["cases"]["39"])
old_reviews = {str(review["id"]): review for review in case["context"]["reviews"]}
case["context"] = captured("current")
case["context"]["reviews"] = [
    {**old_reviews.get(str(review["id"]), {}), **review}
    for review in case["context"]["reviews"]
]
case["status"] = captured("status")
for section in ("personal", "travel"):
    data = captured(section)
    case["workbooks"][f"88:2025:{section}"] = {
        key: data[key] for key in ("body", "revision", "saved")
    }
case["files"] = captured("files")
case["events"] = [{**event, "source_capture": True} for event in captured("events")]
case["inputs_capture_id"] = "2026-12-11-case39-recheck-v1"
assert all(f"{row['person_id']}:{row['tax_year']}:{row['section_key']}" in case["workbooks"] for row in case["status"])
backup = root / "qa/fidelity-recheck-before"
backup.mkdir(exist_ok=True)
for src in (seed_path, state_path):
    dst = backup / src.name
    assert not dst.exists(), f"Backup already exists: {dst}"
    shutil.copy2(src, dst)

seed["cases"]["39"] = case
seed["source_revision"] = "2026-12-11-case39-recheck-v1"
seed_path.write_text(json.dumps(seed, ensure_ascii=False, indent=2), encoding="utf-8")
print("Updated case 39: payment, checklist, guides, 2 workbooks, 16 captured events; other cases unchanged.")
