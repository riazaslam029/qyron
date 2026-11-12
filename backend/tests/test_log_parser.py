import pytest
from fastapi import HTTPException

from app.services.log_parser import parse_log_content
from app.utils.validators import validate_uploaded_file


def test_parse_txt_and_deduplication():
    raw = (
        b"2026-04-10T09:00:01Z INFO [api-gateway] GET /health status=200 latency=12ms\n"
        b"2026-04-10T09:00:01Z INFO [api-gateway] GET /health status=200 latency=12ms\n"
        b"2026-04-10T09:01:05Z ERROR [order-service] PostgreSQL connection pool exhausted\n"
        b"malformed line without any timestamp\n"
    )
    res = parse_log_content(raw, "log")
    assert res.total_lines == 4
    assert res.parsed_count == 3
    assert res.error_lines_count == 1
    assert res.duplicate_count == 1
    assert res.entries[2].error_category == "Database"
    assert res.entries[2].level == "ERROR"


def test_parse_csv_with_ground_truth():
    csv_bytes = (
        b"timestamp,level,service,status_code,latency_ms,message,is_anomaly\n"
        b"2026-04-10T11:00:00Z,INFO,auth-service,200,22.5,User login ok,0\n"
        b"2026-04-10T11:05:00Z,ERROR,auth-service,401,45.0,Invalid credentials,1\n"
    )
    res = parse_log_content(csv_bytes, "csv")
    assert res.parsed_count == 2
    assert res.entries[0].ground_truth_anomaly is False
    assert res.entries[1].ground_truth_anomaly is True
    assert res.entries[1].error_category == "Authentication"


def test_parse_json_array_and_malformed_handling():
    json_bytes = (
        b'[{"timestamp": "2026-04-10T10:00:00Z", "level": "WARN", "service": "search-api", "latency_ms": 1450, "message": "Slow response"},'
        b' {"level": "INFO", "message": "Missing timestamp"}]'
    )
    res = parse_log_content(json_bytes, "json")
    assert res.parsed_count == 1
    assert res.error_lines_count == 1
    assert res.entries[0].error_category == "Latency/Performance"


def test_file_validation_rejects_binary_and_oversized():
    with pytest.raises(HTTPException) as exc1:
        validate_uploaded_file("malware.exe", b"MZ\x90\x00", 1024 * 1024)
    assert exc1.value.status_code == 400

    with pytest.raises(HTTPException) as exc2:
        validate_uploaded_file("fake.log", b"MZbinarycontent", 1024 * 1024)
    assert exc2.value.status_code == 400

    with pytest.raises(HTTPException) as exc3:
        validate_uploaded_file("huge.log", b"a" * 2048, 1024)
    assert exc3.value.status_code == 413

    assert validate_uploaded_file("valid.csv", b"timestamp,message\n", 1024) == "csv"
