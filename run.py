"""Starts everything the panel needs with one command: the API, the watcher and the web app.

Run: python run.py        then open http://localhost:5173
Stop with Ctrl+C.
"""

import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND, FRONTEND = ROOT / "backend", ROOT / "frontend"
MANAGE = [sys.executable, str(BACKEND / "manage.py")]


def main() -> int:
    npm = shutil.which("npm")
    if npm is None:
        print("Node.js is missing. Install Node 22.12 or later, or run only `python -m muxpay.demo`.")
        return 1
    if not (BACKEND / ".env").exists():
        shutil.copy(BACKEND / ".env.example", BACKEND / ".env")
    subprocess.run([*MANAGE, "migrate", "--verbosity", "0"], check=True)
    if not (FRONTEND / "node_modules").exists():
        print("Installing the web app's packages (first run only)...")
        subprocess.run([npm, "install"], cwd=FRONTEND, check=True)

    processes = [
        subprocess.Popen([*MANAGE, "runserver", "--noreload"]),
        subprocess.Popen([*MANAGE, "watch"]),
        subprocess.Popen([npm, "run", "dev"], cwd=FRONTEND),
    ]
    print("\nMuxpay is starting. Open http://localhost:5173 (Ctrl+C stops it).\n")
    try:
        while all(process.poll() is None for process in processes):
            time.sleep(1)
        print("One of the three processes stopped; see its message above.")
        return 1
    except KeyboardInterrupt:
        return 0
    finally:
        for process in processes:
            process.terminate()


if __name__ == "__main__":
    sys.exit(main())
