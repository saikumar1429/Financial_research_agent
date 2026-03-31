from state import ResearchState, ResearchStep, FinancialMetric
from tools import (
    fetch_financial_metrics, calculate_dcf, get_tavily_search,
    fetch_historical_data, fetch_sector_kpis, cross_verify_metrics,
    calculate_ratios, get_stock_news
)

from langchain_openai import ChatOpenAI
from langchain_groq import ChatGroq
from langchain_core.prompts import PromptTemplate

import json
import os
import re
from dotenv import load_dotenv
import concurrent.futures

load_dotenv()

def get_model():
    """Universal model factory prioritizing Groq per user setting."""
    if os.getenv("GROQ_API_KEY"):
        return ChatGroq(
            model="llama-3.3-70b-versatile",
            temperature=0.2,
        )
    return ChatOpenAI(
        model="gpt-4o", 
        temperature=0.2,
    )

# ─── Sector Registry ──────────────────────────────────────────────────────────
SECTOR_REGISTRY = {
    "IT": {
        "context": """IT SECTOR FOCUS: Cloud/SaaS revenue mix, digital transformation, revenue per employee, R&D investment, AI/automation impact on margins.""",
        "benchmarks": ["TCS.NS", "INFY.NS"],
        "hints": "Consider: cloud trends, AI disruption, deal pipeline, attrition metrics.",
        "kpis": ["revenue_per_employee", "gross_margin", "operating_margin"]
    },
    "Pharma": {
        "context": """PHARMA SECTOR FOCUS: Drug pipeline, FDA/EMA approvals, R&D spend as % of revenue, Patent cliff exposure, API vs formulations split.""",
        "benchmarks": ["SUNPHARMA.NS", "CIPLA.NS"],
        "hints": "Consider: regulatory news, biosimilar growth, R&D/revenue ratio, patent expirations.",
        "kpis": ["r_and_d_to_revenue", "gross_margin", "dividend_yield"]
    },
    "Banking": {
        "context": """BANKING SECTOR FOCUS: NIM, NPAs, Capital Adequacy, Credit vs Deposit growth, Regulatory compliance (RBI/SEC).""",
        "benchmarks": ["HDFCBANK.NS", "ICICIBANK.NS"],
        "hints": "Consider: interest rate sensitivity, asset quality trends, digital banking adoption.",
        "kpis": ["net_interest_margin", "npa_ratio", "capital_adequacy"]
    }
}

# ─── Node 1: Router with Confidence & Clarification ───────────────────────────
function_registry_sectors = list(SECTOR_REGISTRY.keys()) + ["General", "Cross-Sector", "DECLINE"]

def router_node(state: ResearchState):
    """Classifies query, extracts tickers, and returns confidence score."""
    llm = get_model()
    
    prompt = PromptTemplate.from_template(
        """Analyze the query: '{query}'. 
        1. If it's NOT financial at all, return sector='DECLINE'.
        2. If it IS financial, classify into one of: {sectors}.
        3. If complex/multi-sector, return sector='Cross-Sector'.
        4. Identify company and most likely ticker (e.g. 'AAPL', 'RELIANCE.NS').
        5. Rate CONFIDENCE (0.0 to 1.0). < 0.6 triggers user clarification.
        
        Return JSON binary classification."""
    )
    
    try:
        res = llm.invoke(prompt.format(query=state["query"], sectors=", ".join(function_registry_sectors)))
        match = re.search(r'\{.*\}', res.content, re.DOTALL)
        result = json.loads(match.group()) if match else {"sector": "General", "ticker": "", "confidence": 0.5, "reasoning": "Fallback"}
    except Exception as e:
        result = {"sector": "General", "ticker": "", "confidence": 0.5, "reasoning": str(e)}
    
    if result.get("sector") == "DECLINE":
        return {"status": "declined", "messages": ["Non-financial query detected. I specialize in deep financial research."]}
    
    confidence = float(result.get("confidence", 0.8))
    if confidence < 0.6:
        return {
            "sector": result.get("sector", "General"),
            "ticker": result.get("ticker", ""),
            "status": "needs_clarification",
            "messages": [f"Low confidence ({confidence:.0%}) in sector routing."]
        }
    
    return {
        "sector": result.get("sector", "General"),
        "ticker": result.get("ticker", ""),
        "confidence": confidence,
        "status": "planning"
    }

# ─── Node 2: Planner (sector-aware) ───────────────────────────────────────────
def planner_node(state: ResearchState):
    """Generates a structured, sector-aware research plan."""
    llm = get_model()
    sector_info = SECTOR_REGISTRY.get(state["sector"], {"context": ""})
    
    prompt = PromptTemplate.from_template(
        """Create a deep research plan for: '{query}'. 
        Sector: {sector}. Ticker: {ticker}.
        {sector_context}
        
        Break research into specific aspects, tools, and depth.
        Format as JSON following the ResearchPlan schema."""
    )
    
    try:
        from state import ResearchPlan
        structured_llm = llm.with_structured_output(ResearchPlan)
        plan = structured_llm.invoke(prompt.format(
            query=state["query"], 
            sector=state["sector"],
            ticker=state.get("ticker", "N/A"),
            sector_context=sector_info["context"]
        ))
        return {"plan": plan, "status": "awaiting_approval"}
    except:
        return {"plan": ResearchPlan(query=state["query"], aspects=["Market Analysis", "Financials"], tools=["Web", "API"], depth="Deep", estimated_steps=8, expected_output_structure="Report"), "status": "awaiting_approval"}

# ─── Node 3: Deep Research with Dynamic Tool Dispatch ──────────────────────────
def deep_research_node(state: ResearchState):
    """Iterative research loop with dynamic tool selection.
    
    The LLM decides which tool to use each iteration:
    - SEARCH: web search via Tavily
    - FINANCE: fetch financial metrics for a ticker
    - NEWS: get latest stock news for a ticker
    - SECTOR_KPI: get sector-specific KPIs
    - COMPLETE: stop researching
    """
    llm = get_model()
    iteration = state.get("iteration", 0) + 1
    
    findings_context = "\n".join([f"- {s.query}: {s.result[:200]}" for s in state["findings"]])
    sector_hint = SECTOR_REGISTRY.get(state["sector"], {}).get("hints", "Investigate key financials, market trends, and competitive landscape.")
    
    prompt = f"""You are a financial research agent investigating: {state['query']}
    Sector: {state['sector']} | Ticker: {state.get('ticker', 'N/A')}
    Current iteration: {iteration}/{state['max_iterations']}
    
    PREVIOUS FINDINGS:
    {findings_context}
    
    Expert Sector Hints: {sector_hint}
    
    Choose your next action. Reply with EXACTLY one JSON object:
    
    Option 1 - Web Search: {{"action": "SEARCH", "query": "your search query here"}}
    Option 2 - Fetch Financial Data: {{"action": "FINANCE", "ticker": "TICKER.EXCHANGE"}}
    Option 3 - Get Stock News: {{"action": "NEWS", "ticker": "TICKER.EXCHANGE"}}
    Option 4 - Sector KPIs: {{"action": "SECTOR_KPI", "ticker": "TICKER.EXCHANGE"}}
    Option 5 - Done: {{"action": "COMPLETE"}}
    
    Rules:
    - Use FINANCE/NEWS/SECTOR_KPI when you discover a specific company in findings
    - Use SEARCH for broad market trends, regulatory news, or qualitative research
    - Reply COMPLETE only when you have comprehensive coverage or iterations are exhausted
    - Each action should build on previous findings (don't repeat searches)"""
    
    res = llm.invoke(prompt).content.strip()
    
    # Parse the LLM's action choice
    try:
        action_match = re.search(r'\{.*\}', res, re.DOTALL)
        action = json.loads(action_match.group()) if action_match else {"action": "COMPLETE"}
    except:
        action = {"action": "SEARCH", "query": res}  # Fallback: treat entire response as search query
    
    action_type = action.get("action", "COMPLETE").upper()
    
    # ── COMPLETE ──
    if action_type == "COMPLETE" or iteration >= state["max_iterations"]:
        return {"status": "analyzing", "iteration": iteration}
    
    # ── SEARCH (Web + RAG) ──
    if action_type == "SEARCH":
        query = action.get("query", state["query"])
        try:
            search_res = get_tavily_search().invoke(query)
            results = search_res.get("results", search_res) if isinstance(search_res, dict) else search_res
            web_results = "\n".join([f"Source: {r.get('url')} \nContent: {r.get('content','')}" for r in (results or [])])
            
            from vector_store import query_rag
            rag_results = query_rag(query)
            
            result_text = f"WEB:\n{web_results}\n\nINTERNAL RAG:\n{rag_results}"
        except Exception as e:
            result_text = f"Search error: {str(e)}"
        
        return {
            "findings": [ResearchStep(query=f"[SEARCH] {query}", result=result_text, source_type="Web", importance=8)],
            "iteration": iteration,
            "status": "researching"
        }
    
    # ── FINANCE (Fetch financial metrics for a ticker) ──
    if action_type == "FINANCE":
        ticker = action.get("ticker", state.get("ticker", ""))
        if ticker:
            metrics = fetch_financial_metrics(ticker)
            if "error" not in metrics:
                result_text = json.dumps({k: v for k, v in metrics.items() if k != "source"}, indent=2, default=str)
                result_text = f"Financial Metrics for {ticker}:\n{result_text}\nSource: {metrics.get('source', 'API')}"
            else:
                result_text = f"Could not fetch metrics for {ticker}: {metrics.get('error')}"
        else:
            result_text = "No ticker specified for FINANCE action."
        
        return {
            "findings": [ResearchStep(query=f"[FINANCE] {ticker}", result=result_text, source_type="Financial_API", importance=9)],
            "iteration": iteration,
            "status": "researching"
        }
    
    # ── NEWS (Stock-specific news) ──
    if action_type == "NEWS":
        ticker = action.get("ticker", state.get("ticker", ""))
        if ticker:
            news = get_stock_news(ticker)
            if news:
                result_text = f"Latest News for {ticker}:\n" + "\n".join([f"- {n['title']} ({n['publisher']})" for n in news])
            else:
                result_text = f"No recent news found for {ticker}."
        else:
            result_text = "No ticker specified for NEWS action."
        
        return {
            "findings": [ResearchStep(query=f"[NEWS] {ticker}", result=result_text, source_type="News", importance=7)],
            "iteration": iteration,
            "status": "researching"
        }
    
    # ── SECTOR_KPI ──
    if action_type == "SECTOR_KPI":
        ticker = action.get("ticker", state.get("ticker", ""))
        if ticker:
            kpis = fetch_sector_kpis(ticker, state.get("sector", "General"))
            if "error" not in kpis:
                result_text = f"Sector KPIs for {ticker} ({state.get('sector', 'General')}):\n{json.dumps(kpis, indent=2, default=str)}"
            else:
                result_text = f"Could not fetch sector KPIs for {ticker}: {kpis.get('error')}"
        else:
            result_text = "No ticker specified for SECTOR_KPI action."
        
        return {
            "findings": [ResearchStep(query=f"[SECTOR_KPI] {ticker}", result=result_text, source_type="Financial_API", importance=8)],
            "iteration": iteration,
            "status": "researching"
        }
    
    # Fallback: treat as search
    try:
        search_res = get_tavily_search().invoke(res)
        results = search_res.get("results", search_res) if isinstance(search_res, dict) else search_res
        web_results = "\n".join([f"Source: {r.get('url')} \nContent: {r.get('content','')}" for r in (results or [])])
        result_text = f"WEB:\n{web_results}"
    except Exception as e:
        result_text = f"Search error: {str(e)}"
    
    return {
        "findings": [ResearchStep(query=f"[SEARCH] {res[:100]}", result=result_text, source_type="Web", importance=6)],
        "iteration": iteration,
        "status": "researching"
    }

# ─── Node 4: Analyzer with Historical Data + Sector KPIs + Cross-Verification ─
def analyzer_node(state: ResearchState):
    """Fetches financial data, historical trends, sector KPIs, and cross-verifies."""
    tickers_to_fetch = []
    
    if state.get("ticker") and len(state["ticker"]) > 1:
        tickers_to_fetch.append(state["ticker"])
    
    sector_info = SECTOR_REGISTRY.get(state["sector"], {"benchmarks": []})
    tickers_to_fetch.extend(sector_info["benchmarks"])
    tickers_to_fetch = list(set(tickers_to_fetch))[:4]
    
    financial_data = []
    all_historical = {}
    all_sector_kpis = {}
    all_verification = {}
    
    # ── Concurrent Pre-Fetch ──
    pre_fetched = {}
    def fetch_all(tick):
        return {
            "metrics": fetch_financial_metrics(tick),
            "hist": fetch_historical_data(tick),
            "kpis": fetch_sector_kpis(tick, state.get("sector", "General")),
            "verification": cross_verify_metrics(tick)
        }
        
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as executor:
        futures = {executor.submit(fetch_all, t): t for t in tickers_to_fetch}
        for future in concurrent.futures.as_completed(futures):
            t = futures[future]
            try:
                pre_fetched[t] = future.result()
            except Exception as e:
                pre_fetched[t] = {"metrics": {"error": str(e)}, "hist": {}, "kpis": {}, "verification": {}}

    for t in tickers_to_fetch:
        data = pre_fetched.get(t, {})
        metrics = data.get("metrics", {})
        hist = data.get("hist", {})
        kpis = data.get("kpis", {})
        verification = data.get("verification", {})

        # ── Core Metrics ──
        if "error" not in metrics:
            financial_data.append(FinancialMetric(
                name=f"{metrics['name']} (Revenue)",
                value=metrics["revenue"], unit="INR", year="LTM",
                source=metrics["source"]
            ))
            
            if metrics.get("operating_cash_flow"):
                financial_data.append(FinancialMetric(
                    name=f"{metrics['name']} (Op. Cash Flow)",
                    value=metrics["operating_cash_flow"], unit="INR", year="LTM",
                    source=metrics["source"]
                ))
            
            if metrics.get("free_cash_flow"):
                financial_data.append(FinancialMetric(
                    name=f"{metrics['name']} (Free Cash Flow)",
                    value=metrics["free_cash_flow"], unit="INR", year="LTM",
                    source=metrics["source"]
                ))
            
            # Balance sheet metrics
            if metrics.get("total_assets"):
                financial_data.append(FinancialMetric(
                    name=f"{metrics['name']} (Total Assets)",
                    value=metrics["total_assets"], unit="INR", year="LTM",
                    source=metrics["source"]
                ))
            
            if metrics.get("total_debt"):
                financial_data.append(FinancialMetric(
                    name=f"{metrics['name']} (Total Debt)",
                    value=metrics["total_debt"], unit="INR", year="LTM",
                    source=metrics["source"]
                ))
            
            if metrics.get("revenue_growth"):
                financial_data.append(FinancialMetric(
                    name=f"{metrics['name']} (Revenue Growth YoY)",
                    value=metrics["revenue_growth"], unit="%", year="LTM",
                    source=metrics["source"]
                ))
            
            # Programmatic DCF & Valuation assessment
            assess = calculate_ratios(metrics)
            dcf_val = calculate_dcf(metrics)
            
            assessment_str = " | ".join([f"{k}: {v}" for k, v in assess.items()])
            financial_data.append(FinancialMetric(
                name=f"{metrics['name']} (Analysis)",
                value=metrics.get("pe_ratio", 0),
                unit=f"P/E ({assessment_str})",
                year=dcf_val,
                source="Programmatic Calculation Layer"
            ))
        
        # ── Historical Trends ──
        if "error" not in hist:
            all_historical[t] = hist
            # Add trend data as findings
            if hist.get("yoy_growth_rates"):
                growth_summary = ", ".join([f"{y}: {g}%" for y, g in sorted(hist["yoy_growth_rates"].items())])
                financial_data.append(FinancialMetric(
                    name=f"{t} (Revenue Growth Trend)",
                    value=hist.get("years_covered", 0),
                    unit=f"years | {growth_summary}",
                    year="Historical",
                    source="yFinance (Historical)"
                ))
        
        # ── Sector KPIs ──
        if "error" not in kpis:
            all_sector_kpis[t] = kpis
            # Add key sector-specific metrics
            if state["sector"] == "IT" and kpis.get("revenue_per_employee"):
                financial_data.append(FinancialMetric(
                    name=f"{t} (Revenue/Employee)",
                    value=round(kpis["revenue_per_employee"], 2),
                    unit="INR/employee",
                    year="LTM",
                    source="yFinance (Sector KPI)"
                ))
            elif state["sector"] == "Pharma" and kpis.get("r_and_d_to_revenue"):
                financial_data.append(FinancialMetric(
                    name=f"{t} (R&D/Revenue)",
                    value=round(kpis["r_and_d_to_revenue"], 2),
                    unit="%",
                    year="LTM",
                    source="yFinance (Sector KPI)"
                ))
        
        # ── Cross-Verification ──
        all_verification[t] = verification
        if verification.get("discrepancies"):
            for disc in verification["discrepancies"]:
                financial_data.append(FinancialMetric(
                    name=f"⚠️ {t} ({disc['field']}) DATA DISCREPANCY",
                    value=disc["divergence_pct"],
                    unit=f"% divergence (AV: {disc['alpha_vantage']:,.0f} vs YF: {disc['yfinance']:,.0f})",
                    year="Cross-Check",
                    source="Cross-Verification Layer"
                ))
    
    return {
        "financial_data": financial_data,
        "historical_data": all_historical,
        "sector_kpis": all_sector_kpis,
        "verification_results": all_verification,
        "status": "synthesizing"
    }


# ─── Node 5: Synthesizer with Full Data ───────────────────────────────────────
def synthesizer_node(state: ResearchState):
    """Consolidates all data into a comprehensive, structured report."""
    llm = get_model()
    findings_text = "\n\n".join([f"### INVESTIGATION: {s.query}\n{s.result[:1000]}" for s in state["findings"]])
    metrics_list = "\n".join([f"- {m.name}: {m.value} {m.unit} (Source: {m.source})" for m in state["financial_data"]])
    
    # Historical data summary
    historical_summary = ""
    if state.get("historical_data"):
        for ticker, hist in state["historical_data"].items():
            if hist.get("revenue_trend"):
                rev_str = ", ".join([f"{y}: {v:,.0f}" for y, v in sorted(hist["revenue_trend"].items())])
                historical_summary += f"\n{ticker} Revenue Trend: {rev_str}"
            if hist.get("yoy_growth_rates"):
                growth_str = ", ".join([f"{y}: {g}%" for y, g in sorted(hist["yoy_growth_rates"].items())])
                historical_summary += f"\n{ticker} YoY Growth: {growth_str}"
    
    # Sector KPI summary
    kpi_summary = ""
    if state.get("sector_kpis"):
        for ticker, kpis in state["sector_kpis"].items():
            kpi_items = [f"{k}: {v}" for k, v in kpis.items() if k not in ("ticker", "sector", "error") and v]
            if kpi_items:
                kpi_summary += f"\n{ticker} Sector KPIs: {', '.join(kpi_items)}"
    
    # Verification summary
    verification_summary = ""
    if state.get("verification_results"):
        for ticker, ver in state["verification_results"].items():
            if ver.get("verified"):
                verification_summary += f"\n✅ {ticker}: Data cross-verified (AV vs yFinance match)"
            elif ver.get("discrepancies"):
                for d in ver["discrepancies"]:
                    verification_summary += f"\n⚠️ {ticker} {d['field']}: {d['divergence_pct']}% divergence between sources"
    
    # Flexible Report Structure
    if state.get("ticker"):
        structure = """
        1. Executive Summary
        2. Company Overview & History
        3. Detailed Financial Analysis (Revenue, EBITDA, Cash Flow, Balance Sheet)
        4. Historical Trends & Growth Analysis
        5. Competitive Positioning
        6. Sector-Specific KPIs & Insights
        7. Future Outlook & Risk Factors
        8. Valuation Assessment (DCF & Peers)
        9. Data Quality Notes (Cross-Verification)"""
    elif state["sector"] != "General":
        structure = """
        1. Market Overview
        2. Key Players and Market Share
        3. Trend Analysis (Tailwinds/Headwinds)
        4. Regulatory Environment
        5. Sector-Specific KPIs & Benchmarks
        6. Historical Performance Trends
        7. Investment Opportunities & Sector Risks"""
    else:
        structure = """
        1. Executive Perspective
        2. Comparison Criteria & Methodology
        3. Multi-Entity Quantitative Analysis (Tables)
        4. Historical Trend Comparison
        5. Consolidated Insights and Recommendations"""

    report_prompt = f"""
    Target Query: {state['query']} 
    Sector: {state['sector']} 
    Context: {'Ticker Focus' if state.get('ticker') else 'Sector Focus'}
    
    Construct a PRO-LEVEL Financial Report following this structure carefully:
    {structure}
    
    DATA ASSETS:
    - QUANTITATIVE DATA (Programmatic metrics): {metrics_list}
    - QUALITATIVE FINDINGS (Research): {findings_text}
    - HISTORICAL TRENDS: {historical_summary or 'Not available'}
    - SECTOR KPIs: {kpi_summary or 'Not available'}
    - DATA VERIFICATION: {verification_summary or 'Single-source data'}
    
    OUTPUT REQUIREMENTS:
    - Clear, structured markdown formatting with ## headers
    - Consistency in headers and font weights
    - Actionable insights highlighted in **bold**
    - Detailed tables for any comparative metrics
    - Source attribution wherever possible
    - Include data quality notes if any cross-verification issues were found
    - Use actual numbers from the QUANTITATIVE DATA (don't make up figures)
    """
    
    report = llm.invoke(report_prompt).content
    return {"report": report, "status": "complete"}
