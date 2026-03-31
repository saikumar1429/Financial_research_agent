from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional, List
import asyncio
import threading
import uuid
import json
import time
import os
import tempfile

from dotenv import load_dotenv
load_dotenv()

from agents import router_node, planner_node, deep_research_node, analyzer_node, synthesizer_node
from tools import get_live_quote
from vector_store import add_documents_to_rag

app = FastAPI(title="Financial Deep Research Agent API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── In-Memory Stores ──────────────────────────────────────────────────────────
sessions = {}
progress_events = {}


# ─── Request Models ────────────────────────────────────────────────────────────
class StartRequest(BaseModel):
    query: str
    sector_preference: str = "General"
    max_iterations: int = 8

class ClarifyRequest(BaseModel):
    session_id: str
    sector: str
    ticker: str = ""

class ApproveRequest(BaseModel):
    session_id: str
    aspects: List[str] = []
    tools: List[str] = []
    depth: str = "Deep"
    max_iterations: int = 8
    ticker: str = ""


# ─── Helpers ───────────────────────────────────────────────────────────────────
def serialize_state(state):
    """Convert state dict to JSON-safe format."""
    out = {}
    for key, val in state.items():
        if key == "plan" and val is not None:
            out[key] = val.model_dump() if hasattr(val, "model_dump") else (val.dict() if hasattr(val, "dict") else val)
        elif key in ("findings", "financial_data"):
            out[key] = [
                item.model_dump() if hasattr(item, "model_dump") else (item.dict() if hasattr(item, "dict") else item)
                for item in val
            ]
        else:
            out[key] = val
    return out


# ─── Endpoints ─────────────────────────────────────────────────────────────────
@app.post("/api/research/start")
def start_research(req: StartRequest):
    session_id = str(uuid.uuid4())[:8]

    state = {
        "query": req.query,
        "sector": req.sector_preference,
        "ticker": "",
        "plan": None,
        "approved": False,
        "findings": [],
        "financial_data": [],
        "messages": [],
        "report": None,
        "iteration": 0,
        "max_iterations": req.max_iterations,
        "status": "routing",
        "confidence": 1.0,
        "historical_data": None,
        "sector_kpis": None,
        "verification_results": None,
    }

    # 1. Route
    router_res = router_node(state)
    state.update(router_res)

    if state["status"] in ("declined", "needs_clarification"):
        sessions[session_id] = state
        return {"session_id": session_id, **serialize_state(state)}

    # 2. Plan
    planner_res = planner_node(state)
    state.update(planner_res)

    sessions[session_id] = state
    return {"session_id": session_id, **serialize_state(state)}


@app.post("/api/research/clarify")
def clarify_research(req: ClarifyRequest):
    state = sessions.get(req.session_id)
    if not state:
        raise HTTPException(404, "Session not found")

    state["sector"] = req.sector
    state["ticker"] = req.ticker
    state["confidence"] = 1.0
    state["status"] = "planning"

    planner_res = planner_node(state)
    state.update(planner_res)
    sessions[req.session_id] = state
    return {"session_id": req.session_id, **serialize_state(state)}


@app.post("/api/research/approve")
def approve_research(req: ApproveRequest):
    state = sessions.get(req.session_id)
    if not state:
        raise HTTPException(404, "Session not found")

    # Apply user modifications
    if state.get("plan"):
        if req.aspects:
            state["plan"].aspects = req.aspects
        if req.tools:
            state["plan"].tools = req.tools
        if req.depth:
            state["plan"].depth = req.depth
    if req.ticker:
        state["ticker"] = req.ticker
    state["max_iterations"] = req.max_iterations
    state["approved"] = True
    state["status"] = "researching"

    progress_events[req.session_id] = []

    def run_research():
        try:
            # Research loop
            while state["status"] == "researching":
                res = deep_research_node(state)
                if "findings" in res:
                    state["findings"].extend(res["findings"])
                    f = res["findings"][0]
                    progress_events[req.session_id].append({
                        "type": "step",
                        "iteration": res["iteration"],
                        "max_iterations": state["max_iterations"],
                        "query": f.query if hasattr(f, "query") else str(f),
                        "source_type": f.source_type if hasattr(f, "source_type") else "Unknown",
                        "result_preview": (f.result[:300] if hasattr(f, "result") else ""),
                    })
                state["iteration"] = res["iteration"]
                state["status"] = res["status"]
                if state["iteration"] >= state["max_iterations"]:
                    state["status"] = "analyzing"

            # Analyzer
            progress_events[req.session_id].append({
                "type": "analyzing",
                "message": "Running financial analysis, historical trends, cross-verification..."
            })
            analyzer_res = analyzer_node(state)
            state.update(analyzer_res)

            # Synthesizer
            progress_events[req.session_id].append({
                "type": "synthesizing",
                "message": "Generating comprehensive report..."
            })
            synth_res = synthesizer_node(state)
            state.update(synth_res)

            # Complete
            progress_events[req.session_id].append({
                "type": "complete",
                **serialize_state(state),
            })
            sessions[req.session_id] = state
        except Exception as e:
            progress_events[req.session_id].append({
                "type": "error",
                "message": str(e),
            })

    thread = threading.Thread(target=run_research, daemon=True)
    thread.start()
    return {"session_id": req.session_id, "status": "researching"}


@app.get("/api/research/sessions")
def get_sessions():
    return [{"session_id": sid, **serialize_state(st)} for sid, st in sessions.items()]


@app.get("/api/research/stream/{session_id}")
async def stream_research(session_id: str):
    if session_id not in sessions:
        raise HTTPException(404, "Session not found")

    async def event_generator():
        last_idx = 0
        timeout = 600  # 10 min max
        start = time.time()
        while time.time() - start < timeout:
            events = progress_events.get(session_id, [])
            while last_idx < len(events):
                event = events[last_idx]
                yield f"data: {json.dumps(event, default=str)}\n\n"
                last_idx += 1
                if event.get("type") in ("complete", "error"):
                    return
            await asyncio.sleep(0.5)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@app.get("/api/market/pulse")
def market_pulse(tickers: str = "^NSEI"):
    results = []
    for t in [x.strip() for x in tickers.split(",") if x.strip()]:
        q = get_live_quote(t)
        if q:
            results.append({"ticker": t, **q})
    return {"quotes": results}


@app.get("/api/documents/list")
def list_documents():
    try:
        from vector_store import get_chroma_collection
        collection = get_chroma_collection()
        docs = collection.get()
        sources = set()
        for meta in docs.get("metadatas", []):
            if meta and "source" in meta:
                sources.add(meta["source"])
        
        res = [{"name": os.path.basename(s), "size": "Indexed"} for s in sources]
        return {"status": "success", "documents": res}
    except Exception as e:
        return {"status": "error", "documents": []}

@app.post("/api/documents/upload")
async def upload_document(file: UploadFile = File(...)):
    tmp_path = os.path.join(tempfile.gettempdir(), file.filename)
    with open(tmp_path, "wb") as tmp:
        content = await file.read()
        tmp.write(content)
    try:
        add_documents_to_rag(tmp_path)
        os.remove(tmp_path)
        return {"status": "success", "filename": file.filename}
    except Exception as e:
        if os.path.exists(tmp_path): os.remove(tmp_path)
        raise HTTPException(500, str(e))

class RAGQueryRequest(BaseModel):
    query: str

@app.post("/api/documents/query")
def query_documents(req: RAGQueryRequest):
    try:
        from vector_store import query_rag
        context = query_rag(req.query)
        
        if not context.strip():
            return {"status": "success", "results": "No relevant information found in the indexed documents. Please ensure your documents are uploaded and try another query."}
            
        from agents import get_model
        llm = get_model()
        prompt = f"""You are an expert financial analyst. Answer the following query based *only* on the context provided from the indexed institutional documents. If the context does not contain the answer, explicitly state that you cannot answer it from the available documents.

Query: {req.query}

Context from Documents:
{context}

Format your answer professionally using Markdown, utilizing headings, bullet points, and data tables where applicable."""
        
        response = llm.invoke(prompt)
        return {"status": "success", "results": response.content}
    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/api/research/report/{session_id}")
def download_report(session_id: str, format: str = "md"):
    state = sessions.get(session_id)
    if not state or not state.get("report"):
        raise HTTPException(404, "Report not found")

    report = state["report"]
    ticker = state.get("ticker", state.get("sector", "report")).replace(".", "_")
    ext = "txt" if format == "txt" else "md"
    mime = "text/plain" if format == "txt" else "text/markdown"

    return StreamingResponse(
        iter([report]),
        media_type=mime,
        headers={"Content-Disposition": f'attachment; filename="financial_report_{ticker}.{ext}"'},
    )


if __name__ == "__main__":
    import uvicorn
    # Reload can drop long-lived SSE streams; keep it off by default.
    # Enable by setting DEV_RELOAD=1 in your environment.
    reload = os.getenv("DEV_RELOAD", "0") == "1"
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=reload)
