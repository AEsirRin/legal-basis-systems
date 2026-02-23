import os, re, json, uuid, time
from pathlib import Path
from typing import List, Dict
import numpy as np
import torch
from transformers import AutoTokenizer, AutoModel
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct
from dotenv import load_dotenv
from tqdm import tqdm
from qdrant_client.http.models import Filter
from qdrant_client.models import PayloadSchemaType

# =============== CONFIG ===============

CURRENT_DIR = Path(__file__).resolve().parent
CACHE_DIR = CURRENT_DIR / "hf_models"
os.environ.setdefault("TRANSFORMERS_CACHE", str(CACHE_DIR))

DATASET_DIR = CURRENT_DIR.parent / "dataset"
EMBEDDING_MODEL_NAME = "AITeamVN/Vietnamese_Embedding"

ENCODE_BATCH_SIZE = 128
UPSERT_BATCH_SIZE = 100
MAX_LENGTH = 512
TITLE_WEIGHT = 2.0

ENV_COLLECTION = "COLLECTION_NAME"

RETRY_UPSERT = 3
RETRY_SLEEP_BASE = 1.2

load_dotenv()
QDRANT_URL = os.getenv("QDRANT_URL")
QDRANT_API_KEY = os.getenv("QDRANT_API_KEY")
COLLECTION_NAME = os.getenv(ENV_COLLECTION)

# ====== Connect Qdrant ======
qdrant = QdrantClient(
    url=QDRANT_URL,
    api_key=QDRANT_API_KEY,
    timeout=120.0,
    prefer_grpc=False,
)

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


def quick_ping():
    try:
        cols = qdrant.get_collections()
        names = [c.name for c in cols.collections]
        print(f"[Qdrant] Connected Collections: {names}")
    except Exception as e:
        raise SystemExit(f"[Qdrant] Lỗi kết nối: {e}")


# ====== Model & Encode logic ======
def load_model_and_tokenizer():
    print(f"Loading model: {EMBEDDING_MODEL_NAME}")
    tokenizer = AutoTokenizer.from_pretrained(EMBEDDING_MODEL_NAME, cache_dir=os.environ["TRANSFORMERS_CACHE"])
    model = AutoModel.from_pretrained(EMBEDDING_MODEL_NAME, cache_dir=os.environ["TRANSFORMERS_CACHE"])

    use_cuda = torch.cuda.is_available()
    device = torch.device("cuda" if use_cuda else "cpu")
    model.to(device).eval()
    print("Device:", device)
    return tokenizer, model, device


def _clean(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"[#*_`]", "", text)
    return text


def _clean(txt: str) -> str:
    if not txt:
        return ""
    # Remove special character
    txt = re.sub("\xad|\u200b|\ufeff", "", txt)
    # Normalize vietnamese accents
    txt = re.sub(r"òa", "oà", txt)
    txt = re.sub(r"óa", "oá", txt)
    txt = re.sub(r"ỏa", "oả", txt)
    txt = re.sub(r"õa", "oã", txt)
    txt = re.sub(r"ọa", "oạ", txt)
    txt = re.sub(r"òe", "oè", txt)
    txt = re.sub(r"óe", "oé", txt)
    txt = re.sub(r"ỏe", "oẻ", txt)
    txt = re.sub(r"õe", "oẽ", txt)
    txt = re.sub(r"ọe", "oẹ", txt)
    txt = re.sub(r"ùy", "uỳ", txt)
    txt = re.sub(r"úy", "uý", txt)
    txt = re.sub(r"ủy", "uỷ", txt)
    txt = re.sub(r"ũy", "uỹ", txt)
    txt = re.sub(r"ụy", "uỵ", txt)
    txt = re.sub(r"Ủy", "Uỷ", txt)
    txt = re.sub(r"ỦY", "UỶ", txt)

    txt = re.sub(r"”", '"', txt)

    # Remove multi-space
    txt = re.sub(" +", " ", txt)
    return txt.strip()


@torch.inference_mode()
def _encode_batch(tokenizer, model, device, texts: List[str], max_length: int = MAX_LENGTH) -> np.ndarray:
    if not texts:
        return np.zeros((0, model.config.hidden_size), dtype=np.float32)

    out_vecs = []
    is_cuda = device.type == "cuda"

    for i in range(0, len(texts), ENCODE_BATCH_SIZE):
        chunk = texts[i : i + ENCODE_BATCH_SIZE]
        proc = [t if (t and t.strip()) else "empty" for t in chunk]

        inputs = tokenizer(proc, padding=True, truncation=True, max_length=max_length, return_tensors="pt").to(device)

        with torch.autocast(device_type=device.type, enabled=is_cuda):
            outputs = model(**inputs)
            tok_emb = outputs[0]
            mask = inputs["attention_mask"].unsqueeze(-1).expand_as(tok_emb).float()
            sent = (tok_emb * mask).sum(1) / torch.clamp(mask.sum(1), min=1e-9)
            sent = torch.nn.functional.normalize(sent, p=2, dim=1)
            out_vecs.append(sent.detach().float().cpu().numpy())

    return np.concatenate(out_vecs, axis=0).astype(np.float32)


def normalize_np(x):
    x = x.astype(np.float32)
    norms = np.linalg.norm(x, axis=1, keepdims=True)
    norms = np.clip(norms, 1e-9, None)
    return x / norms


def encode_with_name_boost(tokenizer, model, device, main_texts, names, alpha=0.8, max_length=512):
    """
    main_texts: list[str] - văn bản đầy đủ
    names: list[str] - tên tương ứng (same length)
    alpha: float - trọng số dành cho name embedding
    """
    assert len(main_texts) == len(names)
    emb_full = _encode_batch(tokenizer, model, device, main_texts, max_length=max_length)  # (N,D)
    emb_name = _encode_batch(tokenizer, model, device, names, max_length=max_length)  # (N,D)

    # normalize trước khi kết hợp
    emb_full = normalize_np(emb_full)
    emb_name = normalize_np(emb_name)

    combined = alpha * emb_name + (1.0 - alpha) * emb_full
    combined = normalize_np(combined)
    return combined


def _vector_size(tokenizer, model, device) -> int:
    return _encode_batch(tokenizer, model, device, ["probe"]).shape[1]


def ensure_collection_cloud(collection_name: str, dim: int):
    try:
        info = qdrant.get_collection(collection_name)
        if info.config.params.vectors.size != dim:
            print(f"[WARN] Collection '{collection_name}' sai dimension ({info.config.params.vectors.size} != {dim}).")
        else:
            print(f"[Qdrant] Collection '{collection_name}' OK.")
            return
    except Exception:
        print(f"[Qdrant] Creating '{collection_name}'...")

    qdrant.recreate_collection(
        collection_name=collection_name,
        vectors_config=VectorParams(size=dim, distance=Distance.COSINE),
    )


def _combine(title_vec, content_vecs, w):
    v = (title_vec[None, :] * w + content_vecs) / (w + 1.0)
    norms = np.linalg.norm(v, axis=1, keepdims=True)
    norms[norms == 0.0] = 1.0
    return (v / norms).astype(np.float32)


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


# ====== CORE LOGIC: Build Points from 1 Item ======
def build_points_from_item(tokenizer, model, device, item: Dict) -> List[PointStruct]:
    """
    Xử lý cấu trúc JSON pháp luật đặc thù.
    Bỏ qua: file_name, relations, ocr_info, ner_info.
    Tập trung vào: main_legal và legal.
    """

    # 1. Lấy thông tin chính (main_legal)
    main_legal = item.get("main_legal", {})
    if not main_legal:
        return []

    if not verify_legal_record(main_legal):
        return []

    # Lấy thông tin văn bản tham chiếu (legal)
    # legal_refs = item.get("legal", [])

    # 2. Xây dựng văn bản để Embedding (Synthetic Content)
    # a. Thông tin văn bản chính
    main_text = f"{main_legal.get("TYPE", "")} số {main_legal.get("ID", "")} ngày {main_legal.get('DATE', '')} của {main_legal.get('ORG', '')} {main_legal.get('NAME', '')} "

    # Làm sạch text
    full_text_to_embed = _clean(main_text)

    # 3. Tạo Vector
    vec = encode_with_name_boost(tokenizer, model, device, [full_text_to_embed], [main_legal.get("NAME", "")])[0]

    # 4. Chuẩn bị Payload (Dữ liệu lưu trữ trên Qdrant)
    payload = {
        "doc_uid": main_legal.get("uid"),
        "doc_id": main_legal.get("ID"),
        "doc_type": main_legal.get("TYPE"),
        "doc_date": main_legal.get("DATE"),
        "doc_org": main_legal.get("ORG"),
        "doc_name": main_legal.get("NAME"),
    }

    # 5. Tạo PointStruct
    # ID của Point trong Qdrant bắt buộc phải là UUID
    point_id = str(uuid.uuid4())

    return [PointStruct(id=point_id, vector=vec.tolist(), payload=payload)]


def build_point_ref_legal(tokenizer, model, device, item: Dict):
    legals = item.get("legal", [])
    if not legals:
        return []

    points = []
    for legal in legals:
        if not verify_legal_record(legal):
            continue

        main_text = f"{legal.get("TYPE", "")} số {legal.get("ID", "")} ngày {legal.get('DATE', '')} của {legal.get('ORG', '')} {legal.get('NAME', '')}"
        full_text_to_embed = _clean(main_text)
        vec = encode_with_name_boost(tokenizer, model, device, [full_text_to_embed], [legal.get("NAME", "")])[0]
        payload = {
            "doc_uid": legal.get("uid"),
            "doc_id": legal.get("ID"),
            "doc_type": legal.get("TYPE"),
            "doc_date": legal.get("DATE"),
            "doc_org": legal.get("ORG"),
            "doc_name": legal.get("NAME"),
        }
        point_id = str(legal.get("uid"))
        points.append(PointStruct(id=point_id, vector=vec.tolist(), payload=payload))

    return points


# ====== CORE LOGIC: Build Points from 1 Item ======
def build_points_from_main_legal(tokenizer, model, device, item: Dict) -> List[PointStruct]:
    """
    Xử lý cấu trúc JSON pháp luật đặc thù.
    Bỏ qua: file_name, relations, ocr_info, ner_info.
    Tập trung vào: main_legal và legal.
    """

    # 1. Lấy thông tin chính (main_legal)
    main_legal = item.get("main_legal", {})
    if not main_legal or not verify_legal_record(main_legal):
        return []

    # 2. Xây dựng văn bản để Embedding (Synthetic Content)
    # a. Thông tin văn bản chính
    main_text = f"{main_legal.get("TYPE", "")} số {main_legal.get("ID", "")} ngày {main_legal.get('DATE', '')} của {main_legal.get('ORG', '')} {main_legal.get('NAME', '')} "

    # Làm sạch text
    full_text_to_embed = _clean(main_text)

    # 3. Tạo Vector
    vec = encode_with_name_boost(tokenizer, model, device, [full_text_to_embed], [main_legal.get("NAME", "")])[0]

    # 4. Chuẩn bị Payload (Dữ liệu lưu trữ trên Qdrant)
    payload = {
        "doc_uid": main_legal.get("uid"),
        "doc_id": main_legal.get("ID"),
        "doc_type": main_legal.get("TYPE"),
        "doc_date": main_legal.get("DATE"),
        "doc_org": main_legal.get("ORG"),
        "doc_name": main_legal.get("NAME"),
    }

    # 5. Tạo PointStruct
    # ID của Point trong Qdrant bắt buộc phải là UUID
    point_id = str(main_legal.get("uid"))

    return [PointStruct(id=point_id, vector=vec.tolist(), payload=payload)]


def extracte_legal_record(tokenizer, model, device, item: Dict) -> List[PointStruct]:
    """
    Nếu item hợp lệ:
    - kiểm tra Qdrant xem đã có point với doc_uid/doc_id chưa
    - nếu có: lấy point.id và merge payload (không ghi đè trường đã có trong Qdrant nếu item thiếu)
    - nếu chưa: tạo uuid mới và dùng payload từ item
    Trả về list có 1 PointStruct sẵn sàng upsert.
    """
    if not item or not verify_legal_record(item):
        return []

    # Lấy các trường cơ bản từ item (có thể rỗng)
    doc_uid = item.get("uid")
    doc_id = item.get("ID")
    type_ = item.get("TYPE", "")
    position = item.get("POSITION", "")
    org = item.get("ORG", "")
    name = item.get("NAME", "")
    date = item.get("DATE", "")

    # Tìm trong Qdrant: ưu tiên tìm theo doc_uid, nếu không có thử doc_id
    existing_point = None
    try:
        selector_value = None
        if doc_uid:
            selector_value = doc_uid
        elif doc_id:
            selector_value = doc_id

        if selector_value is not None:
            # dùng scroll với filter như project của bạn (limit 1)
            points, _ = qdrant.scroll(
                collection_name=COLLECTION_NAME,
                scroll_filter={"must": [{"key": "doc_uid", "match": {"value": selector_value}}]},
                limit=1,
                with_payload=True,
                with_vectors=False,
            )
            if not points and doc_id and doc_id != doc_uid:
                # nếu không tìm theo doc_uid thì thử tìm theo doc_id
                points, _ = qdrant.scroll(
                    collection_name=COLLECTION_NAME,
                    scroll_filter={"must": [{"key": "doc_id", "match": {"value": doc_id}}]},
                    limit=1,
                    with_payload=True,
                    with_vectors=False,
                )

            if points:
                existing_point = points[0]
    except Exception as e:
        # không dừng flow nếu Qdrant lỗi đọc; coi như không có -> sẽ tạo mới
        print(f"[extracte_legal_record] qdrant lookup error: {e}")
        existing_point = None

    # Nếu có existing payload, merge: chỉ bổ sung vào item những trường thiếu
    if existing_point:
        existing_payload = existing_point.payload or {}

        # Các key có thể ở dạng cũ (TYPE) hoặc dạng doc_*; kiểm tra cả hai
        def get_payload_val(payload, *keys):
            for k in keys:
                v = payload.get(k)
                if v:
                    return v
            return None

        # Bổ sung vào item nếu item thiếu
        if not item.get("TYPE") and get_payload_val(existing_payload, "doc_type", "TYPE"):
            item["TYPE"] = get_payload_val(existing_payload, "doc_type", "TYPE")
        if not item.get("POSITION") and get_payload_val(existing_payload, "POSITION"):
            item["POSITION"] = existing_payload.get("POSITION")
        if not item.get("ORG") and get_payload_val(existing_payload, "doc_org", "ORG"):
            item["ORG"] = get_payload_val(existing_payload, "doc_org", "ORG")
        if not item.get("NAME") and get_payload_val(existing_payload, "doc_name", "NAME"):
            item["NAME"] = get_payload_val(existing_payload, "doc_name", "NAME")
        if not item.get("DATE") and get_payload_val(existing_payload, "doc_date", "DATE"):
            item["DATE"] = get_payload_val(existing_payload, "doc_date", "DATE")

    # Xây dựng main_text từ item (đã được merge)
    main_text = f"{item.get('TYPE', '')} số {item.get('ID', '')} ngày {item.get('DATE', '')} " f"của {item.get('ORG', '')} {item.get('NAME', '')}"
    full_text_to_embed = _clean(main_text)
    vec = encode_with_name_boost(tokenizer, model, device, [full_text_to_embed], [item.get("NAME", "")])[0]

    # Chuẩn payload chuẩn (dùng key doc_*)
    payload = {
        "doc_uid": item.get("uid"),
        "doc_id": item.get("ID"),
        "doc_type": item.get("TYPE"),
        "doc_date": item.get("DATE"),
        "doc_org": item.get("ORG"),
        "doc_name": item.get("NAME"),
    }

    # point_id: nếu có existing lấy id đó (để upsert sẽ ghi đè/merge theo hành vi upsert),
    # nếu không có thì tạo uuid mới
    if existing_point:
        point_id = existing_point.id
    else:
        point_id = str(uuid.uuid4())

    return [PointStruct(id=point_id, vector=vec.tolist(), payload=payload)]


def upsert_batches(points: List[PointStruct], desc="Upserting"):
    if not points:
        return
    for i in tqdm(range(0, len(points), UPSERT_BATCH_SIZE), desc=desc, leave=False):
        batch = points[i : i + UPSERT_BATCH_SIZE]
        for attempt in range(1, RETRY_UPSERT + 1):
            try:
                qdrant.upsert(collection_name=COLLECTION_NAME, points=batch, wait=True)
                break
            except Exception as e:
                if attempt == RETRY_UPSERT:
                    print(f"Failed batch: {e}")
                time.sleep(RETRY_SLEEP_BASE * attempt)


def main():
    quick_ping()
    tokenizer, model, device = load_model_and_tokenizer()
    dim = _vector_size(tokenizer, model, device)
    ensure_collection_cloud(COLLECTION_NAME, dim)

    # 2. Tìm tất cả file JSON trong thư mục dataset
    print(f"Đang quét file trong: {DATASET_DIR}")
    json_files = list(DATASET_DIR.glob("**/*.json"))

    if not json_files:
        print(f"[WARN] Không tìm thấy file .json nào trong {DATASET_DIR}")
        return

    print(f"--> Tìm thấy {len(json_files)} file JSON. Bắt đầu xử lý...")

    total_vectors = 0
    all_points_buffer = []

    # 3. Lặp qua từng file tìm được
    # Dùng tqdm để hiện thanh tiến trình tổng số file
    for json_file_path in tqdm(json_files, desc="Processing Files"):
        try:
            with open(json_file_path, "r", encoding="utf-8") as f:
                raw_data = json.load(f)
        except Exception as e:
            print(f"\n[ERROR] Lỗi đọc file {json_file_path.name}: {e}")
            continue

        # Chuẩn hóa dữ liệu thành List
        if isinstance(raw_data, dict):
            items = [raw_data]
        elif isinstance(raw_data, list):
            items = raw_data
        else:
            print(f"\n[SKIP] Format không hợp lệ ở file {json_file_path.name}")
            continue

        # Xử lý từng item trong file này
        for item in items:
            points_main = extracte_legal_record(tokenizer, model, device, item.get("main_legal", ""))
            points_ref = []
            for legal in item.get("legal", []):
                points_ref = extracte_legal_record(tokenizer, model, device, legal)
                all_points_buffer.extend(points_ref)

            all_points_buffer.extend(points_main + points_ref)

            # Cơ chế Buffer: Đủ batch size thì đẩy lên Qdrant luôn để giải phóng RAM
            if len(all_points_buffer) >= UPSERT_BATCH_SIZE:
                upsert_batches(all_points_buffer, desc=f"Syncing {json_file_path.name}")
                total_vectors += len(all_points_buffer)
                all_points_buffer = []  # Clear buffer

    # 4. Upsert phần còn dư cuối cùng (nếu có)
    if all_points_buffer:
        upsert_batches(all_points_buffer, desc="Final Sync")
        total_vectors += len(all_points_buffer)

    print(f"\n Hoàn tất toàn bộ! Đã insert tổng cộng {total_vectors} vectors vào collection '{COLLECTION_NAME}'.")


def clear_all_points(collection_name: str):
    """
    Xóa toàn bộ points trong collection nhưng KHÔNG xoá collection.
    """
    try:
        qdrant.delete(collection_name=collection_name, points_selector=Filter(must=[]))  # ← phải dùng Filter(), không được dùng dict
        print(f"[Qdrant] Đã xóa toàn bộ points trong collection '{collection_name}'.")
    except Exception as e:
        print(f"[ERROR] Không thể xóa points: {e}")


if __name__ == "__main__":
    # main()
    clear_all_points(COLLECTION_NAME)
    # qdrant.create_payload_index(
    #     collection_name=COLLECTION_NAME,
    #     field_name="uid",
    #     field_schema=PayloadSchemaType.KEYWORD,  # dùng field_schema
    # )
    # qdrant.create_payload_index(
    #     collection_name=COLLECTION_NAME,
    #     field_name="id",
    #     field_schema=PayloadSchemaType.KEYWORD,  # dùng field_schema
    # )
#
