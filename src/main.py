import os
import hashlib
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import select, func

from src.models import FileVersion, User, DatabaseManager
from src.auth import get_current_user, router as auth_router

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@db:5432/postgres",
)

app = FastAPI(title="Distributed File Sync API", version="1.0.0")
app.include_router(auth_router)

db_manager = DatabaseManager(DATABASE_URL)


def get_db():
    session = db_manager.get_session()
    try:
        yield session
    finally:
        session.close()


class SyncStatusRequest(BaseModel):
    file_id: str
    local_hash: str
    version_number: int


class SyncStatusResponse(BaseModel):
    file_id: str
    server_hash: Optional[str]
    server_version: int
    needs_sync: bool
    action: str
    message: str


class UploadRequest(BaseModel):
    file_id: str
    filename: str
    sha256_hash: str
    file_size: int
    version_number: int
    content: Optional[str] = None


class FileListResponse(BaseModel):
    files: list


class FileWithUserResponse(BaseModel):
    id: int
    file_id: str
    filename: str
    version_number: int
    sha256_hash: str
    file_size: int
    is_conflict: bool
    original_file_id: Optional[str]
    user_id: Optional[int]
    username: Optional[str]
    created_at: Optional[str]
    updated_at: Optional[str]


@app.on_event("startup")
async def startup():
    db_manager.init_db()


@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}


@app.post("/sync/status", response_model=SyncStatusResponse)
async def check_sync_status(
    request: SyncStatusRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = db.execute(
        select(FileVersion)
        .where(FileVersion.file_id == request.file_id)
        .where(FileVersion.is_conflict == False)
        .order_by(FileVersion.version_number.desc())
    ).fetchone()

    if result is None:
        return SyncStatusResponse(
            file_id=request.file_id,
            server_hash=None,
            server_version=0,
            needs_sync=True,
            action="upload",
            message="File not found on server, upload required",
        )

    server_version = result[0]

    if server_version.version_number > request.version_number:
        return SyncStatusResponse(
            file_id=request.file_id,
            server_hash=server_version.sha256_hash,
            server_version=server_version.version_number,
            needs_sync=False,
            action="conflict",
            message=f"Server has newer version ({server_version.version_number}), will create conflict copy",
        )

    if server_version.sha256_hash == request.local_hash:
        return SyncStatusResponse(
            file_id=request.file_id,
            server_hash=server_version.sha256_hash,
            server_version=server_version.version_number,
            needs_sync=False,
            action="skip",
            message="Hashes match, no sync needed",
        )

    return SyncStatusResponse(
        file_id=request.file_id,
        server_hash=server_version.sha256_hash,
        server_version=server_version.version_number,
        needs_sync=True,
        action="upload",
        message="Content differs, upload required",
    )


@app.post("/sync/upload")
async def upload_file(
    request: UploadRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = db.execute(
        select(FileVersion)
        .where(FileVersion.file_id == request.file_id)
        .where(FileVersion.is_conflict == False)
        .order_by(FileVersion.version_number.desc())
        .with_for_update()
    ).fetchone()

    current_version = 0
    if result:
        current_version = result[0].version_number

        if request.version_number < current_version:
            conflict_count_result = db.execute(
                select(func.count(FileVersion.id))
                .where(FileVersion.original_file_id == request.file_id)
                .where(FileVersion.is_conflict == True)
            ).fetchone()
            conflict_count = (conflict_count_result[0] or 0) + 1

            ext = Path(request.filename).suffix
            base_name = Path(request.filename).stem
            conflict_filename = f"{base_name}_conflict_v{conflict_count}{ext}"
            conflict_file_id = f"{request.file_id}_conflict_{conflict_count}"

            new_version = FileVersion(
                file_id=conflict_file_id,
                filename=conflict_filename,
                version_number=1,
                sha256_hash=request.sha256_hash,
                file_size=request.file_size,
                content=request.content,
                is_conflict=True,
                original_file_id=request.file_id,
                user_id=current_user.id,
            )
            db.add(new_version)
            db.commit()

            return {
                "status": "conflict_created",
                "file_id": conflict_file_id,
                "version_number": 1,
                "message": f"Conflict created as {conflict_filename}",
            }

        elif request.sha256_hash == result[0].sha256_hash:
            return {
                "status": "skipped",
                "file_id": request.file_id,
                "version_number": current_version,
                "message": "Hash matches existing version",
            }

    new_version = FileVersion(
        file_id=request.file_id,
        filename=request.filename,
        version_number=current_version + 1,
        sha256_hash=request.sha256_hash,
        file_size=request.file_size,
        content=request.content,
        is_conflict=False,
        user_id=current_user.id,
    )
    db.add(new_version)
    db.commit()

    return {
        "status": "uploaded",
        "file_id": request.file_id,
        "version_number": current_version + 1,
        "message": "File uploaded successfully",
    }


@app.get("/sync/files", response_model=FileListResponse)
async def list_files(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = db.execute(
        select(FileVersion)
        .where(FileVersion.is_conflict == False)
        .order_by(FileVersion.file_id, FileVersion.version_number.desc())
    ).fetchall()

    files = []
    seen_ids = set()
    for row in result:
        if row[0].file_id not in seen_ids:
            seen_ids.add(row[0].file_id)
            files.append(row[0].to_dict())

    return FileListResponse(files=files)


@app.get("/sync/files/{file_id}/versions")
async def get_file_versions(
    file_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = db.execute(
        select(FileVersion, User)
        .where(
            (FileVersion.file_id == file_id) | (FileVersion.original_file_id == file_id)
        )
        .outerjoin(User, FileVersion.user_id == User.id)
        .order_by(FileVersion.version_number)
    ).fetchall()

    versions = []
    for row in result:
        fv = row[0]
        user = row[1]
        versions.append(
            {
                "id": fv.id,
                "file_id": fv.file_id,
                "filename": fv.filename,
                "version_number": fv.version_number,
                "sha256_hash": fv.sha256_hash,
                "file_size": fv.file_size,
                "content": fv.content,
                "is_conflict": fv.is_conflict,
                "original_file_id": fv.original_file_id,
                "user_id": fv.user_id,
                "username": user.username if user else None,
                "created_at": fv.created_at.isoformat() if fv.created_at else None,
                "updated_at": fv.updated_at.isoformat() if fv.updated_at else None,
            }
        )

    return {"versions": versions}
