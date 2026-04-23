"""
Cibernos · Control de Gestión Operativa — Backend API tests (pytest)
Covers: auth, workers, projects, rendiciones, files/upload, sales attachment,
activities w/ worker+project, time-entries w/ worker+project, dashboard KPIs,
analytics margins, report exports (xlsx + pdf).
"""
import os
import io
import time
import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"
SESSION_TOKEN = os.environ.get("TEST_SESSION_TOKEN")


@pytest.fixture(scope="session")
def token():
    assert SESSION_TOKEN, "TEST_SESSION_TOKEN env required"
    return SESSION_TOKEN


@pytest.fixture(scope="session")
def client(token):
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {token}"})
    return s


@pytest.fixture(scope="session")
def jclient(client):
    client.headers.update({"Content-Type": "application/json"})
    return client


state = {}


# ---------- Health ----------
def test_root():
    r = requests.get(f"{API}/")
    assert r.status_code == 200
    d = r.json()
    assert d.get("status") == "ok"


def test_auth_me(jclient):
    r = jclient.get(f"{API}/auth/me")
    assert r.status_code == 200, r.text
    assert r.json()["email"] == "admin@test.local"


def test_unauth_blocked():
    assert requests.get(f"{API}/workers").status_code == 401
    assert requests.get(f"{API}/projects").status_code == 401


# ---------- Workers ----------
def test_workers_crud(jclient):
    # Create
    r = jclient.post(f"{API}/workers", json={
        "name": "TEST_Worker_1", "rut": "33333333-3",
        "position": "Operador", "hourly_rate": 8000, "active": True,
    })
    assert r.status_code == 200, r.text
    w = r.json()
    assert w["name"] == "TEST_Worker_1" and w["rut"] == "33333333-3"
    assert w["hourly_rate"] == 8000
    state["worker_id"] = w["id"]

    # List
    lr = jclient.get(f"{API}/workers")
    assert lr.status_code == 200
    assert any(x["id"] == w["id"] for x in lr.json())

    # Update
    ur = jclient.put(f"{API}/workers/{w['id']}", json={
        "name": "TEST_Worker_1_UPD", "rut": "33333333-3",
        "position": "Jefe Obra", "hourly_rate": 10000, "active": True,
    })
    assert ur.status_code == 200
    assert ur.json()["name"] == "TEST_Worker_1_UPD"
    assert ur.json()["hourly_rate"] == 10000


# ---------- Client party (needed for projects + sales) ----------
def test_create_client_party(jclient):
    r = jclient.post(f"{API}/parties", json={
        "kind": "cliente", "business_name": "TEST_Cliente_REN", "rut": "77777777-7",
    })
    assert r.status_code == 200
    state["client_id"] = r.json()["id"]


# ---------- Projects ----------
def test_projects_crud_autoname(jclient):
    r = jclient.post(f"{API}/projects", json={
        "code": f"TEST-P-{int(time.time())}", "name": "TEST_Proyecto_1",
        "client_id": state["client_id"], "budget": 5000000, "status": "activo",
    })
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["client_name"] == "TEST_Cliente_REN"  # auto-resolved
    assert p["name"] == "TEST_Proyecto_1"
    state["project_id"] = p["id"]

    # List
    lr = jclient.get(f"{API}/projects").json()
    assert any(x["id"] == p["id"] and x["client_name"] == "TEST_Cliente_REN" for x in lr)

    # Update
    ur = jclient.put(f"{API}/projects/{p['id']}", json={
        "code": p["code"], "name": "TEST_Proyecto_1_UPD",
        "client_id": state["client_id"], "budget": 6000000, "status": "activo",
    })
    assert ur.status_code == 200
    assert ur.json()["name"] == "TEST_Proyecto_1_UPD"


# ---------- Files: upload + download ----------
def test_file_upload_and_download(client):
    pdf_bytes = b"%PDF-1.4\n% TEST file\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
    files = {"file": ("test.pdf", io.BytesIO(pdf_bytes), "application/pdf")}
    # Must not have JSON content-type header for multipart
    sess = requests.Session()
    sess.headers.update({"Authorization": f"Bearer {SESSION_TOKEN}"})
    r = sess.post(f"{API}/files/upload", files=files)
    assert r.status_code == 200, r.text
    fr = r.json()
    assert fr["filename"] == "test.pdf"
    assert fr["content_type"] == "application/pdf"
    assert fr["size"] == len(pdf_bytes)
    assert fr.get("file_id") and fr.get("storage_path")
    state["file_id"] = fr["file_id"]

    # Download
    dr = sess.get(f"{API}/files/{fr['file_id']}/download")
    assert dr.status_code == 200
    assert dr.content == pdf_bytes
    assert "pdf" in dr.headers.get("Content-Type", "").lower()


# ---------- Sale with attachment ----------
def test_sale_attachment(jclient):
    r = jclient.post(f"{API}/sales", json={
        "kind": "cotizacion", "client_id": state["client_id"], "client_name": "TEST_Cliente_REN",
        "items": [{"description": "Servicio", "quantity": 1, "unit_price": 50000}],
    })
    assert r.status_code == 200
    sid = r.json()["id"]
    state["sale_id"] = sid

    # Attach file
    ar = jclient.put(f"{API}/sales/{sid}/attachment", params={"file_id": state["file_id"]})
    assert ar.status_code == 200, ar.text

    # Verify attachment_name appears
    sales = jclient.get(f"{API}/sales").json()
    found = [s for s in sales if s["id"] == sid][0]
    assert found.get("attachment_id") == state["file_id"]
    assert found.get("attachment_name") == "test.pdf"


# ---------- Rendiciones ----------
def test_rendicion_create_totals(jclient):
    payload = {
        "project_id": state["project_id"],
        "worker_id": state["worker_id"],
        "date": "2026-01-15",
        "items": [
            {"concept": "alojamiento", "amount": 50000, "description": "Hotel"},
            {"concept": "transporte", "amount": 20000, "description": "Taxi",
             "attachment_id": state["file_id"], "attachment_name": "test.pdf"},
        ],
        "status": "borrador",
    }
    r = jclient.post(f"{API}/rendiciones", json=payload)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["total"] == 70000
    assert d["number"].startswith("REN-")
    assert d["project_name"], "project_name should be resolved"
    assert d["worker_name"] == "TEST_Worker_1_UPD"
    assert len(d["items"]) == 2
    # attachment_name persists
    transp = [i for i in d["items"] if i["concept"] == "transporte"][0]
    assert transp["attachment_id"] == state["file_id"]
    assert transp["attachment_name"] == "test.pdf"
    state["rendicion_id"] = d["id"]


def test_rendicion_status_update(jclient):
    rid = state["rendicion_id"]
    r = jclient.put(f"{API}/rendiciones/{rid}/status", params={"status": "enviada"})
    assert r.status_code == 200
    # Verify
    lst = jclient.get(f"{API}/rendiciones").json()
    found = [x for x in lst if x["id"] == rid][0]
    assert found["status"] == "enviada"


# ---------- Activities w/ worker+project ----------
def test_activity_with_worker_project(jclient):
    r = jclient.post(f"{API}/activities", json={
        "title": "TEST_Act_WP", "priority": "alta", "status": "pendiente",
        "client_id": state["client_id"], "worker_id": state["worker_id"],
        "project_id": state["project_id"],
    })
    assert r.status_code == 200, r.text
    a = r.json()
    # worker_name should auto-resolve
    assert a.get("worker_name") == "TEST_Worker_1_UPD", a
    state["activity_id"] = a["id"]


# ---------- Time entries w/ worker+project ----------
def test_time_entry_cost_and_worker_name(jclient):
    r = jclient.post(f"{API}/time-entries", json={
        "date": "2026-01-16", "regular_hours": 8, "overtime_hours": 2,
        "hourly_rate": 10000, "worker_id": state["worker_id"],
        "project_id": state["project_id"], "activity_id": state["activity_id"],
    })
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["cost"] == 110000
    assert d.get("worker_name") == "TEST_Worker_1_UPD"
    state["time_id"] = d["id"]


# ---------- Dashboard KPIs (new fields) ----------
def test_dashboard_kpis_new_fields(jclient):
    r = jclient.get(f"{API}/dashboard/kpis")
    assert r.status_code == 200
    d = r.json()
    for k in ["expenses", "workers", "projects", "revenue", "labor_cost", "profitability"]:
        assert k in d, f"Missing KPI: {k}"
    assert d["workers"] >= 1
    assert d["projects"] >= 1


# ---------- Analytics: margins ----------
def test_analytics_margins(jclient):
    r = jclient.get(f"{API}/analytics/margins")
    assert r.status_code == 200
    d = r.json()
    assert "by_client" in d and "by_project" in d
    assert isinstance(d["by_client"], list) and isinstance(d["by_project"], list)
    # Validate shape if any rows
    for row in (d["by_client"] + d["by_project"]):
        for k in ["id", "name", "revenue", "cost", "margin", "margin_pct"]:
            assert k in row, f"Margin row missing {k}: {row}"


# ---------- Report exports ----------
REPORTS = [
    ("rendiciones.xlsx", "spreadsheetml"),
    ("rendiciones.pdf", "pdf"),
    ("financiero.xlsx", "spreadsheetml"),
    ("financiero.pdf", "pdf"),
    ("actividades.xlsx", "spreadsheetml"),
    ("actividades.pdf", "pdf"),
    ("ventas.xlsx", "spreadsheetml"),
    ("ventas.pdf", "pdf"),
    ("hhee.xlsx", "spreadsheetml"),
    ("hhee.pdf", "pdf"),
]


@pytest.mark.parametrize("name,ctype", REPORTS)
def test_report_download(jclient, name, ctype):
    r = jclient.get(f"{API}/reports/{name}")
    assert r.status_code == 200, f"{name} -> {r.status_code} {r.text[:200]}"
    ct = r.headers.get("Content-Type", "").lower()
    assert ctype in ct, f"{name} content-type={ct}"
    assert len(r.content) > 100, f"{name} body too small"
    # Sanity-check magic bytes
    if name.endswith(".pdf"):
        assert r.content[:4] == b"%PDF", f"{name} bad PDF header"
    else:
        assert r.content[:2] == b"PK", f"{name} bad XLSX/ZIP header"


# ---------- Cleanup ----------
def test_cleanup(jclient):
    for key, path in [
        ("time_id", "/time-entries/"),
        ("activity_id", "/activities/"),
        ("rendicion_id", "/rendiciones/"),
        ("sale_id", "/sales/"),
        ("project_id", "/projects/"),
        ("worker_id", "/workers/"),
        ("client_id", "/parties/"),
        ("file_id", "/files/"),
    ]:
        if key in state:
            try:
                jclient.delete(f"{API}{path}{state[key]}")
            except Exception:
                pass
