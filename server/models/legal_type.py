from core.db import Base
from sqlalchemy import Column, Integer, String, Boolean, Identity
from sqlalchemy.sql import func
from pydantic import BaseModel


class LegalTypeDB(Base):
    __tablename__ = "legal_type"

    # PK
    id = Column(Integer, Identity(start=1), primary_key=True, index=True)
    code = Column("code", String, nullable=True)
    # Tên hiển thị
    name = Column(String(255), nullable=False)
    # Dùng để sort / boost search
    priority = Column(Integer, default=0, nullable=False)
    # Bật / tắt type
    is_active = Column(Boolean, default=True, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "code": self.code,
            "priority": self.priority,
            "is_active": self.is_active,
        }


class LegalTypeCreate(BaseModel):
    name: str
    priority: int

    model_config = {"from_attributes": True}


class LegalTypeUpdate(LegalTypeCreate):
    id: int
    is_active: bool = True

    model_config = {"from_attributes": True}


##
# INSERT INTO legal_type (id, name, priority, is_active) VALUES
# (2, 'Công ước', 20, TRUE),
# (3, 'Công văn', 30, TRUE),
# (4, 'Chỉ thị', 40, TRUE),
# (7, 'Hiến pháp', 100, TRUE),
# (8, 'Hiệp định', 20, TRUE),
# (9, 'Hiệp ước', 20, TRUE),
# (10, 'Luật', 80, TRUE),
# (11, 'Nghị định', 70, TRUE),
# (17, 'Quyết định', 60, TRUE),
# (20, 'Thông báo', 25, TRUE),
# (21, 'Thông tư', 50, TRUE),
# (32, 'Thư trao đổi', 20, TRUE),
# (34, 'Kế hoạch', 25, TRUE),
# (35, 'Thông cáo', 15, TRUE),
# (36, 'Báo cáo', 15, TRUE),
# (39, 'Thông báo liên tịch', 20, TRUE),
# (40, 'Tờ trình', 25, TRUE),
# (41, 'Đính chính', 15, TRUE),
#
# #
