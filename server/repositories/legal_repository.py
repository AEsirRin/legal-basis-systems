from sqlalchemy.orm import Session
from repositories.base import BaseRepository
from models.legal_doc import LegalDocDB
from models.legal_org import LegalOrgDB
from core.db import get_postgres_db
from fastapi import Depends
from datetime import date
from typing import List, Tuple, Optional
from datetime import date
from sqlalchemy import asc, desc, text, exists


class LegalDocRepository(BaseRepository[LegalDocDB]):
    def __init__(self, db: Session):
        super().__init__(db, LegalDocDB)

    def exists_by_type_id(self, type_id: int) -> bool:
        return self.db.query(exists().where(LegalDocDB.type_id == type_id)).scalar()

    def exists_by_org_id(self, org_id: int) -> bool:
        return self.db.query(exists().where(LegalDocDB.org_id == org_id)).scalar()

    def find_by_uid(
        self,
        uids: List[str],
        status: int = 0,
        from_date: date = None,
        to_date: date = None,
        type_ids: List[int] = None,
        org: str = None,
    ) -> List[Tuple[LegalDocDB, Optional[str]]]:
        query = self.db.query(LegalDocDB, LegalOrgDB.name).outerjoin(LegalOrgDB, LegalDocDB.org_id == LegalOrgDB.id)
        query = query.filter(LegalDocDB.uid.in_(uids))

        # Common filters
        query = self._apply_common_filters(query, from_date, to_date, type_ids, status, org)

        return query.all()

    # Hàm search bổ trợ
    def _apply_common_filters(
        self,
        query,
        from_date: date = None,
        to_date: date = None,
        type_ids: List[int] = None,
        status: int = 0,
        org: str = None,
    ):
        if type_ids:
            query = query.filter(LegalDocDB.type_id.in_(type_ids))
        if from_date:
            query = query.filter(LegalDocDB.doc_date >= from_date)
        if to_date:
            query = query.filter(LegalDocDB.doc_date <= to_date)
        if status:
            query = query.filter(LegalDocDB.status == status)
        if org:
            if org == "ALL":
                return query
            elif org == "None":
                query = query.filter(LegalDocDB.org_id.is_(None))
            else:
                org_ids = [int(x) for x in org.split(";") if x.strip().isdigit()] if org else []
                query = query.filter(LegalDocDB.org_id.in_(org_ids))
        return query

    def _apply_sort(self, query, sort_col=None, sort_order: str = None, default_sort=None):
        if sort_col is not None:
            return query.order_by(asc(sort_col) if sort_order == "asc" else desc(sort_col))
        if default_sort is not None:
            return query.order_by(default_sort)
        return query

    def search_legal_docs(
        self,
        *,
        word: str = None,
        search_field: str = None,
        from_date: date = None,
        to_date: date = None,
        type_ids: List[int] = None,
        limits: int = 20,
        sort_col=None,
        sort_order: str = None,
        status: int = 0,
        org: str = None,
    ) -> List[Tuple[LegalDocDB, Optional[str]]]:  # "id" | "name" | "summary"
        query = self.db.query(LegalDocDB, LegalOrgDB.name).outerjoin(LegalOrgDB, LegalDocDB.org_id == LegalOrgDB.id)

        # Search logic
        if word and search_field:
            if search_field == "id":
                query = query.filter(LegalDocDB.id.like(f"%{word}%"))
            elif search_field in ("name", "summary", "org"):
                query = query.filter(text(f"to_tsvector('simple', legal_docs.{search_field}) " "@@ plainto_tsquery('simple', :word)")).params(word=word)
            else:
                raise ValueError(f"Unsupported search_field: {search_field}")

        # Common filters
        query = self._apply_common_filters(query, from_date, to_date, type_ids, status, org)

        # Sort
        default_sort = LegalDocDB.id if search_field == "id" else None
        query = self._apply_sort(query, sort_col, sort_order, default_sort)

        return query.limit(limits).all()


def get_legal_repo(db: Session = Depends(get_postgres_db)):
    return LegalDocRepository(db)
