from core.db import Base
from sqlalchemy import Column, Integer, String, Boolean, Identity, ForeignKey
from sqlalchemy.sql import func
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import declarative_base, relationship


class LegalOrgDB(Base):
    __tablename__ = "legal_org"

    # PK
    id = Column(Integer, Identity(start=1), primary_key=True, index=True)
    code = Column("code", String, nullable=True)
    # Tên hiển thị
    name = Column(String(255), nullable=False)
    # Dùng để sort / boost search
    priority = Column(Integer, default=0, nullable=False)
    # Bật / tắt org
    is_active = Column(Boolean, default=True, nullable=False)

    def to_dict(self, include_aliases=True):
        data = {
            "id": self.id,
            "name": self.name,
            "priority": self.priority,
            "is_active": self.is_active,
        }
        if include_aliases:
            data["aliases"] = [alias.to_dict() for alias in self.aliases]
        return data

    aliases = relationship("LegalOrgAliasDB", back_populates="org", cascade="all, delete-orphan")


class LegalOrgAliasDB(Base):
    __tablename__ = "legal_org_alias"

    id = Column(Integer, primary_key=True, autoincrement=True)
    org_id = Column(Integer, ForeignKey("legal_org.id", ondelete="CASCADE"), nullable=False)
    alias = Column(String(256), nullable=False)  # Tên con người đọc được
    alias_norm = Column(String(256), nullable=False)  # Normalize để máy match
    is_active = Column(Boolean, nullable=False, default=True)

    org = relationship("LegalOrgDB", back_populates="aliases")

    def to_dict(self):
        return {
            "id": self.id,
            "org_id": self.org_id,
            "alias": self.alias,
            "alias_norm": self.alias_norm,
            "is_active": self.is_active,
        }


class LegalOrgCreate(BaseModel):
    name: str
    priority: int = 0

    model_config = {"from_attributes": True}


class LegalOrgUpdate(BaseModel):
    id: int
    name: str = None
    priority: int = None
    is_active: bool = None

    model_config = {"from_attributes": True}


class LegalOrgSchema(BaseModel):
    id: int
    name: str
    code: str
    priority: int
    is_active: bool

    model_config = {"from_attributes": True}


class LegalOrgAliasCreate(BaseModel):
    org_id: int
    alias: str

    model_config = {"from_attributes": True}


class LegalOrgAliasUpdate(BaseModel):
    id: int
    alias: str | None = None
    is_active: bool | None = True

    model_config = {"from_attributes": True}


class LegalOrgAliasSchema(BaseModel):
    id: int
    org_id: int
    alias: str
    alias_norm: str
    is_active: bool

    model_config = {"from_attributes": True}
