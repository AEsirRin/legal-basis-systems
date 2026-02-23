from repositories.legal_vector_graph import LegalDocVectorRepository, LegalDocGraphRepository
from repositories.legal_repository import LegalDocRepository
from services.embedding_service import EmmbeddingService
from services.reranker_model import RerankerModel
from services.reranking_service import RerankingService

class AppState:
    def __init__(self):
        # Repository
        self.legal_repo = LegalDocRepository

        # Services
        self.vector_repo = LegalDocVectorRepository()
        self.graph_repo = LegalDocGraphRepository()
        self.embedding_service = EmmbeddingService()
        self.reranker_model = RerankerModel()

        self.reranking_service = RerankingService(self.reranker_model)

        # self.legal_service = LegalService(
        #     vector_repo=self.vector_repo,
        #     graph_repo=self.graph_repo,
        #     embedding_service=self.embedding_service,
        #     reranking_service=self.reranking_service,
        # )

        # self.recommened_service = RecommenedServices(
        #     vector_repo=self.vector_repo,
        #     graph_repo=self.graph_repo,
        #     embedding_service=self.embedding_service,
        #     reranking_service=self.reranking_service,
        # )

state = AppState()
