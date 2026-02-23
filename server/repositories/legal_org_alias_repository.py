from sqlalchemy.orm import Session
from repositories.base import BaseRepository
from models.legal_org import LegalOrgAliasDB
from core.db import get_postgres_db
from fastapi import Depends
from sqlalchemy import asc, desc, text, exists


class LegalOrgAliasRepository(BaseRepository[LegalOrgAliasDB]):
    def __init__(self, db: Session):
        super().__init__(db, LegalOrgAliasDB)

    def exists_by_org_id(self, org_id: int) -> bool:
        return self.db.query(exists().where(self.model.id == org_id)).scalar()

    def set_active_by_org_id(self, org_id: int, is_active: bool) -> int:
        rows = self.db.query(LegalOrgAliasDB).filter(LegalOrgAliasDB.org_id == org_id).update({"is_active": is_active}, synchronize_session=False)
        self.db.commit()
        return rows


def get_legal_org_alias_repo(db: Session = Depends(get_postgres_db)):
    return LegalOrgAliasRepository(db)
