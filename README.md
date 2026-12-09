# Cloud Tag Auditor

Audit a local resource inventory for missing ownership and cost-allocation tags. This is an AI-assisted starter with synthetic sample data, not a deployed service.

## Requirements and setup

Python 3.10 or later. No packages, credentials, or setup scripts are needed. Download or clone this repository, then open a terminal in its root. On Windows, use `py -3` if `python3` is unavailable.

## Run the demo

```bash
python3 audit.py demo.csv
```

The synthetic demo produces **1 finding** and exits with status `1`. Replace `demo.csv` with your own local file using the same format.

`resource_id` must be unique; each resource needs nonblank `environment`, `owner`, and `cost_center` columns. Additional columns are allowed.

| Exit code | Meaning |
| --- | --- |
| 0 | Valid input with no findings |
| 1 | Valid input with findings; see JSON on stdout |
| 2 | Missing or invalid input; see stderr |

## Tests

```bash
python3 -m unittest discover -v
```

## Limits

Does not query a cloud provider, enforce approved tag values, or infer who owns a resource. Supply an exported or synthetic CSV.

## Practice task

Change one value in the sample, predict the result, and explain the checker’s decision. Add a new test before extending a rule.

## Monitor an actual local export

Run a bounded watch session on the one file you choose:

```sh
python3 watch.py demo.csv --report watch-report.json --interval 0.5 --duration 5
python3 -m unittest discover -v
```

Point the watcher at your own authorized inventory exporter, keeping the existing CSV headers. It does not call a cloud API, fetch accounts, or modify tags.

Start an exporter separately or atomically replace the file while the watch runs. The watcher audits the initial state and every sampled content change, records a SHA-256 digest, streams one JSON line per revision, and atomically updates the separate JSON report. Added/resolved findings are compared to the previous **valid** export. A missing or malformed export overwrites the old report with an explicit invalid state, not a clean audit. Short-lived intermediate changes between polls can be missed; choose the interval and have your exporter use atomic replacement.

Exit status is the final state: 0 clean, 1 review needed, 2 invalid or missing (or setup error), 130 interrupted. Keep the input and output directories under trusted local control and use a dedicated output file. Audited input is bounded to 4 MiB. No hosted or cloud execution tested; the CLI and live file replacements were tested locally. AI-assisted implementation.
