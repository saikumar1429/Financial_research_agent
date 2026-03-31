# FinAegis: AI-Powered Financial Deep Research Terminal

FinAegis is a premium, institutional-grade financial research dashboard that deploys autonomous AI agents to perform multi-step market analysis, document intelligence via RAG, and real-time data visualization.

![Main Dashboard](https://images.unsplash.com/photo-1611974717482-53697e8d477a?auto=format&fit=crop&q=80&w=1200)

## 🚀 Key Features

*   **Multi-Agent Research Pipeline**: Uses LangGraph to orchestrate specialized agents for planning, deep research, financial analysis, and report synthesis.
*   **RAG Document Intelligence**: Upload institutional PDF filings and filings. Our vector store engine (ChromaDB + SentenceTransformers) performs sematic searches to cite precise data points.
*   **Live Market Telemetry**: Real-time ticker tracking and news sentiment via Finnhub/AlphaVantage APIs.
*   **Dynamic Theme Engine**: Toggle between high-contrast Dark Mode and crisp, minimal Light Mode with a single click.
*   **Interactive Data Visuals**: Dynamic price charts with integrated technical indicators like RSI and volatility metrics.

## 🏗️ Architecture

![FinAegis Architecture](assets/architecture.png)

### Core Stack
- **Frontend**: React, Tailwind CSS v4, Framer Motion, Recharts, Lucide Icons.
- **Backend**: Python, FastAPI, LangGraph, LangChain.
- **AI Models**: Google Gemini 1.5 Pro / Flash.
- **Vector DB**: ChromaDB with `all-MiniLM-L6-v2` embeddings.

## 🛠️ Installation & Setup

### 1. Prerequisites
- Python 3.9+ 
- Node.js 18+
- API Keys: Google Gemini, Tavily, and Finnhub.

### 2. Backend Setup
```bash
git clone https://github.com/yourusername/financial-research-agent.git
cd financial-research-agent
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Frontend Setup
```bash
cd frontend
npm install
```

### 4. Configuration
Create a `.env` file in the root directory:
```env
GOOGLE_API_KEY=your_key
TAVILY_API_KEY=your_key
FINNHUB_API_KEY=your_key
VITE_FINNHUB_API_KEY=your_key
```

### 5. Running the Application
**Start Backend:**
```bash
python server.py
```
**Start Frontend:**
```bash
cd frontend
npm run dev
```

## 📖 License
This project is licensed under the MIT License - see the LICENSE file for details.
