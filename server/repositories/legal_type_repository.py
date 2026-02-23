from sqlalchemy.orm import Session
from repositories.base import BaseRepository
from models.legal_type import LegalTypeDB
from core.db import get_postgres_db
from fastapi import Depends
from datetime import date
from typing import Optional, List


class LegalTypeRepository(BaseRepository[LegalTypeDB]):
    def __init__(self, db: Session):
        super().__init__(db, LegalTypeDB)


def get_legal_type_repo(db: Session = Depends(get_postgres_db)):
    return LegalTypeRepository(db)
