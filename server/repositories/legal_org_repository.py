from sqlalchemy.orm import Session
from repositories.base import BaseRepository
from models.legal_org import LegalOrgDB
from core.db import get_postgres_db
from fastapi import Depends
from datetime import date
from typing import Optional, List
from sqlalchemy import asc, desc, text, exists


class LegalORGRepository(BaseRepository[LegalOrgDB]):
    def __init__(self, db: Session):
        super().__init__(db, LegalOrgDB)


def get_legal_org_repo(db: Session = Depends(get_postgres_db)):
    return LegalORGRepository(db)
