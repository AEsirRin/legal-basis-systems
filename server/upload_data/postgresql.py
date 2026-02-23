import os
import json
import psycopg2
from pathlib import Path
from dotenv import load_dotenv
from tqdm import tqdm
import datetime
import uuid
import re
from datetime import datetime, time

# =============== CONFIG ===============
load_dotenv()

# Lấy Connection String
DATABASE_URL = os.getenv("DATABASE_URL")
CURRENT_DIR = Path(__file__).resolve().parent
DATASET_DIR = CURRENT_DIR.parent / "dataset"
# =====================================
LEGAL_UID_PATTERN = re.compile(
    r"^("
    r"\d{1,5}(?:/[A-ZÀ-Ỹ0-9\-]+)+(?:-\d{8})?"  # VD: 36/2025/QĐ-UBND-01082025, 378/QĐ-ĐHVH
    r"|\d{1,5}-[A-ZÀ-Ỹ]+(?:/[A-ZÀ-Ỹ0-9]+)*(?:-\d{8})?"
    r"|[A-ZÀ-Ỹ]+-\d{8}(?:-\d{8})?"  # VD: LUAT-23062014-23062014
    r")$",
    re.IGNORECASE,
)
LEGAL_ID_PATTERN = re.compile(
    r"^("
    r"\d{1,5}(?:/[A-ZÀ-Ỹ0-9\-]+)+"  # VD: 36/2025/QĐ-UBND-01082025, 378/QĐ-ĐHVH
    r"|[A-ZÀ-Ỹ]+-\d{8}"  # VD: LUAT-23062014-23062014
    r"|\d{1,5}-[A-ZÀ-Ỹ]+(?:/[A-ZÀ-Ỹ0-9]+)*"
    r")$",
    re.IGNORECASE,
)


def get_db_connection():
    try:
        conn = psycopg2.connect(DATABASE_URL)
        return conn
    except Exception as e:
        print(f"[Error] Không thể kết nối Postgres: {e}")
        return None


def init_db(conn):
    """Tạo bảng đơn giản chỉ chứa ID và FullText"""
    with conn.cursor() as cur:
        # Tạo bảng
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS legal_docs (
                uid varchar(64) PRIMARY KEY,
                id varchar(56),
                type varchar(56),
                position varchar(56),   
                org varchar(256),
                name varchar(1024),
                doc_date DATE,
                content TEXT,
                summary TEXT
            );
        """
        )

        # Index cho tìm kiếm nhanh
        cur.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_full_text 
            ON legal_docs USING GIN (to_tsvector('simple', content));
        """
        )

    conn.commit()
    print("[Postgres] Database initialized (ID & FullText only) ✔")


def generate_full_text(item):
    """
    Vẫn gom thông tin từ các trường chi tiết để tạo thành
    một đoạn văn bản hoàn chỉnh phục vụ tìm kiếm.
    """
    main_legal = item.get("main_legal", {})
    legal_refs = item.get("legal", [])

    # 1. Gom thông tin văn bản chính
    parts = [
        main_legal.get("TYPE", ""),
        main_legal.get("ID", ""),
        main_legal.get("ORG", ""),
        main_legal.get("NAME", ""),
    ]
    main_text = " ".join([s for s in parts if s])

    # 2. Gom thông tin văn bản liên quan
    ref_texts = []
    for ref in legal_refs:
        r_str = f"{ref.get('TYPE', '')} {ref.get('ID', '')} {ref.get('NAME', '')}"
        ref_texts.append(r_str)

    full_text = main_text
    if ref_texts:
        full_text += ". Các văn bản liên quan: " + "; ".join(ref_texts)

    return full_text


def is_uuid_like(uid):
    """Kiểm tra xem chuỗi có phải dạng UUID hay không"""
    try:
        uuid_obj = uuid.UUID(uid)
        return True
    except (ValueError, TypeError):
        return False


def verify_legal_record(record):
    """
    Kiểm tra tính hợp lệ của bản ghi legal trước khi upsert.
    Trả về True nếu hợp lệ, False nếu không.
    """

    # Nếu UID là UUID, loại
    uid = record.get("uid")
    if uid and is_uuid_like(uid):
        return False
    if not LEGAL_UID_PATTERN.match(uid):
        return False

    # Kiểm tra ID không rỗng
    doc_id = record.get("ID")
    if not doc_id or not LEGAL_ID_PATTERN.match(doc_id):
        return False

    # Kiểm tra NAME không rỗng
    if not record.get("NAME"):
        return False

    # Kiểm tra type
    if not record.get("TYPE"):
        return False

    # # Kiểm tra DATE đúng định dạng dd/MM/YYYY
    # date_str = record.get("DATE", "")
    # try:
    #     datetime.strptime(date_str, "%d/%m/%Y")
    # except ValueError:
    #     return False

    return True


# def upsert_legal_record(cur, record, upsert_query, check_exist_query=None):
#     """Upsert một bản ghi legal vào DB"""

#     if not verify_legal_record(record):
#         return 0

#     doc_uid = record.get("uid")
#     doc_id = record.get("ID")
#     type = record.get("TYPE", "")
#     position = record.get("POSITION", "")
#     org = record.get("ORG", "")
#     name = record.get("NAME", "")
#     date = record.get("DATE", "")
#     full_text = generate_full_text(record)

#     # Nếu uid = id và cung cấp query kiểm tra tồn tại
#     if doc_uid == doc_id and check_exist_query:
#         cur.execute(check_exist_query, (doc_id,))
#         existing = cur.fetchone()
#         if existing:
#             # Giả sử existing trả về dict hoặc tuple theo thứ tự (uid, id, type, date, position, org, name, full_text)
#             # Cập nhật các trường rỗng
#             updated_fields = {}
#             if not existing[2] and type:
#                 updated_fields["type"] = type
#             if not existing[3] and date:
#                 updated_fields["date"] = date
#             if not existing[4] and position:
#                 updated_fields["position"] = position
#             if not existing[5] and org:
#                 updated_fields["org"] = org
#             if not existing[6] and name:
#                 updated_fields["name"] = name
#             if not existing[7] and full_text:
#                 updated_fields["content"] = full_text

#             update_query = """
#             UPDATE legal_docs
#             SET type=%s, date=%s, position=%s, org=%s, name=%s, content=%s
#             WHERE id=%s
#             """
#             if updated_fields:
#                 set_clause = ", ".join([f"{k} = %s" for k in updated_fields.keys()])
#                 values = list(updated_fields.values())
#                 values.append(doc_uid)  # để WHERE doc_id = %s
#                 update_query = f"UPDATE legal_docs SET {set_clause} WHERE uid = %s"
#                 cur.execute(update_query, values)
#             return 1  # coi như đã cập nhật

#     cur.execute(upsert_query, (doc_uid, doc_id, type, date, position, org, name, full_text))
#     return 1

ID_PATTERN = re.compile(r"[A-ZÀ-Ỹ]+-\d{8}")


def normalize_date(date):
    if not date:
        return None

    # Regex tổng hợp: \s* = có hoặc không có khoảng trắng
    match = re.match(r"ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})", date.replace(" ", ""))
    if match:
        day, month, year = match.groups()
        return f"{int(day):02d}/{int(month):02d}/{year}"

    # Kiểm tra dạng "ngày dd/mm/yyyy" hoặc "dd/mm/yyyy"
    match2 = re.match(r"(?:ngày\s*)?(\d{1,2})/(\d{1,2})/(\d{4})", date)
    if match2:
        day, month, year = match2.groups()
        return f"{int(day):02d}/{int(month):02d}/{year}"

    # Không parse được
    return None


def generate_uid(record):
    parts = []
    id = record.get("ID")
    date = record.get("DATE")
    if id:
        parts.append(id)
    if date:
        try:
            date = normalize_date(date)
            if date:
                d = datetime.strptime(date, "%d/%m/%Y").date()
                date_code = d.strftime("%d%m%Y")
                parts.append(date_code)
        except:  # noqa: E722
            print("Lỗi khi trích date")

    if parts:
        return "-".join(parts)

    return str(uuid.uuid4())


def upsert_legal_record_advanced(cur, record, table_name="legal_docs"):
    if not verify_legal_record(record):
        return 0
    """
    Upsert bản ghi legal với cơ chế:
    1. Thiếu ID (ID placeholder) → kiểm tra TYPE+DATE, merge dữ liệu, tạo UID mới.
    2. Thiếu DATE (uid = id) → kiểm tra ID, merge dữ liệu, tạo UID mới, xóa bản cũ.
    """
    # Xác định trạng thái bản ghi
    doc_id = record.get("ID")
    doc_uid = record.get("uid")
    doc_type = record.get("TYPE", "")
    date = record.get("DATE", "")
    position = record.get("POSITION", "")
    org = record.get("ORG", "")
    name = record.get("NAME", "")
    full_text = generate_full_text(record)

    if date:
        date = datetime.strptime(date, "%d/%m/%Y").date()

    # 1. Trường hợp thiếu ID
    is_missing_id = not doc_id or not ID_PATTERN.match(doc_id)
    # 2. Trường hợp thiếu DATE
    is_missing_date = doc_uid == doc_id

    # Bản ghi trong DB khớp để merge
    existing = None

    if is_missing_id:
        # Tìm bản ghi cùng TYPE + DATE
        cur.execute(f"SELECT * FROM {table_name} WHERE type=%s AND doc_date=%s", (doc_type, date))
        existing = cur.fetchone()
        if existing:
            updated_fields = {}

            # Merge dữ liệu: trao đổi các key rỗng giữa 2 bản ghi
            existing_map = {"uid": existing[0], "id": existing[1], "type": existing[2], "position": existing[3], "org": existing[4], "name": existing[5], "doc_date": existing[6], "content": existing[7]}
            new_data_map = {"type": doc_type, "doc_date": date, "position": position, "org": org, "name": name}
            fields_to_check = ["position", "org", "name"]
            for field in fields_to_check:
                new_value = new_data_map.get(field)
                existing_value = existing_map.get(field)
                new_str = str(new_value) if new_value is not None else ""
                existing_str = str(existing_value) if existing_value is not None else ""

                # Prioritize non-empty, longer string
                if len(new_str) > len(existing_str):
                    if new_value != existing_value:
                        updated_fields[field] = new_value
                elif len(new_str) < len(existing_str):
                    pass
                elif new_str and new_str != existing_str:
                    pass
                elif not existing_str and new_str:
                    updated_fields[field] = new_value

            # Tạo UID mới cho bản ghi hiện tại
            new_uid = generate_uid(record)
            locals()["doc_uid"] = new_uid
            updated_fields["uid"] = new_uid
            updated_fields["id"] = record["ID"]  # giữ nguyên ID cũ
            # Update DB bản ghi cũ
            set_clause = ", ".join([f"{k}=%s" for k in updated_fields.keys()])
            values = list(updated_fields.values()) + [existing_map["uid"]]
            cur.execute(f"UPDATE {table_name} SET {set_clause} WHERE uid=%s", values)
            return 1

    elif is_missing_date:
        # Tìm bản ghi theo ID
        cur.execute(f"SELECT * FROM {table_name} WHERE id=%s", (doc_id,))
        existing = cur.fetchone()
        if existing:
            # Merge dữ liệu
            updated_fields = {}
            existing_map = {"uid": existing[0], "id": existing[1], "type": existing[2], "position": existing[3], "org": existing[4], "name": existing[5], "doc_date": existing[6], "content": existing[7]}
            new_data_map = {"type": doc_type, "doc_date": date, "position": position, "org": org, "name": name}
            fields_to_check = ["position", "org", "name"]
            for field in fields_to_check:
                new_value = new_data_map.get(field)
                existing_value = existing_map.get(field)
                new_str = str(new_value) if new_value is not None else ""
                existing_str = str(existing_value) if existing_value is not None else ""

                # Prioritize non-empty, longer string
                if len(new_str) > len(existing_str):
                    if new_value != existing_value:
                        updated_fields[field] = new_value
                elif len(new_str) < len(existing_str):
                    pass
                elif new_str and new_str != existing_str:
                    pass
                elif not existing_str and new_str:
                    updated_fields[field] = new_value
            # Tạo UID mới cho bản ghi hiện tại
            new_uid = generate_uid(record)
            locals()["doc_uid"] = new_uid
            updated_fields["uid"] = new_uid
            # Update DB bản ghi hiện tại
            set_clause = ", ".join([f"{k}=%s" for k in updated_fields.keys()])
            values = list(updated_fields.values()) + [existing_map["uid"]]
            cur.execute(f"UPDATE {table_name} SET {set_clause} WHERE uid=%s", values)
            # Xóa bản ghi cũ có uid=ID
            # cur.execute(f"DELETE FROM {table_name} WHERE uid=%s", (doc_id,))
            return 1

    # Nếu bản ghi bình thường hoặc không trùng → insert
    cur.execute(f"INSERT INTO {table_name} (uid,id,type,doc_date,position,org,name,content) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)", (doc_uid, doc_id, doc_type, date, position, org, name, full_text))
    return 1


def main():
    if not DATABASE_URL:
        print("[Error] Chưa cấu hình DATABASE_URL trong file .env")
        return

    conn = get_db_connection()
    if not conn:
        return

    init_db(conn)

    print(f"Scanning JSON files in: {DATASET_DIR}")
    json_files = list(DATASET_DIR.glob("**/*.json"))

    if not json_files:
        print("[WARN] No JSON files found.")
        conn.close()
        return

    success_count = 0
    error_count = 0

    # Query chỉ Insert/Update 2 trường ID và FULL_TEXT
    upsert_query = """
        INSERT INTO legal_docs (uid, id, type, date, position, org, name, content)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (uid) DO UPDATE SET
            content = EXCLUDED.content;
    """
    check_exist_query = "SELECT uid, id, type, date, position, org, name,content FROM legal_docs WHERE id=%s LIMIT 1"
    for json_path in tqdm(json_files, desc="Importing to Postgres"):
        try:
            with open(json_path, "r", encoding="utf-8") as f:
                data = json.load(f)

            items = data if isinstance(data, list) else [data]

            with conn.cursor() as cur:
                for item in items:
                    success_count += upsert_legal_record_advanced(cur, item.get("main_legal", {}))

                    for ref in item.get("legal", []):
                        success_count += upsert_legal_record_advanced(cur, ref)

            conn.commit()

        except Exception as e:
            error_count += 1
            conn.rollback()
            print(f"\n[Error] File {json_path.name}: {e}")

    conn.close()
    print(f"\n Done! Inserted/Updated {success_count} records (ID & FullText only).")


if __name__ == "__main__":
    main()
