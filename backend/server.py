"""
Cibernos - Control de Gestión Operativa
Backend API (FastAPI + MongoDB Atlas + Emergent Object Storage)
REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
"""
import os
import io
import uuid
import logging
import mimetypes
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal, Dict, Any

import httpx
import requests
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, Cookie, Header, Query, UploadFile, File
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field

# =========================================================
#  SETUP
# =========================================================
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s: %(message)s')
logger = logging.getLogger("cibernos")

mongo_url = os.environ['MONGO_URL']
db_name = os.environ['DB_NAME']
APP_NAME = os.environ.get('APP_NAME', 'cibernos-erp')
EMERGENT_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=10000)
db = client[db_name]

app = FastAPI(title="Cibernos · Control de Gestión Operativa")
api = APIRouter(prefix="/api")


# =========================================================
#  OBJECT STORAGE (Emergent)
# =========================================================
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
storage_key: Optional[str] = None


def init_storage():
    global storage_key
    if storage_key:
        return storage_key
    if not EMERGENT_KEY:
        logger.warning("EMERGENT_LLM_KEY no configurada; subida de archivos deshabilitada")
        return None
    try:
        resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
        resp.raise_for_status()
        storage_key = resp.json()["storage_key"]
        logger.info("Object Storage inicializado correctamente")
        return storage_key
    except Exception as e:
        logger.error(f"Error al inicializar Object Storage: {e}")
        return None


def put_object(path: str, data: bytes, content_type: str) -> Dict[str, Any]:
    key = init_storage()
    if not key:
        raise HTTPException(500, "Storage no disponible")
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data, timeout=120,
    )
    resp.raise_for_status()
    return resp.json()


def get_object(path: str):
    key = init_storage()
    if not key:
        raise HTTPException(500, "Storage no disponible")
    resp = requests.get(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key}, timeout=60,
    )
    if resp.status_code == 404:
        raise HTTPException(404, "Archivo no encontrado")
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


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
#  STARTUP / SHUTDOWN
# =========================================================
@app.on_event("startup")
async def startup_event():
    # Validate MongoDB connection (non-fatal — logged but app still starts)
    try:
        await client.admin.command("ping")
        logger.info(f"✅ MongoDB conectado correctamente a '{db_name}'")
    except Exception as e:
        logger.error(f"❌ Error al conectar con MongoDB: {e}")
    # Init Storage (non-fatal)
    init_storage()


@app.on_event("shutdown")
async def shutdown_event():
    client.close()


# =========================================================
#  AUTH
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
        await db.users.update_one({"user_id": user_id}, {"$set": {"name": name, "picture": picture}})
        role = existing.get("role", "admin")
    else:
        total_users = await db.users.count_documents({})
        role = "admin" if total_users == 0 else "operaciones"
        user_id = new_id("user_")
        await db.users.insert_one({
            "user_id": user_id, "email": email, "name": name, "picture": picture,
            "role": role, "created_at": iso(now_utc()),
        })
    expires = now_utc() + timedelta(days=7)
    await db.user_sessions.insert_one({
        "session_token": session_token, "user_id": user_id,
        "expires_at": iso(expires), "created_at": iso(now_utc()),
    })
    response.set_cookie(
        key="session_token", value=session_token, max_age=7*24*60*60,
        httponly=True, secure=True, samesite="none", path="/",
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
#  FILE UPLOAD / DOWNLOAD
# =========================================================
class FileRef(BaseModel):
    file_id: str
    storage_path: str
    filename: str
    content_type: str
    size: int


ALLOWED_TYPES = {"application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp"}
MAX_FILE_SIZE = 15 * 1024 * 1024  # 15 MB


@api.post("/files/upload", response_model=FileRef)
async def upload_file(file: UploadFile = File(...), user: User = Depends(get_current_user)):
    data = await file.read()
    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(413, "Archivo supera los 15 MB")
    ctype = file.content_type or mimetypes.guess_type(file.filename or "")[0] or "application/octet-stream"
    if ctype not in ALLOWED_TYPES:
        raise HTTPException(400, f"Tipo no permitido: {ctype}")
    ext = (file.filename or "").split(".")[-1].lower() if "." in (file.filename or "") else "bin"
    file_uuid = uuid.uuid4().hex
    path = f"{APP_NAME}/uploads/{user.user_id}/{file_uuid}.{ext}"
    result = put_object(path, data, ctype)
    file_id = new_id("f_")
    doc = {
        "id": file_id,
        "storage_path": result["path"],
        "filename": file.filename or f"{file_uuid}.{ext}",
        "content_type": ctype,
        "size": result.get("size", len(data)),
        "uploaded_by": user.user_id,
        "is_deleted": False,
        "created_at": iso(now_utc()),
    }
    await db.files.insert_one(doc.copy())
    return FileRef(file_id=file_id, storage_path=doc["storage_path"], filename=doc["filename"],
                   content_type=doc["content_type"], size=doc["size"])


@api.get("/files/{file_id}/download")
async def download_file(file_id: str, user: User = Depends(get_current_user)):
    rec = await db.files.find_one({"id": file_id, "is_deleted": False}, {"_id": 0})
    if not rec:
        raise HTTPException(404, "Archivo no encontrado")
    data, ctype = get_object(rec["storage_path"])
    return StreamingResponse(
        io.BytesIO(data),
        media_type=rec.get("content_type", ctype),
        headers={"Content-Disposition": f'inline; filename="{rec["filename"]}"'},
    )


@api.delete("/files/{file_id}")
async def delete_file(file_id: str, user: User = Depends(get_current_user)):
    await db.files.update_one({"id": file_id}, {"$set": {"is_deleted": True}})
    return {"ok": True}


# =========================================================
#  PARTIES (Clientes / Proveedores)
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
    q = {"kind": kind} if kind else {}
    items = await db.parties.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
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
        {"id": party_id}, {"$set": data.model_dump()},
        projection={"_id": 0}, return_document=True,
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
#  TRABAJADORES
# =========================================================
class Worker(BaseModel):
    id: str
    name: str
    rut: str
    position: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    hourly_rate: float = 0
    active: bool = True
    created_at: datetime


class WorkerCreate(BaseModel):
    name: str
    rut: str
    position: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    hourly_rate: float = 0
    active: bool = True


@api.get("/workers", response_model=List[Worker])
async def list_workers(user: User = Depends(get_current_user)):
    items = await db.workers.find({}, {"_id": 0}).sort("name", 1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


@api.post("/workers", response_model=Worker)
async def create_worker(data: WorkerCreate, user: User = Depends(get_current_user)):
    doc = {"id": new_id("w_"), **data.model_dump(), "created_at": iso(now_utc())}
    await db.workers.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


@api.put("/workers/{wid}", response_model=Worker)
async def update_worker(wid: str, data: WorkerCreate, user: User = Depends(get_current_user)):
    res = await db.workers.find_one_and_update(
        {"id": wid}, {"$set": data.model_dump()},
        projection={"_id": 0}, return_document=True,
    )
    if not res:
        raise HTTPException(404, "No encontrado")
    res["created_at"] = parse_dt(res["created_at"])
    return res


@api.delete("/workers/{wid}")
async def delete_worker(wid: str, user: User = Depends(get_current_user)):
    r = await db.workers.delete_one({"id": wid})
    return {"deleted": r.deleted_count}


# =========================================================
#  PROYECTOS
# =========================================================
class Project(BaseModel):
    id: str
    code: str
    name: str
    client_id: Optional[str] = None
    client_name: Optional[str] = None
    status: Literal["activo", "pausado", "finalizado"] = "activo"
    budget: float = 0
    cost_center: Optional[str] = None
    starts_at: Optional[str] = None
    ends_at: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime


class ProjectCreate(BaseModel):
    code: str
    name: str
    client_id: Optional[str] = None
    status: Literal["activo", "pausado", "finalizado"] = "activo"
    budget: float = 0
    cost_center: Optional[str] = None
    starts_at: Optional[str] = None
    ends_at: Optional[str] = None
    notes: Optional[str] = None


@api.get("/projects", response_model=List[Project])
async def list_projects(user: User = Depends(get_current_user)):
    items = await db.projects.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


async def _resolve_client_name(client_id: Optional[str]) -> Optional[str]:
    if not client_id:
        return None
    c = await db.parties.find_one({"id": client_id}, {"_id": 0, "business_name": 1})
    return c["business_name"] if c else None


@api.post("/projects", response_model=Project)
async def create_project(data: ProjectCreate, user: User = Depends(get_current_user)):
    name = await _resolve_client_name(data.client_id)
    doc = {"id": new_id("pr_"), **data.model_dump(), "client_name": name, "created_at": iso(now_utc())}
    await db.projects.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


@api.put("/projects/{pid}", response_model=Project)
async def update_project(pid: str, data: ProjectCreate, user: User = Depends(get_current_user)):
    name = await _resolve_client_name(data.client_id)
    update = {**data.model_dump(), "client_name": name}
    res = await db.projects.find_one_and_update(
        {"id": pid}, {"$set": update},
        projection={"_id": 0}, return_document=True,
    )
    if not res:
        raise HTTPException(404, "No encontrado")
    res["created_at"] = parse_dt(res["created_at"])
    return res


@api.delete("/projects/{pid}")
async def delete_project(pid: str, user: User = Depends(get_current_user)):
    r = await db.projects.delete_one({"id": pid})
    return {"deleted": r.deleted_count}


# =========================================================
#  ACTIVITIES
# =========================================================
ACT_STATUSES = ["pendiente", "en_proceso", "terminado", "facturado", "cerrado"]


class Activity(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    client_id: Optional[str] = None
    project_id: Optional[str] = None
    worker_id: Optional[str] = None
    worker_name: Optional[str] = None
    status: Literal["pendiente", "en_proceso", "terminado", "facturado", "cerrado"] = "pendiente"
    priority: Literal["baja", "media", "alta", "critica"] = "media"
    due_date: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ActivityCreate(BaseModel):
    title: str
    description: Optional[str] = None
    client_id: Optional[str] = None
    project_id: Optional[str] = None
    worker_id: Optional[str] = None
    status: Literal["pendiente", "en_proceso", "terminado", "facturado", "cerrado"] = "pendiente"
    priority: Literal["baja", "media", "alta", "critica"] = "media"
    due_date: Optional[str] = None


async def _resolve_worker_name(worker_id: Optional[str]) -> Optional[str]:
    if not worker_id:
        return None
    w = await db.workers.find_one({"id": worker_id}, {"_id": 0, "name": 1})
    return w["name"] if w else None


@api.get("/activities", response_model=List[Activity])
async def list_activities(status: Optional[str] = None, user: User = Depends(get_current_user)):
    q = {"status": status} if status else {}
    items = await db.activities.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
        it["updated_at"] = parse_dt(it["updated_at"])
    return items


@api.post("/activities", response_model=Activity)
async def create_activity(data: ActivityCreate, user: User = Depends(get_current_user)):
    n = now_utc()
    wname = await _resolve_worker_name(data.worker_id)
    doc = {
        "id": new_id("a_"), **data.model_dump(),
        "worker_name": wname,
        "created_at": iso(n), "updated_at": iso(n),
    }
    await db.activities.insert_one(doc.copy())
    await db.events.insert_one({
        "id": new_id("e_"), "kind": "actividad",
        "title": f"Actividad creada: {doc['title']}",
        "description": None, "activity_id": doc["id"],
        "client_id": doc.get("client_id"), "purchase_order_id": None,
        "author_name": user.name, "created_at": iso(n),
    })
    doc["created_at"] = n; doc["updated_at"] = n
    return doc


@api.put("/activities/{aid}", response_model=Activity)
async def update_activity(aid: str, data: ActivityCreate, user: User = Depends(get_current_user)):
    n = now_utc()
    before = await db.activities.find_one({"id": aid}, {"_id": 0})
    if not before:
        raise HTTPException(404, "No encontrado")
    wname = await _resolve_worker_name(data.worker_id)
    update = {**data.model_dump(), "worker_name": wname, "updated_at": iso(n)}
    res = await db.activities.find_one_and_update(
        {"id": aid}, {"$set": update}, projection={"_id": 0}, return_document=True,
    )
    if before.get("status") != update["status"]:
        await db.events.insert_one({
            "id": new_id("e_"), "kind": "cambio_estado",
            "title": f"Estado: {before.get('status')} → {update['status']}",
            "description": res["title"], "activity_id": aid,
            "client_id": res.get("client_id"), "purchase_order_id": None,
            "author_name": user.name, "created_at": iso(n),
        })
    res["created_at"] = parse_dt(res["created_at"])
    res["updated_at"] = parse_dt(res["updated_at"])
    return res


@api.delete("/activities/{aid}")
async def delete_activity(aid: str, user: User = Depends(get_current_user)):
    r = await db.activities.delete_one({"id": aid})
    return {"deleted": r.deleted_count}


# =========================================================
#  EVENTS (Bitácora)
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
    q = {"activity_id": activity_id} if activity_id else {}
    items = await db.events.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


@api.post("/events", response_model=Event)
async def create_event(data: EventCreate, user: User = Depends(get_current_user)):
    doc = {"id": new_id("e_"), **data.model_dump(), "author_name": user.name, "created_at": iso(now_utc())}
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
        {"id": pid}, {"$set": data.model_dump()}, projection={"_id": 0}, return_document=True,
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
    if data.kind == "ajuste":
        await db.products.update_one({"id": data.product_id}, {"$set": {"stock": data.quantity}})
    else:
        delta = data.quantity if data.kind == "entrada" else -data.quantity
        await db.products.update_one({"id": data.product_id}, {"$inc": {"stock": delta}})
    doc = {
        "id": new_id("m_"), "product_id": data.product_id, "product_name": product["name"],
        "kind": data.kind, "quantity": data.quantity, "reason": data.reason,
        "created_at": iso(now_utc()),
    }
    await db.movements.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


# =========================================================
#  SALES (with attachments)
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
    project_id: Optional[str] = None
    activity_id: Optional[str] = None
    items: List[SalesItem] = []
    subtotal: float = 0
    tax: float = 0
    total: float = 0
    status: Literal["borrador", "emitida", "pagada", "anulada"] = "borrador"
    issued_at: Optional[str] = None
    attachment_id: Optional[str] = None
    attachment_name: Optional[str] = None
    created_at: datetime


class SalesDocCreate(BaseModel):
    kind: Literal["cotizacion", "prefactura", "factura", "boleta"]
    client_id: Optional[str] = None
    client_name: Optional[str] = None
    project_id: Optional[str] = None
    activity_id: Optional[str] = None
    items: List[SalesItem] = []
    status: Literal["borrador", "emitida", "pagada", "anulada"] = "borrador"
    attachment_id: Optional[str] = None
    attachment_name: Optional[str] = None


def _totals(items: List[SalesItem]):
    subtotal = sum(i.quantity * i.unit_price for i in items)
    tax = round(subtotal * 0.19)
    total = round(subtotal) + tax
    return round(subtotal), tax, total


@api.get("/sales", response_model=List[SalesDoc])
async def list_sales(kind: Optional[str] = None, user: User = Depends(get_current_user)):
    q = {"kind": kind} if kind else {}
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
        "id": new_id("s_"), "kind": data.kind, "number": number,
        "client_id": data.client_id, "client_name": data.client_name,
        "project_id": data.project_id, "activity_id": data.activity_id,
        "items": [i.model_dump() for i in data.items],
        "subtotal": subtotal, "tax": tax, "total": total,
        "status": data.status,
        "issued_at": iso(now_utc()) if data.status != "borrador" else None,
        "attachment_id": data.attachment_id, "attachment_name": data.attachment_name,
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


@api.put("/sales/{sid}/attachment")
async def attach_sale(sid: str, file_id: str = Query(...), user: User = Depends(get_current_user)):
    f = await db.files.find_one({"id": file_id, "is_deleted": False}, {"_id": 0})
    if not f:
        raise HTTPException(404, "Archivo no encontrado")
    await db.sales.update_one({"id": sid}, {"$set": {"attachment_id": file_id, "attachment_name": f["filename"]}})
    return {"ok": True}


@api.delete("/sales/{sid}")
async def delete_sale(sid: str, user: User = Depends(get_current_user)):
    r = await db.sales.delete_one({"id": sid})
    return {"deleted": r.deleted_count}


# =========================================================
#  TIME ENTRIES (HHEE)
# =========================================================
class TimeEntry(BaseModel):
    id: str
    user_name: str
    worker_id: Optional[str] = None
    worker_name: Optional[str] = None
    project_id: Optional[str] = None
    activity_id: Optional[str] = None
    activity_title: Optional[str] = None
    date: str
    regular_hours: float = 0
    overtime_hours: float = 0
    hourly_rate: float = 0
    cost: float = 0
    notes: Optional[str] = None
    created_at: datetime


class TimeEntryCreate(BaseModel):
    worker_id: Optional[str] = None
    project_id: Optional[str] = None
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
    wname = await _resolve_worker_name(data.worker_id)
    doc = {
        "id": new_id("t_"), "user_name": user.name, "worker_name": wname,
        **data.model_dump(),
        "cost": round(cost), "created_at": iso(now_utc()),
    }
    await db.time_entries.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


@api.delete("/time-entries/{tid}")
async def delete_time_entry(tid: str, user: User = Depends(get_current_user)):
    r = await db.time_entries.delete_one({"id": tid})
    return {"deleted": r.deleted_count}


# =========================================================
#  RENDICIONES (Expense Reports)
# =========================================================
CONCEPTOS = ["alojamiento", "transporte", "pasaje", "almuerzo", "peaje", "combustible", "otros"]


class RendicionItem(BaseModel):
    concept: Literal["alojamiento", "transporte", "pasaje", "almuerzo", "peaje", "combustible", "otros"]
    amount: float = 0
    description: Optional[str] = None
    attachment_id: Optional[str] = None
    attachment_name: Optional[str] = None


class Rendicion(BaseModel):
    id: str
    number: str
    project_id: Optional[str] = None
    project_name: Optional[str] = None
    worker_id: Optional[str] = None
    worker_name: Optional[str] = None
    activity_id: Optional[str] = None
    cost_center: Optional[str] = None
    date: str
    items: List[RendicionItem] = []
    total: float = 0
    status: Literal["borrador", "enviada", "aprobada", "rechazada", "pagada"] = "borrador"
    notes: Optional[str] = None
    created_at: datetime


class RendicionCreate(BaseModel):
    project_id: Optional[str] = None
    worker_id: Optional[str] = None
    activity_id: Optional[str] = None
    cost_center: Optional[str] = None
    date: str
    items: List[RendicionItem] = []
    status: Literal["borrador", "enviada", "aprobada", "rechazada", "pagada"] = "borrador"
    notes: Optional[str] = None


async def _resolve_project_name(project_id: Optional[str]) -> Optional[str]:
    if not project_id:
        return None
    p = await db.projects.find_one({"id": project_id}, {"_id": 0, "name": 1, "code": 1})
    if not p:
        return None
    return f"{p.get('code','')} · {p.get('name','')}".strip(" ·")


@api.get("/rendiciones", response_model=List[Rendicion])
async def list_rendiciones(project_id: Optional[str] = None, worker_id: Optional[str] = None, user: User = Depends(get_current_user)):
    q = {}
    if project_id: q["project_id"] = project_id
    if worker_id: q["worker_id"] = worker_id
    items = await db.rendiciones.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        it["created_at"] = parse_dt(it["created_at"])
    return items


@api.post("/rendiciones", response_model=Rendicion)
async def create_rendicion(data: RendicionCreate, user: User = Depends(get_current_user)):
    count = await db.rendiciones.count_documents({})
    number = f"REN-{(count + 1):05d}"
    total = sum((it.amount or 0) for it in data.items)
    pname = await _resolve_project_name(data.project_id)
    wname = await _resolve_worker_name(data.worker_id)
    doc = {
        "id": new_id("ren_"), "number": number,
        **data.model_dump(),
        "project_name": pname, "worker_name": wname,
        "items": [i.model_dump() for i in data.items],
        "total": round(total), "created_at": iso(now_utc()),
    }
    await db.rendiciones.insert_one(doc.copy())
    doc["created_at"] = parse_dt(doc["created_at"])
    return doc


@api.put("/rendiciones/{rid}", response_model=Rendicion)
async def update_rendicion(rid: str, data: RendicionCreate, user: User = Depends(get_current_user)):
    total = sum((it.amount or 0) for it in data.items)
    pname = await _resolve_project_name(data.project_id)
    wname = await _resolve_worker_name(data.worker_id)
    update = {
        **data.model_dump(),
        "project_name": pname, "worker_name": wname,
        "items": [i.model_dump() for i in data.items],
        "total": round(total),
    }
    res = await db.rendiciones.find_one_and_update(
        {"id": rid}, {"$set": update},
        projection={"_id": 0}, return_document=True,
    )
    if not res:
        raise HTTPException(404, "No encontrado")
    res["created_at"] = parse_dt(res["created_at"])
    return res


@api.put("/rendiciones/{rid}/status")
async def rendicion_status(rid: str, status: str = Query(...), user: User = Depends(get_current_user)):
    if status not in ["borrador", "enviada", "aprobada", "rechazada", "pagada"]:
        raise HTTPException(400, "Estado inválido")
    await db.rendiciones.update_one({"id": rid}, {"$set": {"status": status}})
    return {"ok": True}


@api.delete("/rendiciones/{rid}")
async def delete_rendicion(rid: str, user: User = Depends(get_current_user)):
    r = await db.rendiciones.delete_one({"id": rid})
    return {"deleted": r.deleted_count}


# =========================================================
#  DASHBOARD KPIs
# =========================================================
@api.get("/dashboard/kpis")
async def kpis(user: User = Depends(get_current_user)):
    revenue = 0; receivable = 0
    async for d in db.sales.find(
        {"kind": {"$in": ["factura", "boleta"]}, "status": {"$in": ["emitida", "pagada"]}},
        {"_id": 0, "total": 1, "status": 1},
    ):
        revenue += d.get("total", 0)
        if d.get("status") == "emitida":
            receivable += d.get("total", 0)
    labor_cost = 0
    async for t in db.time_entries.find({}, {"_id": 0, "cost": 1}):
        labor_cost += t.get("cost", 0)
    expenses = 0
    async for r in db.rendiciones.find({"status": {"$in": ["aprobada", "pagada"]}}, {"_id": 0, "total": 1}):
        expenses += r.get("total", 0)
    activities_pending = await db.activities.count_documents({"status": {"$in": ["pendiente", "en_proceso"]}})
    activities_unbilled = await db.activities.count_documents({"status": "terminado"})
    low_stock = await db.products.count_documents({"$expr": {"$lte": ["$stock", "$min_stock"]}})
    clients = await db.parties.count_documents({"kind": "cliente"})
    workers = await db.workers.count_documents({"active": True})
    projects = await db.projects.count_documents({"status": "activo"})
    by_status = {}
    for s in ACT_STATUSES:
        by_status[s] = await db.activities.count_documents({"status": s})
    recent = await db.events.find({}, {"_id": 0}).sort("created_at", -1).limit(8).to_list(8)
    for e in recent:
        e["created_at"] = e["created_at"] if isinstance(e["created_at"], str) else iso(e["created_at"])
    profitability = revenue - labor_cost - expenses
    return {
        "revenue": revenue, "labor_cost": labor_cost, "expenses": expenses,
        "profitability": profitability, "receivable": receivable,
        "activities_pending": activities_pending, "activities_unbilled": activities_unbilled,
        "low_stock": low_stock, "clients": clients, "workers": workers, "projects": projects,
        "by_status": by_status, "recent_events": recent,
    }


# =========================================================
#  MARGIN ANALYSIS
# =========================================================
@api.get("/analytics/margins")
async def margins(user: User = Depends(get_current_user)):
    # by client
    clients_map = {c["id"]: c async for c in db.parties.find({"kind": "cliente"}, {"_id": 0})}
    projects_map = {p["id"]: p async for p in db.projects.find({}, {"_id": 0})}

    client_agg: Dict[str, Dict[str, float]] = {}
    project_agg: Dict[str, Dict[str, float]] = {}

    # Revenue from sales (facturas / boletas)
    async for d in db.sales.find(
        {"kind": {"$in": ["factura", "boleta"]}, "status": {"$in": ["emitida", "pagada"]}},
        {"_id": 0},
    ):
        cid = d.get("client_id") or "—"
        pid = d.get("project_id") or "—"
        client_agg.setdefault(cid, {"revenue": 0, "cost": 0})["revenue"] += d.get("total", 0)
        project_agg.setdefault(pid, {"revenue": 0, "cost": 0})["revenue"] += d.get("total", 0)

    # Labor cost from time entries
    async for t in db.time_entries.find({}, {"_id": 0, "project_id": 1, "cost": 1}):
        pid = t.get("project_id") or "—"
        project_agg.setdefault(pid, {"revenue": 0, "cost": 0})["cost"] += t.get("cost", 0)

    # Expenses from rendiciones aprobadas/pagadas
    async for r in db.rendiciones.find({"status": {"$in": ["aprobada", "pagada"]}}, {"_id": 0, "project_id": 1, "total": 1}):
        pid = r.get("project_id") or "—"
        project_agg.setdefault(pid, {"revenue": 0, "cost": 0})["cost"] += r.get("total", 0)

    # Roll up project costs to clients
    for pid, agg in project_agg.items():
        proj = projects_map.get(pid)
        if not proj:
            continue
        cid = proj.get("client_id") or "—"
        client_agg.setdefault(cid, {"revenue": 0, "cost": 0})["cost"] += agg["cost"]

    def rows(src, name_of):
        out = []
        for k, v in src.items():
            margin = v["revenue"] - v["cost"]
            pct = (margin / v["revenue"] * 100) if v["revenue"] else 0
            out.append({
                "id": k, "name": name_of(k),
                "revenue": round(v["revenue"]), "cost": round(v["cost"]),
                "margin": round(margin), "margin_pct": round(pct, 1),
            })
        return sorted(out, key=lambda x: -x["revenue"])

    return {
        "by_client": rows(client_agg, lambda k: clients_map.get(k, {}).get("business_name", "Sin cliente")),
        "by_project": rows(project_agg, lambda k: (lambda p: f"{p.get('code','')} · {p.get('name','')}" if p else "Sin proyecto")(projects_map.get(k))),
    }


# =========================================================
#  REPORTS (Excel + PDF)
# =========================================================
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib import colors as rl_colors
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet


def _xlsx_response(wb: Workbook, filename: str) -> StreamingResponse:
    buf = io.BytesIO()
    wb.save(buf); buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _pdf_response(elements, filename: str, landscape_mode=True) -> StreamingResponse:
    buf = io.BytesIO()
    size = landscape(A4) if landscape_mode else A4
    doc = SimpleDocTemplate(buf, pagesize=size, topMargin=24, bottomMargin=24, leftMargin=24, rightMargin=24)
    doc.build(elements)
    buf.seek(0)
    return StreamingResponse(
        buf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _pdf_table(headers, rows, title):
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(f"<b>Cibernos · Control de Gestión Operativa</b>", styles["Title"]),
        Paragraph(title, styles["Heading2"]),
        Paragraph(f"Generado: {datetime.now().strftime('%d/%m/%Y %H:%M')}", styles["Normal"]),
        Spacer(1, 12),
    ]
    data = [headers] + rows
    t = Table(data, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), rl_colors.HexColor("#0B4E8A")),
        ("TEXTCOLOR", (0, 0), (-1, 0), rl_colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.25, rl_colors.HexColor("#CBD5E1")),
        ("ALIGN", (0, 0), (-1, 0), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [rl_colors.white, rl_colors.HexColor("#F8FAFC")]),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
    ]))
    elements.append(t)
    return elements


def _xlsx_header(ws, headers):
    ws.append(["Cibernos · Control de Gestión Operativa"])
    ws["A1"].font = Font(bold=True, size=14, color="0B4E8A")
    ws.append([f"Generado: {datetime.now().strftime('%d/%m/%Y %H:%M')}"])
    ws.append([])
    ws.append(headers)
    for i in range(1, len(headers) + 1):
        cell = ws.cell(row=4, column=i)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="0B4E8A")
        cell.alignment = Alignment(horizontal="center")


def _clp(v): return f"${int(v):,}".replace(",", ".")
def _fmt_date(s):
    if not s: return "—"
    try: return datetime.fromisoformat(s).strftime("%d/%m/%Y") if "T" in str(s) else str(s)
    except: return str(s)


async def _collect_rendiciones():
    items = await db.rendiciones.find({}, {"_id": 0}).sort("date", -1).to_list(5000)
    return items


@api.get("/reports/rendiciones.xlsx")
async def rep_rend_xlsx(user: User = Depends(get_current_user)):
    items = await _collect_rendiciones()
    wb = Workbook(); ws = wb.active; ws.title = "Rendiciones"
    _xlsx_header(ws, ["N°", "Fecha", "Proyecto", "Trabajador", "Concepto", "Descripción", "Monto", "Estado"])
    for r in items:
        for it in r.get("items", []):
            ws.append([
                r.get("number"), _fmt_date(r.get("date")),
                r.get("project_name") or "—", r.get("worker_name") or "—",
                it.get("concept"), it.get("description") or "",
                it.get("amount", 0), r.get("status"),
            ])
    for col in ws.columns:
        ws.column_dimensions[col[0].column_letter].width = 18
    return _xlsx_response(wb, f"rendiciones_{datetime.now().strftime('%Y%m%d')}.xlsx")


@api.get("/reports/rendiciones.pdf")
async def rep_rend_pdf(user: User = Depends(get_current_user)):
    items = await _collect_rendiciones()
    rows = []
    for r in items:
        for it in r.get("items", []):
            rows.append([
                r.get("number"), _fmt_date(r.get("date")),
                (r.get("project_name") or "—")[:30], (r.get("worker_name") or "—")[:24],
                it.get("concept"), (it.get("description") or "")[:40],
                _clp(it.get("amount", 0)), r.get("status"),
            ])
    els = _pdf_table(
        ["N°", "Fecha", "Proyecto", "Trabajador", "Concepto", "Descripción", "Monto", "Estado"],
        rows, "Rendiciones por Proyecto",
    )
    return _pdf_response(els, f"rendiciones_{datetime.now().strftime('%Y%m%d')}.pdf")


@api.get("/reports/financiero.xlsx")
async def rep_fin_xlsx(user: User = Depends(get_current_user)):
    k = await kpis(user)
    m = await margins(user)
    wb = Workbook(); ws = wb.active; ws.title = "Resumen"
    _xlsx_header(ws, ["Indicador", "Valor"])
    for label, key in [("Ingresos facturados", "revenue"), ("Costo mano de obra", "labor_cost"),
                        ("Gastos rendidos", "expenses"), ("Por cobrar", "receivable"),
                        ("Rentabilidad", "profitability")]:
        ws.append([label, k[key]])
    ws2 = wb.create_sheet("Margen por Cliente")
    _xlsx_header(ws2, ["Cliente", "Ingresos", "Costos", "Margen", "Margen %"])
    for r in m["by_client"]:
        ws2.append([r["name"], r["revenue"], r["cost"], r["margin"], r["margin_pct"]])
    ws3 = wb.create_sheet("Margen por Proyecto")
    _xlsx_header(ws3, ["Proyecto", "Ingresos", "Costos", "Margen", "Margen %"])
    for r in m["by_project"]:
        ws3.append([r["name"], r["revenue"], r["cost"], r["margin"], r["margin_pct"]])
    for w in [ws, ws2, ws3]:
        for col in w.columns:
            w.column_dimensions[col[0].column_letter].width = 24
    return _xlsx_response(wb, f"financiero_{datetime.now().strftime('%Y%m%d')}.xlsx")


@api.get("/reports/financiero.pdf")
async def rep_fin_pdf(user: User = Depends(get_current_user)):
    k = await kpis(user)
    m = await margins(user)
    styles = getSampleStyleSheet()
    els = [
        Paragraph("<b>Cibernos · Control de Gestión Operativa</b>", styles["Title"]),
        Paragraph("Resumen Financiero", styles["Heading2"]),
        Paragraph(f"Generado: {datetime.now().strftime('%d/%m/%Y %H:%M')}", styles["Normal"]),
        Spacer(1, 12),
    ]
    summary_rows = [
        ["Ingresos facturados", _clp(k["revenue"])],
        ["Costo mano de obra", _clp(k["labor_cost"])],
        ["Gastos rendidos", _clp(k["expenses"])],
        ["Por cobrar", _clp(k["receivable"])],
        ["Rentabilidad", _clp(k["profitability"])],
    ]
    els += _pdf_table(["Indicador", "Valor"], summary_rows, "Indicadores globales")[4:]
    els.append(Spacer(1, 18))
    els += _pdf_table(
        ["Cliente", "Ingresos", "Costos", "Margen", "Margen %"],
        [[r["name"], _clp(r["revenue"]), _clp(r["cost"]), _clp(r["margin"]), f"{r['margin_pct']}%"] for r in m["by_client"]],
        "Margen por Cliente"
    )[4:]
    els.append(Spacer(1, 18))
    els += _pdf_table(
        ["Proyecto", "Ingresos", "Costos", "Margen", "Margen %"],
        [[r["name"], _clp(r["revenue"]), _clp(r["cost"]), _clp(r["margin"]), f"{r['margin_pct']}%"] for r in m["by_project"]],
        "Margen por Proyecto"
    )[4:]
    return _pdf_response(els, f"financiero_{datetime.now().strftime('%Y%m%d')}.pdf")


@api.get("/reports/actividades.xlsx")
async def rep_act_xlsx(user: User = Depends(get_current_user)):
    items = await db.activities.find({}, {"_id": 0}).sort("created_at", -1).to_list(5000)
    wb = Workbook(); ws = wb.active; ws.title = "Actividades"
    _xlsx_header(ws, ["Título", "Cliente", "Proyecto", "Trabajador", "Estado", "Prioridad", "Vence", "Creada"])
    clients = {c["id"]: c async for c in db.parties.find({"kind": "cliente"}, {"_id": 0})}
    projects = {p["id"]: p async for p in db.projects.find({}, {"_id": 0})}
    for a in items:
        ws.append([
            a.get("title"),
            (clients.get(a.get("client_id") or "", {}).get("business_name") or "—"),
            (projects.get(a.get("project_id") or "", {}).get("name") or "—"),
            a.get("worker_name") or "—", a.get("status"), a.get("priority"),
            _fmt_date(a.get("due_date")), _fmt_date(a.get("created_at")),
        ])
    for col in ws.columns:
        ws.column_dimensions[col[0].column_letter].width = 22
    return _xlsx_response(wb, f"actividades_{datetime.now().strftime('%Y%m%d')}.xlsx")


@api.get("/reports/actividades.pdf")
async def rep_act_pdf(user: User = Depends(get_current_user)):
    items = await db.activities.find({}, {"_id": 0}).sort("created_at", -1).to_list(5000)
    clients = {c["id"]: c async for c in db.parties.find({"kind": "cliente"}, {"_id": 0})}
    projects = {p["id"]: p async for p in db.projects.find({}, {"_id": 0})}
    rows = [[
        (a.get("title") or "")[:30],
        (clients.get(a.get("client_id") or "", {}).get("business_name") or "—")[:22],
        (projects.get(a.get("project_id") or "", {}).get("name") or "—")[:22],
        (a.get("worker_name") or "—")[:20],
        a.get("status"), a.get("priority"),
        _fmt_date(a.get("due_date")),
    ] for a in items]
    els = _pdf_table(
        ["Título", "Cliente", "Proyecto", "Trabajador", "Estado", "Prioridad", "Vence"],
        rows, "Actividades",
    )
    return _pdf_response(els, f"actividades_{datetime.now().strftime('%Y%m%d')}.pdf")


@api.get("/reports/ventas.xlsx")
async def rep_sales_xlsx(user: User = Depends(get_current_user)):
    items = await db.sales.find({}, {"_id": 0}).sort("created_at", -1).to_list(5000)
    wb = Workbook(); ws = wb.active; ws.title = "Ventas"
    _xlsx_header(ws, ["Número", "Tipo", "Cliente", "Estado", "Emitida", "Subtotal", "IVA", "Total"])
    for d in items:
        ws.append([
            d.get("number"), d.get("kind"), d.get("client_name") or "—",
            d.get("status"), _fmt_date(d.get("issued_at")),
            d.get("subtotal", 0), d.get("tax", 0), d.get("total", 0),
        ])
    for col in ws.columns:
        ws.column_dimensions[col[0].column_letter].width = 18
    return _xlsx_response(wb, f"ventas_{datetime.now().strftime('%Y%m%d')}.xlsx")


@api.get("/reports/ventas.pdf")
async def rep_sales_pdf(user: User = Depends(get_current_user)):
    items = await db.sales.find({}, {"_id": 0}).sort("created_at", -1).to_list(5000)
    rows = [[
        d.get("number"), d.get("kind"),
        (d.get("client_name") or "—")[:26],
        d.get("status"), _fmt_date(d.get("issued_at")),
        _clp(d.get("subtotal", 0)), _clp(d.get("tax", 0)), _clp(d.get("total", 0)),
    ] for d in items]
    els = _pdf_table(
        ["Número", "Tipo", "Cliente", "Estado", "Emitida", "Subtotal", "IVA", "Total"],
        rows, "Documentos de Venta",
    )
    return _pdf_response(els, f"ventas_{datetime.now().strftime('%Y%m%d')}.pdf")


@api.get("/reports/hhee.xlsx")
async def rep_hhee_xlsx(user: User = Depends(get_current_user)):
    items = await db.time_entries.find({}, {"_id": 0}).sort("date", -1).to_list(5000)
    projects = {p["id"]: p async for p in db.projects.find({}, {"_id": 0})}
    wb = Workbook(); ws = wb.active; ws.title = "HHEE"
    _xlsx_header(ws, ["Fecha", "Trabajador", "Proyecto", "Actividad", "Hr. Reg.", "Hr. Extra", "Tarifa", "Costo"])
    for t in items:
        ws.append([
            _fmt_date(t.get("date")),
            t.get("worker_name") or t.get("user_name"),
            (projects.get(t.get("project_id") or "", {}).get("name") or "—"),
            t.get("activity_title") or "—",
            t.get("regular_hours", 0), t.get("overtime_hours", 0),
            t.get("hourly_rate", 0), t.get("cost", 0),
        ])
    for col in ws.columns:
        ws.column_dimensions[col[0].column_letter].width = 18
    return _xlsx_response(wb, f"hhee_{datetime.now().strftime('%Y%m%d')}.xlsx")


@api.get("/reports/hhee.pdf")
async def rep_hhee_pdf(user: User = Depends(get_current_user)):
    items = await db.time_entries.find({}, {"_id": 0}).sort("date", -1).to_list(5000)
    projects = {p["id"]: p async for p in db.projects.find({}, {"_id": 0})}
    rows = [[
        _fmt_date(t.get("date")),
        (t.get("worker_name") or t.get("user_name"))[:22],
        (projects.get(t.get("project_id") or "", {}).get("name") or "—")[:22],
        (t.get("activity_title") or "—")[:24],
        str(t.get("regular_hours", 0)), str(t.get("overtime_hours", 0)),
        _clp(t.get("hourly_rate", 0)), _clp(t.get("cost", 0)),
    ] for t in items]
    els = _pdf_table(
        ["Fecha", "Trabajador", "Proyecto", "Actividad", "Hr. Reg.", "Hr. Extra", "Tarifa", "Costo"],
        rows, "Horas Hombre (HHEE)",
    )
    return _pdf_response(els, f"hhee_{datetime.now().strftime('%Y%m%d')}.pdf")


# =========================================================
#  APP
# =========================================================
@api.get("/")
async def root():
    return {"service": "Cibernos · Control de Gestión Operativa", "status": "ok"}


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)
