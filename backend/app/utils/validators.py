import os
from fastapi import HTTPException

ALLOWED_EXTENSIONS = {".csv", ".json", ".jsonl", ".txt", ".log"}
DANGEROUS_SIGNATURES = (
    b"MZ",        # PE executable
    b"\x7fELF",   # ELF binary
    b"%PDF-",     # PDF
    b"PK\x03\x04" # ZIP / Office archive
)


def validate_uploaded_file(filename: str, content: bytes, max_size_bytes: int) -> str:
    """Validate uploaded file extension, size, encoding, and reject binary/executable payloads."""
    if not filename:
        raise HTTPException(status_code=400, detail="Uploaded file must have a valid filename.")

    safe_name = os.path.basename(filename).strip()
    _, ext = os.path.splitext(safe_name.lower())
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed formats: CSV, JSON, JSONL, TXT, LOG.",
        )

    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    if len(content) > max_size_bytes:
        max_mb = max_size_bytes // (1024 * 1024)
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {max_mb} MB.",
        )

    for sig in DANGEROUS_SIGNATURES:
        if content.startswith(sig):
            raise HTTPException(
                status_code=400,
                detail="Binary or executable content detected. Only plain-text log files are allowed.",
            )

    if b"\x00" in content[:4096]:
        raise HTTPException(
            status_code=400,
            detail="Null bytes detected; file appears to be binary rather than text logs.",
        )

    return ext.lstrip(".")
