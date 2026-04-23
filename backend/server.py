"""
ERP Platform - Backend API
Stack: FastAPI + MongoDB + Motor
Auth: Emergent Managed Google OAuth
REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
"""
import os
import uuid
import logging
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

import httpx
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, Cookie, Header, Query
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="ERP Servicios API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# =========================================================
#  HELPERS
# =========================================================
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def iso(dt: datetime) -> str:
    return dt.isoformat()


def new_id(prefix: str = "") -> str:
    uid = uuid.uuid4().hex[:16]
    return f"{prefix}{uid}" if prefix else uid


def parse_dt(val):
    if isinstance(val, str):
        try:
            return datetime.fromisoformat(val)
        except Exception:
            return val
    return val


# =========================================================
#  AUTH - EMERGENT MANAGED GOOGLE OAUTH
# =========================================================
SESSION_DATA_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"


class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    role: Literal["admin", "operaciones", "finanzas", "lectura"] = "admin"
    created_at: datetime


async def get_current_user(
    request: Request,
    session_token: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> User:
    token = session_token
    if not token and authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1]
    if not token:
        raise HTTPException(status_code=401, detail="No autenticado")

    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Sesión inválida")

    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now_utc():
        raise HTTPException(status_code=401, detail="Sesión expirada")

    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Usuario no encontrado")
    user["created_at"] = parse_dt(user.get("created_at"))
    return User(**user)


class SessionRequest(BaseModel):
    session_id: str


@api.post("/auth/session")
async def process_session(payload: SessionRequest, response: Response):
    # Call Emergent Auth to exchange session_id -> session_token
    async with httpx.AsyncClient(timeout=20.0) as hc:
        r = await hc.get(SESSION_DATA_URL, headers={"X-Session-ID": payload.session_id})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="No se pudo validar la sesión")
    data = r.json()
    email = data["email"]
    name = data.get("name") or email.split("@")[0]
    picture = data.get("picture")
    session_token = data["session_token"]

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": name, "picture": picture}},
        )
        role = existing.get("role", "admin")
    else:
        # First user becomes admin automatically
        total_users = await db.users.count_documents({})
        role = "admin" if total_users == 0 else "operaciones"
        user_id = new_id("user_")
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "role": role,
            "created_at": iso(now_utc()),
        })

    # Save session
    expires = now_utc() + timedelta(days=7)
    await db.user_sessions.insert_one({
        "session_token": session_token,
        "user_id": user_id,
        "expires_at": iso(expires),
        "created_at": iso(now_utc()),
    })

    response.set_cookie(
        key="session_token",
        value=session_token,
        max_age=7 * 24 * 60 * 60,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
    )
    return {"user_id": user_id, "email": email, "name": name, "picture": picture, "role": role}


@api.get("/auth/me", response_model=User)
async def me(user: User = Depends(get_current_user)):
    return user


@api.post("/auth/logout")
async def logout(response: Response, session_token: Optional[str] = Cookie(default=None)):
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    response.delete_cookie("session_token", path="/", samesite="none", secure=True)
    return {"ok": True}


# =========================================================
#  CLIENTS & SUPPLIERS
# =========================================================
class Party(BaseModel):
    id: str
    kind: Literal["cliente", "proveedor"]
    business_name: str
    rut: str
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    category: Literal["activo", "riesgo", "preferido"] = "activo"
    notes: Optional[str] = None
    created_at: datetime


class PartyCreate(BaseModel):
    kind: Literal["cliente", "proveedor"]
    business_name: str
    rut: str
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    category: Literal["activo", "riesgo", "preferido"] = "activo"
    notes: Optional[str] = None


@api.get("/parties", response_model=List[Party])
async def list_parties(kind: Optional[str] = None, user: User = Depends(get_current_user)):
    q = {}
    if kind:
        q["kind"] = kind
    items = await db.parties.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


@api.post("/parties", response_model=Party)
async def create_party(data: PartyCreate, user: User = Depends(get_current_user)):
    doc = {"id": new_id("p_"), **data.model_dump(), "created_at": iso(now_utc())}
    await db.parties.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


@api.put("/parties/{party_id}", response_model=Party)
async def update_party(party_id: str, data: PartyCreate, user: User = Depends(get_current_user)):
    res = await db.parties.find_one_and_update(
        {"id": party_id},
        {"$set": data.model_dump()},
        projection={"_id": 0},
        return_document=True,
    )
    if not res:
        raise HTTPException(404, "No encontrado")
    res["created_at"] = parse_dt(res["created_at"])
    return res


@api.delete("/parties/{party_id}")
async def delete_party(party_id: str, user: User = Depends(get_current_user)):
    r = await db.parties.delete_one({"id": party_id})
    return {"deleted": r.deleted_count}


# =========================================================
#  ACTIVITIES (TICKETS)
# =========================================================
ACT_STATUSES = ["pendiente", "en_proceso", "terminado", "facturado", "cerrado"]


class Activity(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    client_id: Optional[str] = None
    assignee_id: Optional[str] = None
    assignee_name: Optional[str] = None
    status: Literal["pendiente", "en_proceso", "terminado", "facturado", "cerrado"] = "pendiente"
    priority: Literal["baja", "media", "alta", "critica"] = "media"
    due_date: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ActivityCreate(BaseModel):
    title: str
    description: Optional[str] = None
    client_id: Optional[str] = None
    assignee_id: Optional[str] = None
    assignee_name: Optional[str] = None
    status: Literal["pendiente", "en_proceso", "terminado", "facturado", "cerrado"] = "pendiente"
    priority: Literal["baja", "media", "alta", "critica"] = "media"
    due_date: Optional[str] = None


@api.get("/activities", response_model=List[Activity])
async def list_activities(status: Optional[str] = None, user: User = Depends(get_current_user)):
    q = {}
    if status:
        q["status"] = status
    items = await db.activities.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
        it["updated_at"] = parse_dt(it["updated_at"])
    return items


@api.post("/activities", response_model=Activity)
async def create_activity(data: ActivityCreate, user: User = Depends(get_current_user)):
    n = now_utc()
    doc = {
        "id": new_id("a_"),
        **data.model_dump(),
        "created_at": iso(n),
        "updated_at": iso(n),
    }
    await db.activities.insert_one(doc.copy())
    # Log to bitácora
    await db.events.insert_one({
        "id": new_id("e_"),
        "kind": "actividad",
        "title": f"Actividad creada: {doc['title']}",
        "description": None,
        "activity_id": doc["id"],
        "client_id": doc.get("client_id"),
        "purchase_order_id": None,
        "author_name": user.name,
        "created_at": iso(n),
    })
    doc["created_at"] = n
    doc["updated_at"] = n
    return doc


@api.put("/activities/{aid}", response_model=Activity)
async def update_activity(aid: str, data: ActivityCreate, user: User = Depends(get_current_user)):
    n = now_utc()
    before = await db.activities.find_one({"id": aid}, {"_id": 0})
    if not before:
        raise HTTPException(404, "No encontrado")
    update = {**data.model_dump(), "updated_at": iso(n)}
    res = await db.activities.find_one_and_update(
        {"id": aid}, {"$set": update}, projection={"_id": 0}, return_document=True
    )
    if before.get("status") != update["status"]:
        await db.events.insert_one({
            "id": new_id("e_"),
            "kind": "cambio_estado",
            "title": f"Estado: {before.get('status')} → {update['status']}",
            "description": res["title"],
            "activity_id": aid,
            "client_id": res.get("client_id"),
            "purchase_order_id": None,
            "author_name": user.name,
            "created_at": iso(n),
        })
    res["created_at"] = parse_dt(res["created_at"])
    res["updated_at"] = parse_dt(res["updated_at"])
    return res


@api.delete("/activities/{aid}")
async def delete_activity(aid: str, user: User = Depends(get_current_user)):
    r = await db.activities.delete_one({"id": aid})
    return {"deleted": r.deleted_count}


# =========================================================
#  EVENTS (BITÁCORA DE SUCESOS)
# =========================================================
class Event(BaseModel):
    id: str
    kind: Literal["incidente", "observacion", "actividad", "cambio_estado", "nota"]
    title: str
    description: Optional[str] = None
    activity_id: Optional[str] = None
    client_id: Optional[str] = None
    purchase_order_id: Optional[str] = None
    author_name: Optional[str] = None
    created_at: datetime


class EventCreate(BaseModel):
    kind: Literal["incidente", "observacion", "actividad", "cambio_estado", "nota"] = "nota"
    title: str
    description: Optional[str] = None
    activity_id: Optional[str] = None
    client_id: Optional[str] = None
    purchase_order_id: Optional[str] = None


@api.get("/events", response_model=List[Event])
async def list_events(activity_id: Optional[str] = None, user: User = Depends(get_current_user)):
    q = {}
    if activity_id:
        q["activity_id"] = activity_id
    items = await db.events.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


@api.post("/events", response_model=Event)
async def create_event(data: EventCreate, user: User = Depends(get_current_user)):
    doc = {
        "id": new_id("e_"),
        **data.model_dump(),
        "author_name": user.name,
        "created_at": iso(now_utc()),
    }
    await db.events.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


@api.delete("/events/{eid}")
async def delete_event(eid: str, user: User = Depends(get_current_user)):
    r = await db.events.delete_one({"id": eid})
    return {"deleted": r.deleted_count}


# =========================================================
#  INVENTORY
# =========================================================
class Product(BaseModel):
    id: str
    sku: str
    name: str
    kind: Literal["producto", "servicio"] = "producto"
    unit: str = "UN"
    cost: float = 0
    price: float = 0
    stock: float = 0
    min_stock: float = 0
    created_at: datetime


class ProductCreate(BaseModel):
    sku: str
    name: str
    kind: Literal["producto", "servicio"] = "producto"
    unit: str = "UN"
    cost: float = 0
    price: float = 0
    stock: float = 0
    min_stock: float = 0


@api.get("/products", response_model=List[Product])
async def list_products(user: User = Depends(get_current_user)):
    items = await db.products.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


@api.post("/products", response_model=Product)
async def create_product(data: ProductCreate, user: User = Depends(get_current_user)):
    doc = {"id": new_id("prod_"), **data.model_dump(), "created_at": iso(now_utc())}
    await db.products.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


@api.put("/products/{pid}", response_model=Product)
async def update_product(pid: str, data: ProductCreate, user: User = Depends(get_current_user)):
    res = await db.products.find_one_and_update(
        {"id": pid}, {"$set": data.model_dump()}, projection={"_id": 0}, return_document=True
    )
    if not res:
        raise HTTPException(404, "No encontrado")
    res["created_at"] = parse_dt(res["created_at"])
    return res


@api.delete("/products/{pid}")
async def delete_product(pid: str, user: User = Depends(get_current_user)):
    r = await db.products.delete_one({"id": pid})
    return {"deleted": r.deleted_count}


class InventoryMovement(BaseModel):
    id: str
    product_id: str
    product_name: str
    kind: Literal["entrada", "salida", "ajuste"]
    quantity: float
    reason: Optional[str] = None
    created_at: datetime


class MovementCreate(BaseModel):
    product_id: str
    kind: Literal["entrada", "salida", "ajuste"]
    quantity: float
    reason: Optional[str] = None


@api.get("/movements", response_model=List[InventoryMovement])
async def list_movements(user: User = Depends(get_current_user)):
    items = await db.movements.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


@api.post("/movements", response_model=InventoryMovement)
async def create_movement(data: MovementCreate, user: User = Depends(get_current_user)):
    product = await db.products.find_one({"id": data.product_id}, {"_id": 0})
    if not product:
        raise HTTPException(404, "Producto no encontrado")
    delta = data.quantity if data.kind == "entrada" else (-data.quantity if data.kind == "salida" else 0)
    if data.kind == "ajuste":
        # ajuste sets absolute stock
        await db.products.update_one({"id": data.product_id}, {"$set": {"stock": data.quantity}})
    else:
        await db.products.update_one({"id": data.product_id}, {"$inc": {"stock": delta}})
    doc = {
        "id": new_id("m_"),
        "product_id": data.product_id,
        "product_name": product["name"],
        "kind": data.kind,
        "quantity": data.quantity,
        "reason": data.reason,
        "created_at": iso(now_utc()),
    }
    await db.movements.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


# =========================================================
#  SALES DOCUMENTS
# =========================================================
class SalesItem(BaseModel):
    description: str
    quantity: float = 1
    unit_price: float = 0


class SalesDoc(BaseModel):
    id: str
    kind: Literal["cotizacion", "prefactura", "factura", "boleta"]
    number: str
    client_id: Optional[str] = None
    client_name: Optional[str] = None
    activity_id: Optional[str] = None
    items: List[SalesItem] = []
    subtotal: float = 0
    tax: float = 0
    total: float = 0
    status: Literal["borrador", "emitida", "pagada", "anulada"] = "borrador"
    issued_at: Optional[str] = None
    created_at: datetime


class SalesDocCreate(BaseModel):
    kind: Literal["cotizacion", "prefactura", "factura", "boleta"]
    client_id: Optional[str] = None
    client_name: Optional[str] = None
    activity_id: Optional[str] = None
    items: List[SalesItem] = []
    status: Literal["borrador", "emitida", "pagada", "anulada"] = "borrador"


def _totals(items: List[SalesItem]):
    subtotal = sum(i.quantity * i.unit_price for i in items)
    tax = round(subtotal * 0.19)
    total = subtotal + tax
    return round(subtotal), tax, total


@api.get("/sales", response_model=List[SalesDoc])
async def list_sales(kind: Optional[str] = None, user: User = Depends(get_current_user)):
    q = {}
    if kind:
        q["kind"] = kind
    items = await db.sales.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


@api.post("/sales", response_model=SalesDoc)
async def create_sale(data: SalesDocCreate, user: User = Depends(get_current_user)):
    count = await db.sales.count_documents({"kind": data.kind})
    prefix = {"cotizacion": "COT", "prefactura": "PRF", "factura": "FAC", "boleta": "BOL"}[data.kind]
    number = f"{prefix}-{(count + 1):05d}"
    subtotal, tax, total = _totals(data.items)
    doc = {
        "id": new_id("s_"),
        "kind": data.kind,
        "number": number,
        "client_id": data.client_id,
        "client_name": data.client_name,
        "activity_id": data.activity_id,
        "items": [i.model_dump() for i in data.items],
        "subtotal": subtotal,
        "tax": tax,
        "total": total,
        "status": data.status,
        "issued_at": iso(now_utc()) if data.status != "borrador" else None,
        "created_at": iso(now_utc()),
    }
    await db.sales.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


@api.put("/sales/{sid}/status")
async def update_sale_status(sid: str, status: str = Query(...), user: User = Depends(get_current_user)):
    if status not in ["borrador", "emitida", "pagada", "anulada"]:
        raise HTTPException(400, "Estado inválido")
    update = {"status": status}
    if status == "emitida":
        update["issued_at"] = iso(now_utc())
    await db.sales.update_one({"id": sid}, {"$set": update})
    return {"ok": True}


@api.delete("/sales/{sid}")
async def delete_sale(sid: str, user: User = Depends(get_current_user)):
    r = await db.sales.delete_one({"id": sid})
    return {"deleted": r.deleted_count}


# =========================================================
#  TIME TRACKING (HHEE)
# =========================================================
class TimeEntry(BaseModel):
    id: str
    user_name: str
    activity_id: Optional[str] = None
    activity_title: Optional[str] = None
    date: str  # yyyy-mm-dd
    regular_hours: float = 0
    overtime_hours: float = 0
    hourly_rate: float = 0
    cost: float = 0
    notes: Optional[str] = None
    created_at: datetime


class TimeEntryCreate(BaseModel):
    activity_id: Optional[str] = None
    activity_title: Optional[str] = None
    date: str
    regular_hours: float = 0
    overtime_hours: float = 0
    hourly_rate: float = 0
    notes: Optional[str] = None


@api.get("/time-entries", response_model=List[TimeEntry])
async def list_time_entries(user: User = Depends(get_current_user)):
    items = await db.time_entries.find({}, {"_id": 0}).sort("date", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


@api.post("/time-entries", response_model=TimeEntry)
async def create_time_entry(data: TimeEntryCreate, user: User = Depends(get_current_user)):
    cost = (data.regular_hours * data.hourly_rate) + (data.overtime_hours * data.hourly_rate * 1.5)
    doc = {
        "id": new_id("t_"),
        "user_name": user.name,
        **data.model_dump(),
        "cost": round(cost),
        "created_at": iso(now_utc()),
    }
    await db.time_entries.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


@api.delete("/time-entries/{tid}")
async def delete_time_entry(tid: str, user: User = Depends(get_current_user)):
    r = await db.time_entries.delete_one({"id": tid})
    return {"deleted": r.deleted_count}


# =========================================================
#  DASHBOARD / KPIs
# =========================================================
@api.get("/dashboard/kpis")
async def kpis(user: User = Depends(get_current_user)):
    # Revenue from emitted/paid invoices & boletas
    sales_cursor = db.sales.find(
        {"kind": {"$in": ["factura", "boleta"]}, "status": {"$in": ["emitida", "pagada"]}},
        {"_id": 0, "total": 1, "status": 1}
    )
    revenue = 0
    receivable = 0
    async for d in sales_cursor:
        revenue += d.get("total", 0)
        if d.get("status") == "emitida":
            receivable += d.get("total", 0)

    # Cost from time entries
    cost_cursor = db.time_entries.find({}, {"_id": 0, "cost": 1})
    labor_cost = 0
    async for t in cost_cursor:
        labor_cost += t.get("cost", 0)

    # Counts
    activities_pending = await db.activities.count_documents({"status": {"$in": ["pendiente", "en_proceso"]}})
    activities_unbilled = await db.activities.count_documents({"status": "terminado"})
    low_stock = await db.products.count_documents({"$expr": {"$lte": ["$stock", "$min_stock"]}})
    clients = await db.parties.count_documents({"kind": "cliente"})

    # Activities by status (for chart)
    by_status = {}
    for s in ACT_STATUSES:
        by_status[s] = await db.activities.count_documents({"status": s})

    # Recent events
    recent = await db.events.find({}, {"_id": 0}).sort("created_at", -1).limit(8).to_list(8)
    for e in recent:
        e["created_at"] = parse_dt(e["created_at"]).isoformat() if isinstance(parse_dt(e["created_at"]), datetime) else e["created_at"]

    profitability = revenue - labor_cost
    return {
        "revenue": revenue,
        "labor_cost": labor_cost,
        "profitability": profitability,
        "receivable": receivable,
        "activities_pending": activities_pending,
        "activities_unbilled": activities_unbilled,
        "low_stock": low_stock,
        "clients": clients,
        "by_status": by_status,
        "recent_events": recent,
    }


# =========================================================
#  APP SETUP
# =========================================================
@api.get("/")
async def root():
    return {"service": "ERP Servicios API", "status": "ok"}


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
