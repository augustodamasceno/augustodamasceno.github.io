#!/usr/bin/env python3
"""
  Alisti Test Runner

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Runs the batteries, the tests and the audit that a change reaches, and nothing else.
#
#     python3 alisti/tests/run_all.py                     # what changed, with the three seeds
#     python3 alisti/tests/run_all.py --seeds 20261211    # with the seed of the repository only
#     python3 alisti/tests/run_all.py --list              # says what would run
#     python3 alisti/tests/run_all.py --all               # everything, changed or not
#     python3 alisti/tests/run_all.py --memory 3000       # each one under a cap of 3000 MB (systemd-run)
#     python3 alisti/tests/run_all.py --check             # runs nothing, says if everything ran with the present files
#
# A battery runs when its json is missing or old (run_js.made_from), or when Chromium changed.
#
# A test runs when something it read changed. While a test runs, Python tells this script each file it opens and each
# folder it lists (sys.addaudithook), and the modules it imported. When it passes, .passed.json keeps the SHA-256 of all
# of them, with the versions of Python and its libraries. The next time, the same files give the same answer, so the
# test is skipped. The audit works the same way, and AUDIT.md must also be the file it wrote. A test that starts
# another program, as test_page.py does, always runs, once, with the seed of the repository.
#
# .passed.json belongs to one computer and git does not keep it. Without it, everything runs. record.json is what git keeps
# of it: for each test, the files it read, one SHA-256 of them all, and the seeds it passed with. --check compares
# record.json with the files. It needs only Python, and GitHub runs it after each push. It trusts the record: it
# finds tests that were forgotten, and does not run them again.

import argparse
import hashlib
import importlib.metadata
import json
import os
import platform
import runpy
import subprocess
import sys
import tempfile
import time
import unittest
from functools import lru_cache
from pathlib import Path

sys.dont_write_bytecode = True
TESTS = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS))
import run_js  # noqa: E402

ROOT = TESTS.parent.parent
PASSED = TESTS / ".passed.json"
FLOORS = TESTS / "floors.json"
RECORD = TESTS / "record.json"
AUDIT = TESTS.parent / "AUDIT.md"
SEEDS = [run_js.SEED, 777, 31337]
# What the tests that start other programs read there. The texts of the site (_data/i18n.yml) are left out, since they
# change with every other page.
ALSO = {
    "test_page": ["alisti/index.html", "pt/alisti/index.html", "alisti/src/*.js", "_data/alisti*", "_layouts/*.html", "_includes/apps/alisti*.html",
                  "assets/js/pages/alisti*.js", "assets/css/pages/app.css"],
    "test_run": ["alisti/tests/run_all.py", "alisti/tests/run_js.py", "alisti/tests/harness.js"],
}
LIBRARIES = ["numpy", "scipy", "mpmath", "gmpy2"]
# Here and not in inside(): the first call opens files, and that would start the hook of Watch again.
TMP = tempfile.gettempdir()


# What a test read ---------------------------------------------------------------------------------------------------

@lru_cache(maxsize=None)
def sha(path):
    """SHA-256 of a file, or None when it is not there."""
    try:
        return hashlib.sha256((ROOT / path).read_bytes()).hexdigest()
    except OSError:
        return None


def names_in(path):
    """SHA-256 of the names in a folder, without the ones that a run makes. git does not keep an empty folder, so an empty
    folder counts as one that is not there."""
    try:
        names = sorted(p.name for p in (ROOT / path).iterdir() if not p.is_dir() or any(p.iterdir()))
    except OSError:
        names = []
    names = [n for n in names if not (n.startswith((".", "seed-")) or n in ("__pycache__", "record.json") or n.endswith(".part"))]
    return hashlib.sha256("\n".join(names).encode()).hexdigest()


def floors_of(files):
    """The lines of floors.json of these test files. The other lines do not matter to them."""
    floors = json.loads(FLOORS.read_text(encoding="utf-8")) if FLOORS.exists() else {}
    return {k: v for k, v in floors.items() if k.split(": ", 1)[0] in files}


def also(name):
    return {p.relative_to(ROOT).as_posix(): sha(p.relative_to(ROOT).as_posix()) for g in ALSO.get(name, []) for p in sorted(ROOT.glob(g))}


@lru_cache(maxsize=None)
def versions():
    out = {"python": platform.python_version()}
    for name in LIBRARIES:
        try:
            out[name] = importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError:
            out[name] = None
    return out


def inside(path):
    """The path from the root of the repository, or None for a file outside it or in the folder of temporary files."""
    try:
        full = Path(os.path.abspath(os.fsdecode(path)))
        return None if full.is_relative_to(TMP) else full.relative_to(ROOT).as_posix()
    except (TypeError, ValueError):
        return None


class Watch:
    """The files read, the folders listed and whether another program was started, from now on. What run_js.py reads
    to know if a json is old is left out: this script checks that first, and the json itself is among the files."""

    def __init__(self):
        self.files, self.folders, self.programs = set(), set(), False
        sys.addaudithook(self.event)

    def event(self, name, args):
        if name == "subprocess.Popen":
            self.programs = True
        elif name in ("open", "os.listdir", "os.scandir"):
            path = inside(args[0] if args and args[0] is not None else ".") if not isinstance(args[0], int) else None
            if path is None or self.outside():
                return
            if name != "open":
                self.folders.add(path)
            elif not (isinstance(args[1], str) and set(args[1]) & set("wax+")):
                self.files.add(path)

    @staticmethod
    def outside():
        """Whether run_js.py asked for it, or the import of a module, which record() adds, or the search for the version of a
        library, or shutil.rmtree, which gives names without their folder."""
        frame = sys._getframe(2)
        if frame and (frame.f_code.co_filename.startswith(("<frozen importlib", os.path.dirname(importlib.metadata.__file__)))
                      or frame.f_code.co_name.startswith("_rmtree")):
            return True
        while frame:
            if frame.f_code.co_filename == run_js.__file__:
                return True
            frame = frame.f_back
        return False

    def record(self):
        files = set(self.files)
        for m in list(sys.modules.values()):
            path = inside(m.__file__) if getattr(m, "__file__", None) else None
            if path:
                files.add(path)
        floors = FLOORS.relative_to(ROOT).as_posix()
        made = AUDIT.relative_to(ROOT).as_posix()
        mine = Path(__file__).resolve().relative_to(ROOT).as_posix()
        stems = sorted({Path(p).stem for p in files if Path(p).name.startswith("test_")})
        files -= {floors, made, mine}
        return {"files": {p: sha(p) for p in sorted(files)}, "folders": {p: names_in(p) for p in sorted(self.folders)},
                "floors": floors_of(stems) if floors in self.files else None, "of": stems, "with": versions()}


def same(name, old):
    """Whether everything that a passing run read is as it was."""
    return (bool(old) and old["with"] == versions() and old.get("also", {}) == also(name) and all(sha(p) == h for p, h in old["files"].items())
            and all(names_in(p) == h for p, h in old["folders"].items())
            and (old["floors"] is None or floors_of(old["of"]) == old["floors"]))


def watched(name, out):
    """Runs one test file, or the audit, in this process and writes what it read when it passes."""
    watch = Watch()
    if name == "audit":
        sys.argv = [str(TESTS / "audit.py")]
        runpy.run_path(sys.argv[0], run_name="__main__")
    elif not unittest.main(module=None, argv=["run_all.py", name], exit=False).result.wasSuccessful():
        sys.exit(1)
    record = {**watch.record(), "also": also(name), "programs": watch.programs}
    if name == "audit":
        record["made"] = sha(AUDIT.relative_to(ROOT).as_posix())
    Path(out).write_text(json.dumps(record), encoding="utf-8")


# What git keeps ----------------------------------------------------------------------------------------------------

def battery_of(path):
    """The battery whose json this is, with any seed, or None."""
    p = Path(path)
    ours = p.suffix == ".json" and (TESTS / f"{p.stem}.test.js").exists() and p.parts[:2] == ("alisti", "tests")
    return p.stem if ours else None


def digest(name, entry):
    """One SHA-256 for all that a test reads now. The json of a battery counts by what it was made from, which is the
    same for each seed."""
    reads = {p: run_js.made_from(battery_of(p)) if battery_of(p) else sha(p) for p in entry["files"]}
    all_ = [reads, {p: names_in(p) for p in entry["folders"]}, floors_of(entry["of"]), also(name)]
    return hashlib.sha256(json.dumps(all_, sort_keys=True).encode()).hexdigest()


def write_record(names, passed):
    """Writes record.json from the tests that passed with the present files."""
    out = {"results": {n: sha(f"alisti/tests/{n}.json") for n in names if n != "audit" and (TESTS / f"{n}.test.js").exists()}, "tests": {}}
    for name in names:
        if name.startswith("test_") or name == "audit":
            good = [s for s in SEEDS if same(name, passed.get(f"{name} {s}"))]
            if good:
                old = passed[f"{name} {good[0]}"]
                files = sorted({f"alisti/tests/{battery_of(p)}.json" if battery_of(p) else p for p in old["files"]})
                entry = {"files": files, "folders": sorted(old["folders"]), "of": old["of"]}
                out["tests"][name] = {**entry, "sha": digest(name, entry), "seeds": good}
                if name == "audit":
                    out["tests"][name]["made"] = old["made"]
    RECORD.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")


def check_record(batteries, tests):
    """What did not run with the present files, by record.json."""
    record = json.loads(RECORD.read_text(encoding="utf-8")) if RECORD.exists() else {"results": {}, "tests": {}}
    bad = []
    for name in batteries:
        if not made_now(name, run_js.SEED):
            bad.append(f"battery {name}: alisti/tests/{name}.json is not from the present files")
        elif record["results"].get(name) != sha(f"alisti/tests/{name}.json"):
            bad.append(f"battery {name}: alisti/tests/{name}.json is not the one that was tested")
    for name in [*tests, "audit"]:
        entry = record["tests"].get(name)
        seeds = SEEDS if name[len("test_"):] in batteries else SEEDS[:1]
        if not entry:
            bad.append(f"{name}: it did not pass")
        elif digest(name, entry) != entry["sha"]:
            bad.append(f"{name}: something it reads changed after it passed")
        elif set(seeds) - set(entry["seeds"]):
            bad.append(f"{name}: it did not pass with the seeds {', '.join(str(s) for s in seeds if s not in entry['seeds'])}")
        elif name == "audit" and entry["made"] != sha(AUDIT.relative_to(ROOT).as_posix()):
            bad.append("audit: AUDIT.md is not the file it wrote")
    return bad


# What runs ----------------------------------------------------------------------------------------------------------

def made_now(name, seed):
    """Whether the json of a battery is from the present files."""
    path = run_js.folder(seed) / f"{name}.json"
    if not path.exists():
        return False
    with path.open(encoding="utf-8") as f:
        head = [next(f, "") for _ in range(8)]
    return f'  "made_from": "{run_js.made_from(name)}",\n' in head and f'  "seed": {seed},\n' in head


def keep(passed):
    part = PASSED.with_suffix(".part")
    part.write_text(json.dumps(passed, indent=0, sort_keys=True), encoding="utf-8")
    part.replace(PASSED)


def main():
    ap = argparse.ArgumentParser(description="Runs the batteries, the tests and the audit that a change reaches.")
    ap.add_argument("--seeds", nargs="+", type=int, default=SEEDS, help="the seeds, the three of SEEDS if left out")
    ap.add_argument("--check", action="store_true", help="run nothing, say if everything ran with the present files")
    ap.add_argument("--all", action="store_true", help="everything, changed or not")
    ap.add_argument("--list", action="store_true", help="only say what would run")
    ap.add_argument("--memory", type=int, help="a cap for each one, in MB (needs systemd-run)")
    ap.add_argument("--watch", nargs=2, help=argparse.SUPPRESS)
    args = ap.parse_args()
    if args.watch:
        return watched(*args.watch)

    batteries = sorted(p.name[: -len(".test.js")] for p in TESTS.glob("*.test.js"))
    tests = sorted(p.stem for p in TESTS.glob("test_*.py"))
    if args.check:
        bad = check_record(batteries, tests)
        if bad:
            sys.exit("\n".join(bad) + "\n\nRun python3 alisti/tests/run_all.py and commit the files it writes.")
        print(f"The {len(batteries)} batteries, the {len(tests)} tests and the audit ran with these files, with the seeds {', '.join(map(str, SEEDS))}.")
        return
    passed = json.loads(PASSED.read_text(encoding="utf-8")) if PASSED.exists() and not args.all else {}
    chromium = subprocess.run(["chromium", "--version"], capture_output=True, text=True).stdout.strip()
    cap = ["systemd-run", "--user", "--scope", "-q", "-p", f"MemoryMax={args.memory}M", "-p", "MemorySwapMax=0"] if args.memory else []
    failed, ran, skipped, started = [], 0, 0, time.time()

    def step(what, seed, command, env=None):
        """Runs one command, says how it went and returns whether it passed."""
        nonlocal ran
        ran += 1
        at = time.time()
        r = subprocess.run([*cap, *command], cwd=ROOT, env={**os.environ, **(env or {})}, stdout=subprocess.PIPE,
                           stderr=subprocess.STDOUT, text=True)
        print(f"{'ok  ' if r.returncode == 0 else 'FAIL'} {what} (seed {seed}), {time.time() - at:.0f} s", flush=True)
        if r.returncode:
            print(r.stdout[-6000:], flush=True)
            failed.append(f"{what} (seed {seed})")
        return r.returncode == 0

    def check(name, seed):
        """Runs a test, or the audit, unless it passed with the same files."""
        nonlocal skipped
        mark = f"{name} {seed}"
        old = passed.get(mark)
        if same(name, old) and not old["programs"] and (name != "audit" or sha(AUDIT.relative_to(ROOT).as_posix()) == old["made"]):
            skipped += 1
            return
        if args.list:
            print(f"{name} (seed {seed})")
            return
        out = TESTS / ".watch.part"
        out.unlink(missing_ok=True)
        passed.pop(mark, None)
        if step(name, seed, [sys.executable, str(TESTS / "run_all.py"), "--watch", name, str(out)], {"ALISTI_SEED": str(seed)}):
            passed[mark] = json.loads(out.read_text(encoding="utf-8"))
        out.unlink(missing_ok=True)
        keep(passed)

    def reads(name, seed, old):
        """Whether a test reads the json of one of these batteries, which are going to run."""
        files = (passed.get(f"{name} {seed}") or {"files": []})["files"]
        return name[len("test_"):] in old or any(battery_of(p) in old for p in files)

    for seed in dict.fromkeys(args.seeds):
        old = [n for n in batteries if passed.get(f"battery {n} {seed}") != chromium or not made_now(n, seed)]
        skipped += len(batteries) - len(old)
        for name in old:
            if args.list:
                print(f"battery {name} (seed {seed})")
                continue
            passed.pop(f"battery {name} {seed}", None)
            if step(f"battery {name}", seed, [sys.executable, str(TESTS / "run_js.py"), "--seed", str(seed), name]):
                passed[f"battery {name} {seed}"] = chromium
            keep(passed)
        sha.cache_clear()
        for name in tests:
            # A test with no battery reads no random case, so one seed is enough.
            if seed == run_js.SEED or name[len("test_"):] in batteries:
                if args.list and reads(name, seed, old):
                    print(f"{name} (seed {seed})")
                else:
                    check(name, seed)
        if seed == run_js.SEED:
            if args.list and reads("audit", seed, old):
                print(f"audit (seed {seed})")
            else:
                check("audit", seed)

    if args.list:
        return
    sha.cache_clear()
    write_record([*batteries, *tests, "audit"], passed)
    print(f"{ran} ran, {skipped} had not changed, {len(failed)} failed, {(time.time() - started) / 60:.0f} min")
    if failed:
        sys.exit("Failed: " + ", ".join(failed))


if __name__ == "__main__":
    main()
