"""Audit a local resource inventory for missing ownership and cost-allocation tags."""
import argparse
import json
from pathlib import Path
import sys

import csv
import io


def inspect(data):
    rows = csv.DictReader(io.StringIO(data), strict=True)
    fields = rows.fieldnames or []
    required = ("resource_id", "environment", "owner", "cost_center")
    if len(fields) != len(set(fields)) or not set(required) <= set(fields):
        raise ValueError("Expected unique headers including " + ", ".join(required))
    seen, findings = set(), []
    for index, row in enumerate(rows, 2):
        if None in row or any(value is None for value in row.values()):
            raise ValueError(f"Row {index}: column count does not match header")
        name = row["resource_id"].strip()
        if not name or name in seen:
            raise ValueError(f"Row {index}: resource_id must be nonempty and unique")
        seen.add(name)
        for tag in required[1:]:
            if not row[tag].strip():
                findings.append({"resource": name, "rule": "missing_tag", "tag": tag})
    if not seen:
        raise ValueError("Inventory has no resources")
    return findings


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Local file to review")
    args = parser.parse_args()
    try:
        data = args.input.read_text(encoding="utf-8-sig")
        findings = inspect(data)
    except (OSError, ValueError, csv.Error) as error:
        print(f"Invalid input: {error}", file=sys.stderr)
        return 2
    print(json.dumps({"finding_count": len(findings), "findings": findings}, indent=2))
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main())
