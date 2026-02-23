import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification
import time
import threading
from typing import List, Tuple, Dict
import os


class RerankerModel:
    def __init__(self):
        self.model_name = "AITeamVN/Vietnamese_Reranker"
        self.tokenizer = None
        self.model = None
        self.max_length = 512
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

        self.last_used = time.time()
        self.unload_after = int(os.getenv("RERANKING_EXPIRE", "300"))

        print(f"[RerankerModel UNLOAD_AFTER (sec)]: {self.unload_after}")
        threading.Thread(target=self._auto_unload, daemon=True).start()

    def _load(self):
        if not self.model:
            print(f"Loading RerankerModel on {self.device}...")
            self.tokenizer = AutoTokenizer.from_pretrained(self.model_name)
            self.model = AutoModelForSequenceClassification.from_pretrained(self.model_name).to(self.device).eval()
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

    def get_scores(self, query_document_pairs: List[Tuple[str, str]]) -> List[float]:
        self.last_used = time.time()
        self._load()
        if not query_document_pairs:
            return []

        # 1. Mã hóa đầu vào
        inputs = self.tokenizer(query_document_pairs, padding=True, truncation=True, return_tensors="pt", max_length=self.max_length).to(self.device)

        with torch.no_grad():
            scores = self.model(**inputs, return_dict=True).logits.view(-1).float()

        return scores.cpu().tolist()
