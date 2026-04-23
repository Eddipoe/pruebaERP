"""
ERP Platform Backend API tests (pytest)
Covers: auth, parties, activities, events, products/movements, sales, time-entries, dashboard
"""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://gestor-operativo.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
SESSION_TOKEN = os.environ.get("TEST_SESSION_TOKEN")


@pytest.fixture(scope="session")
def token():
    assert SESSION_TOKEN, "TEST_SESSION_TOKEN env required"
    return SESSION_TOKEN


@pytest.fixture(scope="session")
def client(token):
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    return s


# ---------- Health & auth ----------
def test_root():
    r = requests.get(f"{API}/")
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


def test_auth_me_unauthenticated():
    r = requests.get(f"{API}/auth/me")
    assert r.status_code == 401


def test_activities_unauthenticated():
    r = requests.get(f"{API}/activities")
    assert r.status_code == 401


def test_auth_me_authenticated(client):
    r = client.get(f"{API}/auth/me")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["email"] == "admin@test.local"
    assert data["role"] == "admin"


# ---------- Parties ----------
state = {}


def test_create_party_cliente(client):
    payload = {"kind": "cliente", "business_name": "TEST_Cliente_1", "rut": "11111111-1", "email": "c@test.cl"}
    r = client.post(f"{API}/parties", json=payload)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["business_name"] == "TEST_Cliente_1"
    assert d["kind"] == "cliente"
    assert "id" in d
    state["party_cliente_id"] = d["id"]


def test_create_party_proveedor(client):
    payload = {"kind": "proveedor", "business_name": "TEST_Prov_1", "rut": "22222222-2"}
    r = client.post(f"{API}/parties", json=payload)
    assert r.status_code == 200
    state["party_proveedor_id"] = r.json()["id"]


def test_list_parties_filter_cliente(client):
    r = client.get(f"{API}/parties", params={"kind": "cliente"})
    assert r.status_code == 200
    items = r.json()
    assert all(p["kind"] == "cliente" for p in items)
    assert any(p["id"] == state["party_cliente_id"] for p in items)


def test_update_party(client):
    pid = state["party_cliente_id"]
    payload = {"kind": "cliente", "business_name": "TEST_Cliente_1_UPDATED", "rut": "11111111-1", "category": "preferido"}
    r = client.put(f"{API}/parties/{pid}", json=payload)
    assert r.status_code == 200
    assert r.json()["business_name"] == "TEST_Cliente_1_UPDATED"
    # Verify via list
    r2 = client.get(f"{API}/parties", params={"kind": "cliente"})
    found = [p for p in r2.json() if p["id"] == pid][0]
    assert found["business_name"] == "TEST_Cliente_1_UPDATED"


# ---------- Activities + auto bitacora ----------
def test_create_activity_auto_event(client):
    before_events = client.get(f"{API}/events").json()
    before_count = len(before_events)
    payload = {"title": "TEST_Act_1", "description": "tests", "priority": "alta",
               "client_id": state["party_cliente_id"], "status": "pendiente"}
    r = client.post(f"{API}/activities", json=payload)
    assert r.status_code == 200, r.text
    act = r.json()
    state["activity_id"] = act["id"]
    assert act["status"] == "pendiente"
    # Event auto-created
    events = client.get(f"{API}/events").json()
    assert len(events) > before_count
    assert any(e.get("activity_id") == act["id"] and e.get("kind") == "actividad" for e in events)


def test_update_activity_status_triggers_event(client):
    aid = state["activity_id"]
    payload = {"title": "TEST_Act_1", "status": "en_proceso", "priority": "alta",
               "client_id": state["party_cliente_id"]}
    r = client.put(f"{API}/activities/{aid}", json=payload)
    assert r.status_code == 200
    assert r.json()["status"] == "en_proceso"
    events = client.get(f"{API}/events", params={"activity_id": aid}).json()
    assert any(e["kind"] == "cambio_estado" for e in events), events


def test_list_activities_filter(client):
    r = client.get(f"{API}/activities", params={"status": "en_proceso"})
    assert r.status_code == 200
    assert all(a["status"] == "en_proceso" for a in r.json())


# ---------- Events manual ----------
def test_create_manual_event(client):
    r = client.post(f"{API}/events", json={"kind": "nota", "title": "TEST_Nota_Manual", "description": "x"})
    assert r.status_code == 200
    state["event_id"] = r.json()["id"]
    assert r.json()["author_name"] == "Admin Prueba"


def test_delete_event(client):
    eid = state["event_id"]
    r = client.delete(f"{API}/events/{eid}")
    assert r.status_code == 200
    assert r.json()["deleted"] == 1


# ---------- Products & Movements ----------
def test_create_product(client):
    payload = {"sku": f"TEST-SKU-{int(time.time())}", "name": "TEST_Producto_1", "cost": 1000, "price": 2000,
               "stock": 0, "min_stock": 5}
    r = client.post(f"{API}/products", json=payload)
    assert r.status_code == 200
    state["product_id"] = r.json()["id"]


def test_movement_entrada(client):
    r = client.post(f"{API}/movements", json={"product_id": state["product_id"], "kind": "entrada", "quantity": 10})
    assert r.status_code == 200
    prods = client.get(f"{API}/products").json()
    p = [x for x in prods if x["id"] == state["product_id"]][0]
    assert p["stock"] == 10


def test_movement_salida(client):
    r = client.post(f"{API}/movements", json={"product_id": state["product_id"], "kind": "salida", "quantity": 3})
    assert r.status_code == 200
    p = [x for x in client.get(f"{API}/products").json() if x["id"] == state["product_id"]][0]
    assert p["stock"] == 7


def test_movement_ajuste_absolute(client):
    r = client.post(f"{API}/movements", json={"product_id": state["product_id"], "kind": "ajuste", "quantity": 25})
    assert r.status_code == 200
    p = [x for x in client.get(f"{API}/products").json() if x["id"] == state["product_id"]][0]
    assert p["stock"] == 25


# ---------- Sales ----------
def test_create_cotizacion_totals(client):
    payload = {
        "kind": "cotizacion",
        "client_id": state["party_cliente_id"],
        "client_name": "TEST_Cliente_1_UPDATED",
        "items": [
            {"description": "Item A", "quantity": 2, "unit_price": 50000},
            {"description": "Item B", "quantity": 1, "unit_price": 30000},
        ],
    }
    r = client.post(f"{API}/sales", json=payload)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["subtotal"] == 130000
    assert d["tax"] == round(130000 * 0.19)  # 24700
    assert d["total"] == 130000 + d["tax"]
    assert d["number"].startswith("COT-")
    state["sale_id"] = d["id"]


def test_create_factura_and_emit(client):
    r = client.post(f"{API}/sales", json={"kind": "factura", "items": [{"description": "S", "quantity": 1, "unit_price": 100000}]})
    assert r.status_code == 200
    d = r.json()
    assert d["number"].startswith("FAC-")
    sid = d["id"]
    r2 = client.put(f"{API}/sales/{sid}/status", params={"status": "emitida"})
    assert r2.status_code == 200
    # verify via list
    sales = client.get(f"{API}/sales", params={"kind": "factura"}).json()
    found = [s for s in sales if s["id"] == sid][0]
    assert found["status"] == "emitida"
    assert found["issued_at"] is not None
    state["factura_id"] = sid


# ---------- Time entries ----------
def test_time_entry_cost_calculation(client):
    payload = {"date": "2026-01-15", "regular_hours": 8, "overtime_hours": 2, "hourly_rate": 10000,
               "activity_id": state["activity_id"], "activity_title": "TEST_Act_1"}
    r = client.post(f"{API}/time-entries", json=payload)
    assert r.status_code == 200
    d = r.json()
    assert d["cost"] == 8 * 10000 + 2 * 10000 * 1.5  # 110000
    assert d["user_name"] == "Admin Prueba"
    state["time_id"] = d["id"]


# ---------- Dashboard ----------
def test_dashboard_kpis(client):
    r = client.get(f"{API}/dashboard/kpis")
    assert r.status_code == 200
    d = r.json()
    for k in ["revenue", "labor_cost", "profitability", "receivable", "activities_pending",
              "activities_unbilled", "low_stock", "clients", "by_status", "recent_events"]:
        assert k in d, f"Missing key: {k}"
    assert isinstance(d["by_status"], dict)
    assert isinstance(d["recent_events"], list)
    # factura emitida -> revenue >= 119000, receivable >= 119000
    assert d["revenue"] >= 119000
    assert d["receivable"] >= 119000
    assert d["labor_cost"] >= 110000
    assert d["clients"] >= 1


# ---------- Cleanup ----------
def test_cleanup_delete(client):
    if "time_id" in state:
        client.delete(f"{API}/time-entries/{state['time_id']}")
    if "sale_id" in state:
        client.delete(f"{API}/sales/{state['sale_id']}")
    if "factura_id" in state:
        client.delete(f"{API}/sales/{state['factura_id']}")
    if "product_id" in state:
        client.delete(f"{API}/products/{state['product_id']}")
    if "activity_id" in state:
        r = client.delete(f"{API}/activities/{state['activity_id']}")
        assert r.status_code == 200
    if "party_cliente_id" in state:
        client.delete(f"{API}/parties/{state['party_cliente_id']}")
    if "party_proveedor_id" in state:
        client.delete(f"{API}/parties/{state['party_proveedor_id']}")
