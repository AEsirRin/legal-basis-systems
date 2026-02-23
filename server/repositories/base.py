from sqlalchemy.orm import Session
from typing import Generic, TypeVar, Type, Any, List, Dict
from sqlalchemy.exc import SQLAlchemyError

ModelType = TypeVar("ModelType")


class BaseRepository(Generic[ModelType]):
    def __init__(self, db: Session, model: Type[ModelType]):
        self.db = db
        self.model = model

    def get(self, uid: Any) -> ModelType:
        return self.db.query(self.model).filter(self.model.uid == uid).first()

    # Lấy tất cả record, hỗ trợ pagination
    def list_all(self, skip: int = 0, limit: int = 100) -> List[ModelType]:
        return self.db.query(self.model).offset(skip).limit(limit).all()

    # Lọc theo các điều kiện truyền vào (filter_dict = {"field": value})
    def filter_by(self, filter_dict: Dict[str, Any], first: bool = False):
        query = self.db.query(self.model)

        for field, value in filter_dict.items():
            col = getattr(self.model, field)

            if value is None:
                query = query.filter(col.is_(None))
            elif isinstance(value, (list, tuple, set)):
                query = query.filter(col.in_(value))
            else:
                query = query.filter(col == value)

        return query.first() if first else query.all()

    # Tạo một record mới
    def create(self, obj_in: Dict[str, Any]) -> ModelType:
        obj = self.model(**obj_in)
        self.db.add(obj)
        self.db.commit()
        self.db.refresh(obj)
        return obj

    # Cập nhật một record
    def update(self, db_obj: ModelType, obj_in: Dict[str, Any]) -> ModelType:
        for field, value in obj_in.items():
            setattr(db_obj, field, value)
        self.db.commit()
        self.db.refresh(db_obj)
        return db_obj

    # Xóa một record
    def delete(self, db_obj: ModelType) -> bool:
        try:
            self.db.delete(db_obj)
            self.db.commit()
            return True
        except SQLAlchemyError as e:
            self.db.rollback()
            print(f"Error deleting object: {e}")
            return False
