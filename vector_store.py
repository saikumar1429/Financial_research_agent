import chromadb
from chromadb.utils import embedding_functions
from langchain_community.document_loaders import PyPDFium2Loader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
import os
import uuid

# Initialize ChromaDB Local Client
PERSIST_PATH = "./chroma_db"
client = chromadb.PersistentClient(path=PERSIST_PATH)

def get_chroma_collection():
    """Gets or creates the financial documents collection."""
    # Using default model or we can use OpenAI if API key is provided
    embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(model_name="all-MiniLM-L6-v2")
    return client.get_or_create_collection(
        name="financial_reports", 
        embedding_function=embedding_fn
    )

def add_documents_to_rag(file_path: str):
    """Processes a PDF or TXT and adds it to the ChromaDB vector store."""
    if file_path.lower().endswith(".txt"):
        loader = TextLoader(file_path, encoding="utf-8")
    else:
        loader = PyPDFium2Loader(file_path)
        
    docs = loader.load()
    
    text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=100)
    splits = text_splitter.split_documents(docs)
    
    if not splits:
        raise ValueError("No text could be extracted. The document may be empty or an image-based PDF without OCR.")
    
    collection = get_chroma_collection()
    
    # Add to collection
    for split in splits:
        collection.add(
            documents=[split.page_content],
            metadatas=[{"source": file_path, "page": split.metadata.get("page", 0)}],
            ids=[str(uuid.uuid4())]
        )

def query_rag(query: str, n_results: int = 3):
    """Queries the vector database for relevant financial document context."""
    collection = get_chroma_collection()
    results = collection.query(
        query_texts=[query],
        n_results=n_results
    )
    
    # Format findings
    context = []
    if results['documents']:
        for doc in results['documents'][0]:
            context.append(doc)
            
    return "\n---\n".join(context)
