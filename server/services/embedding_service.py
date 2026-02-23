import torch
import time
import threading
import re
from typing import List
from transformers import AutoTokenizer, AutoModel
import numpy as np
import os


class EmmbeddingService:
    def __init__(self):
        self.model_name = "AITeamVN/Vietnamese_Embedding"
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.tokenizer = None
        self.model = None
        self.is_cuda = torch.device("cuda" if torch.cuda.is_available() else "cpu") == "cuda"

        self.last_used = time.time()
        self.unload_after = int(os.getenv("EMBEDDING_EXPIRE", "300"))

        print(f"[EmmbeddingService UNLOAD_AFTER (sec)]: {self.unload_after}")
        threading.Thread(target=self._auto_unload, daemon=True).start()

    def _clean_text(self, text: str) -> str:
        if not text:
            return ""
        text = re.sub(r"\s+", " ", text).strip()
        return re.sub(r"[#*_`]", "", text)

    def _load(self):
        """Lazy loading model để không tốn RAM khi khởi động nếu chưa cần"""
        if not self.model:
            print(f"Loading EmmbeddingService on {self.device}...")
            self.tokenizer = AutoTokenizer.from_pretrained(self.model_name)
            self.model = AutoModel.from_pretrained(self.model_name).to(self.device).eval()
            print("Model loaded.")

    def _unload(self):
        print("Unloading model from memory...")
        self.model = None
        self.tokenizer = None
        torch.cuda.empty_cache()
        print("Model unloaded.")

    def _auto_unload(self):
        while True:
            # model đã bật
            if self.model:
                time_to_wait = self.unload_after - (time.time() - self.last_used)
                if time_to_wait <= 0:
                    self._unload()
                else:
                    sleep_duration = self.unload_after
            else:
                # Cho model ngủ lâu hơn khi đã tắt
                sleep_duration = max(5, self.unload_after / 2)

            # Đặt giới hạn cho thời gian ngủ tối thiểu (ví dụ: 5 giây)
            time.sleep(max(5, sleep_duration))

    def encode(self, text: str) -> List[float]:
        self.last_used = time.time()

        self._load()
        text = self._clean_text(text)
        if not text:
            return [0.0] * 768

        inputs = self.tokenizer([text], padding=True, truncation=True, max_length=512, return_tensors="pt").to(self.device)

        with torch.no_grad():
            outputs = self.model(**inputs)
            token_emb = outputs[0]
            mask = inputs["attention_mask"].unsqueeze(-1).expand(token_emb.size()).float()
            sent_emb = (token_emb * mask).sum(1) / torch.clamp(mask.sum(1), min=1e-9)
            sent_emb = torch.nn.functional.normalize(sent_emb, p=2, dim=1)

        return sent_emb[0].cpu().numpy().tolist()

    def _encode_batch(self, texts: List[str], max_length: int = 512) -> np.ndarray:
        self.last_used = time.time()
        self._load()

        if not texts:
            return np.zeros((0, self.model.config.hidden_size), dtype=np.float32)

        out_vecs = []
        for i in range(0, len(texts), 128):
            chunk = texts[i : i + 128]
            proc = [t if (t and t.strip()) else "empty" for t in chunk]

            inputs = self.tokenizer(proc, padding=True, truncation=True, max_length=max_length, return_tensors="pt").to(self.device)

            with torch.autocast(device_type=self.device.type, enabled=self.is_cuda):
                outputs = self.model(**inputs)
                tok_emb = outputs[0]
                mask = inputs["attention_mask"].unsqueeze(-1).expand_as(tok_emb).float()
                sent = (tok_emb * mask).sum(1) / torch.clamp(mask.sum(1), min=1e-9)
                sent = torch.nn.functional.normalize(sent, p=2, dim=1)
                out_vecs.append(sent.detach().float().cpu().numpy())

        return np.concatenate(out_vecs, axis=0).astype(np.float32)

    def normalize_np(self, x):
        x = x.astype(np.float32)
        norms = np.linalg.norm(x, axis=1, keepdims=True)
        norms = np.clip(norms, 1e-9, None)
        return x / norms

    def encode_with_name_boost(self, main_texts, names, alpha=0.8):
        """
        main_texts: list[str] - văn bản đầy đủ
        names: list[str] - tên tương ứng (same length)
        alpha: float - trọng số dành cho name embedding
        """
        assert len(main_texts) == len(names)
        emb_full = self._encode_batch(main_texts)  # (N,D)
        emb_name = self._encode_batch(names)  # (N,D)

        # normalize trước khi kết hợp
        emb_full = self.normalize_np(emb_full)
        emb_name = self.normalize_np(emb_name)

        combined = alpha * emb_name + (1.0 - alpha) * emb_full
        combined = self.normalize_np(combined)
        return combined
