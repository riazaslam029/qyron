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

    note_res = client.post(
        f"/api/incidents/{inc_id}/notes",
        headers=headers,
        json={"content": "Confirmed pool limit at 50 connections."},
    )
    assert note_res.status_code == 201

    # 4. Evidence-based assistant fallback (works without Gemini key)
    ask_res = client.post(
        "/api/assistant/query",
        headers=headers,
        json={"question": "Why was this incident detected?", "incident_id": inc_id},
    )
    assert ask_res.status_code == 200
    assert "Isolation Forest" in ask_res.json()["content"]

    # 5. PDF and CSV report exports
    pdf_res = client.get(f"/api/reports/incidents/{inc_id}/pdf", headers=headers)
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF")

    csv_res = client.get(f"/api/reports/incidents/{inc_id}/csv", headers=headers)
    assert csv_res.status_code == 200
    assert "PostgreSQL connection pool exhausted" in csv_res.text


def test_demo_mode_and_user_isolation(client):
    h1 = _register_and_get_headers(client, email="user1@qyron.ai", name="User One")
    h2 = _register_and_get_headers(client, email="user2@qyron.ai", name="User Two")

    demo_res = client.post("/api/demo/load", headers=h1, json={"scenario": "db_errors"})
    assert demo_res.status_code == 200
    assert demo_res.json()["batch"]["is_synthetic"] is True
    assert demo_res.json()["incidents_created"] >= 1

    # User 2 must see 0 logs and 0 incidents
    u2_dash = client.get("/api/dashboard/overview", headers=h2).json()
    assert u2_dash["total_logs"] == 0
    assert u2_dash["active_incidents"] == 0

    u1_incs = client.get("/api/incidents", headers=h1).json()
    assert len(u1_incs) >= 1
    u2_forbidden = client.get(f"/api/incidents/{u1_incs[0]['id']}", headers=h2)
    assert u2_forbidden.status_code == 404
