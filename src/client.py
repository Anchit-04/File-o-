import os
import sys
import hashlib
import json
import time
import logging
import threading
from pathlib import Path
from typing import Optional, Dict
from datetime import datetime

import requests
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler, FileSystemEvent

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("FileSyncClient")

SERVER_URL = os.getenv("SERVER_URL", "http://localhost:8000")
CLIENT_ID = os.getenv(
    "CLIENT_ID", f"client_{hashlib.md5(str(time.time()).encode()).hexdigest()[:8]}"
)


def compute_sha256(filepath: Path) -> tuple[str, int]:
    """Compute SHA256 hash of a file."""
    sha256 = hashlib.sha256()
    file_size = 0
    with open(filepath, "rb") as f:
        while chunk := f.read(8192):
            sha256.update(chunk)
            file_size += len(chunk)
    return sha256.hexdigest(), file_size


class FileSyncHandler(FileSystemEventHandler):
    def __init__(self, client: "FileSyncClient"):
        self.client = client
        self.pending_events: Dict[str, float] = {}
        self.debounce_seconds = 1.0

    def _debounce(self, file_path: str) -> bool:
        now = time.time()
        if file_path in self.pending_events:
            if now - self.pending_events[file_path] < self.debounce_seconds:
                return False
        self.pending_events[file_path] = now
        return True

    def on_created(self, event: FileSystemEvent):
        if event.is_directory:
            return
        if self._debounce(event.src_path):
            logger.info(f"File created: {event.src_path}")
            self.client.sync_file(event.src_path)

    def on_modified(self, event: FileSystemEvent):
        if event.is_directory:
            return
        if self._debounce(event.src_path):
            logger.info(f"File modified: {event.src_path}")
            self.client.sync_file(event.src_path)

    def on_deleted(self, event: FileSystemEvent):
        if event.is_directory:
            return
        logger.info(f"File deleted: {event.src_path}")
        # Optionally handle deletion (could add a delete endpoint)

    def on_moved(self, event: FileSystemEvent):
        if event.is_directory:
            return
        logger.info(f"File moved: {event.src_path} -> {event.dest_path}")
        if self._debounce(event.dest_path):
            self.client.sync_file(event.dest_path)


class FileSyncClient:
    def __init__(self, watch_folder: str, server_url: Optional[str] = None):
        self.watch_folder = Path(watch_folder).resolve()
        self.server_url = server_url or SERVER_URL
        self.client_id = CLIENT_ID
        self.local_state_file = self.watch_folder / ".sync_state.json"
        self.local_state: Dict[str, dict] = {}
        self.running = False
        logger.info(f"Initialized client for folder: {self.watch_folder}")
        logger.info(f"Server URL: {self.server_url}")
        logger.info(f"Client ID: {self.client_id}")

    def load_local_state(self):
        """Load local sync state from file."""
        if self.local_state_file.exists():
            try:
                with open(self.local_state_file, "r") as f:
                    self.local_state = json.load(f)
                logger.info(f"Loaded local state: {len(self.local_state)} files")
            except json.JSONDecodeError:
                logger.warning("Corrupted sync state file, starting fresh")
                self.local_state = {}
        else:
            logger.info("No existing sync state, starting fresh")

    def save_local_state(self):
        """Save local sync state to file."""
        with open(self.local_state_file, "w") as f:
            json.dump(self.local_state, f, indent=2)

    def get_file_id(self, filepath: Path) -> str:
        """Generate a unique file ID based on relative path."""
        rel_path = filepath.relative_to(self.watch_folder)
        return str(rel_path).replace(os.sep, "/")

    def sync_file(self, filepath: str, retries: int = 3):
        """Sync a single file to/from server."""
        filepath = Path(filepath)
        if not filepath.exists():
            return

        file_id = self.get_file_id(filepath)

        try:
            sha256_hash, file_size = compute_sha256(filepath)
            version_number = self.local_state.get(file_id, {}).get("version_number", 0)

            response = requests.post(
                f"{self.server_url}/sync/status",
                json={
                    "file_id": file_id,
                    "local_hash": sha256_hash,
                    "version_number": version_number,
                },
                timeout=10,
            )
            response.raise_for_status()
            status = response.json()
            logger.info(f"Sync status for {file_id}: {status}")

            if status["action"] == "skip":
                self.local_state[file_id] = {
                    "version_number": status["server_version"],
                    "sha256_hash": sha256_hash,
                    "last_sync": datetime.utcnow().isoformat(),
                }
                self.save_local_state()
                return

            elif status["action"] == "conflict":
                logger.warning(
                    f"Server has newer version, creating conflict: {status['message']}"
                )

            elif status["action"] == "upload":
                upload_response = requests.post(
                    f"{self.server_url}/sync/upload",
                    json={
                        "file_id": file_id,
                        "filename": filepath.name,
                        "sha256_hash": sha256_hash,
                        "file_size": file_size,
                        "version_number": version_number + 1,
                        "client_id": self.client_id,
                    },
                    timeout=30,
                )
                upload_response.raise_for_status()
                result = upload_response.json()
                logger.info(f"Upload result: {result}")

                self.local_state[file_id] = {
                    "version_number": result.get("version_number", version_number + 1),
                    "sha256_hash": sha256_hash,
                    "last_sync": datetime.utcnow().isoformat(),
                }
                self.save_local_state()

        except requests.exceptions.RequestException as e:
            logger.error(f"Network error syncing {file_id}: {e}")
        except Exception as e:
            logger.exception(f"Error syncing {file_id}: {e}")

    def scan_existing_files(self):
        """Scan and sync all existing files in watch folder."""
        logger.info(f"Scanning existing files in {self.watch_folder}")
        for filepath in self.watch_folder.rglob("*"):
            if filepath.is_file() and not filepath.name.startswith("."):
                self.sync_file(str(filepath))

    def start(self):
        """Start the file sync daemon."""
        self.running = True
        self.load_local_state()

        logger.info("Scanning existing files...")
        self.scan_existing_files()

        logger.info("Starting file system observer...")
        event_handler = FileSyncHandler(self)
        observer = Observer()
        observer.schedule(event_handler, str(self.watch_folder), recursive=True)
        observer.start()
        logger.info(f"Watching folder: {self.watch_folder}")

        try:
            while self.running:
                time.sleep(1)
        except KeyboardInterrupt:
            logger.info("Shutting down...")
            self.running = False
            observer.stop()
        observer.join()
        logger.info("Client stopped")


def main():
    watch_folder = sys.argv[1] if len(sys.argv) > 1 else "./sync_folder"
    watch_folder_path = Path(watch_folder)
    if not watch_folder_path.exists():
        watch_folder_path.mkdir(parents=True, exist_ok=True)
        logger.info(f"Created watch folder: {watch_folder_path}")

    client = FileSyncClient(watch_folder)
    client.start()


if __name__ == "__main__":
    main()
