from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from core.db import Base, engine, neo4j_conn
from routers import legal_router, setting_router, legal_type_router, legal_org_router
import logging
from fastapi.responses import RedirectResponse

logging.basicConfig(level=logging.ERROR, format="%(asctime)s | %(levelname)s | %(name)s | %(message)s")


@asynccontextmanager
async def lifespan(server: FastAPI):
    print("System Starting...")
    Base.metadata.create_all(bind=engine)
    neo4j_conn.connect()
    yield
    print("System Shutting down...")
    neo4j_conn.close()


app = FastAPI(title="Legal Search API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(legal_router.router, prefix="/api/legal-docs", tags=["Legal Docs"])
app.include_router(setting_router.router, prefix="/api/setting", tags=["Setting Docs"])
app.include_router(legal_type_router.router, prefix="/api/legal-types", tags=["Legal Types Docs"])
app.include_router(legal_org_router.router, prefix="/api/legal-orgs", tags=["Legal Orgs"])


@app.get("/")
def root():
    return RedirectResponse(url="/docs")
