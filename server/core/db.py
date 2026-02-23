# app/db.py
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from neo4j import GraphDatabase
from qdrant_client import QdrantClient
from dotenv import load_dotenv

load_dotenv()

# --- 1. PostgreSQL Config ---
SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL")
engine = create_engine(SQLALCHEMY_DATABASE_URL)
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)
Base = declarative_base()


def get_postgres_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# --- 2. Neo4j Config ---
NEO4J_URI = os.getenv("NEO4J_URI")
NEO4J_USER = os.getenv("NEO4J_USER")
NEO4J_PWD = os.getenv("NEO4J_PASSWORD")


class Neo4jConnection:
    def __init__(self):
        self.driver = None

    def connect(self):
        self.driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PWD))
        print("Neo4j Connected")

    def close(self):
        if self.driver:
            self.driver.close()

    def get_session(self):
        return self.driver.session()


neo4j_conn = Neo4jConnection()

# --- 3. Qdrant Config ---
QDRANT_URL = os.getenv("QDRANT_URL")
QDRANT_API_KEY = os.getenv("QDRANT_API_KEY")
COLLECTION_NAME = os.getenv("COLLECTION_NAME")
QRANT_HTTP_PORT = os.getenv("QRANT_HTTP_PORT")


qdrant_client = QdrantClient(url=QDRANT_URL, api_key=QDRANT_API_KEY, timeout=60.0)
# qdrant_client = QdrantClient(url=QDRANT_URL, port=QRANT_HTTP_PORT, timeout=60.0)
