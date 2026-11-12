def _register_and_get_headers(client, email="sre@qyron.ai", name="SRE Lead"):
    res = client.post(
        "/api/auth/register",
        json={"email": email, "full_name": name, "password": "securepassword123"},
    )
    assert res.status_code == 201
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_endpoint(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database_connected"] is True


def test_full_upload_ml_incident_report_and_assistant_workflow(client):
    headers = _register_and_get_headers(client)

    # 1. Load labeled CSV upload
    csv_lines = ["timestamp,level,service,status_code,latency_ms,message,is_anomaly"]
    for m in range(0, 50, 5):
        csv_lines.append(f"2026-04-10T10:{m:02d}:00Z,INFO,api-gateway,200,25.0,Health check OK,0")
        csv_lines.append(f"2026-04-10T10:{m:02d}:15Z,INFO,api-gateway,200,31.0,Request served,0")
    for s in range(0, 50, 5):
        csv_lines.append(
            f"2026-04-10T10:55:{s:02d}Z,ERROR,order-service,503,5000.0,PostgreSQL connection pool exhausted,1"
        )
    payload_bytes = "\n".join(csv_lines).encode("utf-8")

    up = client.post(
        "/api/logs/upload",
        headers=headers,
        files={"file": ("prod_test.csv", payload_bytes, "text/csv")},
        data={"auto_analyze": "true"},
    )
    assert up.status_code == 201
    up_body = up.json()
    assert up_body["batch"]["parsed_count"] == len(csv_lines) - 1
    assert up_body["batch"]["is_synthetic"] is False
    assert up_body["auto_analysis_triggered"] is True
    assert up_body["anomalies_detected"] >= 1
    assert up_body["incidents_created"] >= 1

    # 2. Dashboard reflects real data
    dash = client.get("/api/dashboard/overview", headers=headers)
    assert dash.status_code == 200
    assert dash.json()["real_logs_count"] == len(csv_lines) - 1
    assert dash.json()["synthetic_logs_count"] == 0

    # 3. Incidents list + detail + status update + note
    incs = client.get("/api/incidents", headers=headers).json()
    assert len(incs) >= 1
    inc_id = incs[0]["id"]

    patch_res = client.patch(
        f"/api/incidents/{inc_id}",
        headers=headers,
        json={"status": "Investigating"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "Investigating"

