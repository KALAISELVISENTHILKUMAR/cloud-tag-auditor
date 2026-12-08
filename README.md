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
