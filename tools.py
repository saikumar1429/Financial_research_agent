from langchain_tavily import TavilySearch
import yfinance as yf
from typing import List, Dict, Any
import os
import finnhub
import pandas as pd


# ─── Primary Search Tool ───────────────────────────────────────────────────────
def get_tavily_search():
    # LangChain community TavilySearchResults is deprecated; use langchain-tavily.
    # NOTE: TavilySearch validates `TAVILY_API_KEY` at instantiation time.
    # To preserve previous behavior (error only when searching), we instantiate lazily.
    class _LazyTavily:
        def __init__(self, max_results: int = 5):
            self.max_results = max_results

        def invoke(self, query: str):
            tool = TavilySearch(max_results=self.max_results)
            return tool.invoke(query)

    return _LazyTavily(max_results=5)


from alpha_vantage.fundamentaldata import FundamentalData
from alpha_vantage.timeseries import TimeSeries

# ─── Alpha Vantage Integration ─────────────────────────────────────────────────
def fetch_alpha_metrics(ticker: str) -> Dict[str, Any]:
    """Fetches high-quality fundamental data from Alpha Vantage."""
    key = os.getenv("ALPHA_VANTAGE_API_KEY")
    if not key: return {"error": "No Alpha Vantage Key"}
    
    try:
        fd = FundamentalData(key=key, output_format='pandas')
        overview, _ = fd.get_company_overview(symbol=ticker.split('.')[0])
        if overview.empty: return {"error": "Ticker not found in Alpha Vantage"}
        
        return {
            "name": overview.get("Name", [ticker])[0],
            "ticker": ticker,
            "market_cap": float(overview.get("MarketCapitalization", [0])[0]),
            "pe_ratio": float(overview.get("PERatio", [0])[0]),
            "revenue": float(overview.get("RevenueTTM", [0])[0]),
            "ebitda": float(overview.get("EBITDA", [0])[0]),
            "operating_cash_flow": float(overview.get("OperatingCashFlow", [0])[0]),
            "free_cash_flow": float(overview.get("FreeCashFlow", [0])[0]),
            "current_ratio": float(overview.get("CurrentRatio", [0])[0]),
            "debt_to_equity": float(overview.get("DebtToEquityRatio", [0])[0]),
            "revenue_growth": float(overview.get("QuarterlyRevenueGrowthYOY", [0])[0]),
            "operating_margin": float(overview.get("OperatingMarginTTM", [0])[0]),
            "profit_margin": float(overview.get("ProfitMargin", [0])[0]),
            "dividend_yield": float(overview.get("DividendYield", [0])[0]),
            "forward_pe": float(overview.get("ForwardPE", [0])[0]),
            # ── Expanded balance sheet fields ──
            "total_assets": float(overview.get("TotalAssets", [0])[0]),
            "total_equity": float(overview.get("BookValue", [0])[0]),
            "total_debt": float(overview.get("LongTermDebt", [0])[0]),
            "return_on_equity": float(overview.get("ReturnOnEquityTTM", [0])[0]),
            "return_on_assets": float(overview.get("ReturnOnAssetsTTM", [0])[0]),
            "source": "Alpha Vantage (Fundamental)"
        }

    except Exception as e:
        return {"error": str(e), "ticker": ticker}


def fetch_financial_metrics(ticker: str) -> Dict[str, Any]:
    """Universal fetcher: Prioritizes Alpha Vantage, falls back to yFinance."""
    if os.getenv("ALPHA_VANTAGE_API_KEY"):
        res = fetch_alpha_metrics(ticker)
        if "error" not in res: return res
        
    try:
        stock = yf.Ticker(ticker)
        info = stock.info
        
        # Cash flow statement
        cf = stock.cashflow
        op_cf = cf.loc['Operating Cash Flow'].iloc[0] if not cf.empty and 'Operating Cash Flow' in cf.index else 0
        free_cf = cf.loc['Free Cash Flow'].iloc[0] if not cf.empty and 'Free Cash Flow' in cf.index else 0
        
        # Balance sheet
        bs = stock.balance_sheet
        total_assets = bs.loc['Total Assets'].iloc[0] if not bs.empty and 'Total Assets' in bs.index else 0
        total_equity = bs.loc['Stockholders Equity'].iloc[0] if not bs.empty and 'Stockholders Equity' in bs.index else 0
        total_debt = bs.loc['Total Debt'].iloc[0] if not bs.empty and 'Total Debt' in bs.index else info.get("totalDebt", 0)
        
        # Revenue growth (compare last two annual revenues)
        financials = stock.financials
        revenue_growth = 0
        if not financials.empty and 'Total Revenue' in financials.index and financials.shape[1] >= 2:
            rev_latest = financials.loc['Total Revenue'].iloc[0]
            rev_prev = financials.loc['Total Revenue'].iloc[1]
            if rev_prev and rev_prev != 0:
                revenue_growth = round((rev_latest - rev_prev) / abs(rev_prev) * 100, 2)
        
        metrics = {
            "name": info.get("longName", ticker),
            "ticker": ticker,
            "market_cap": info.get("marketCap", 0),
            "pe_ratio": info.get("trailingPE", 0),
            "revenue": info.get("totalRevenue", 0),
            "ebitda": info.get("ebitda", 0),
            "operating_cash_flow": op_cf,
            "free_cash_flow": free_cf,
            "debt_to_equity": info.get("debtToEquity", 0),
            "current_ratio": info.get("currentRatio", 0),
            "operating_margin": info.get("operatingMargins", 0),
            "profit_margin": info.get("profitMargins", 0),
            "revenue_growth": revenue_growth,
            # ── Expanded balance sheet fields ──
            "total_assets": total_assets,
            "total_equity": total_equity,
            "total_debt": total_debt,
            "return_on_equity": info.get("returnOnEquity", 0),
            "return_on_assets": info.get("returnOnAssets", 0),
            "source": f"yFinance ({ticker})"
        }
        return metrics
    except: return {"error": "Metrics unavailable", "ticker": ticker}


# ─── Historical Data for Time-Series Trends ────────────────────────────────────
def fetch_historical_data(ticker: str, years: int = 5) -> Dict[str, Any]:
    """Fetches multi-year financial history for trend analysis."""
    try:
        stock = yf.Ticker(ticker)
        
        # Annual revenue / net income trend from income statement
        financials = stock.financials  # columns = years (most recent first)
        revenue_trend = {}
        net_income_trend = {}
        if not financials.empty:
            for col in financials.columns[:years]:
                year_label = str(col.year) if hasattr(col, 'year') else str(col)
                if 'Total Revenue' in financials.index:
                    revenue_trend[year_label] = float(financials.loc['Total Revenue', col])
                if 'Net Income' in financials.index:
                    net_income_trend[year_label] = float(financials.loc['Net Income', col])
        
        # Stock price history (annual close)
        hist = stock.history(period=f"{years}y", interval="3mo")
        price_trend = {}
        if not hist.empty:
            # Resample to yearly last close
            yearly = hist['Close'].resample('YE').last()
            for dt, price in yearly.items():
                price_trend[str(dt.year)] = round(float(price), 2)

        # Compute YoY revenue growth rates
        growth_rates = {}
        sorted_years = sorted(revenue_trend.keys())
        for i in range(1, len(sorted_years)):
            prev_rev = revenue_trend[sorted_years[i-1]]
            curr_rev = revenue_trend[sorted_years[i]]
            if prev_rev and prev_rev != 0:
                growth_rates[sorted_years[i]] = round((curr_rev - prev_rev) / abs(prev_rev) * 100, 2)

        return {
            "ticker": ticker,
            "revenue_trend": revenue_trend,
            "net_income_trend": net_income_trend,
            "price_trend": price_trend,
            "yoy_growth_rates": growth_rates,
            "years_covered": len(revenue_trend),
        }
    except Exception as e:
        return {"ticker": ticker, "error": str(e)}


# ─── Sector-Specific KPIs ──────────────────────────────────────────────────────
def fetch_sector_kpis(ticker: str, sector: str) -> Dict[str, Any]:
    """Returns sector-relevant KPIs beyond standard financials."""
    try:
        stock = yf.Ticker(ticker)
        info = stock.info
        
        kpis = {"ticker": ticker, "sector": sector}
        
        if sector == "IT":
            kpis.update({
                "r_and_d_expense": info.get("researchAndDevelopment", 0),
                "revenue_per_employee": (
                    info.get("totalRevenue", 0) / info.get("fullTimeEmployees", 1)
                    if info.get("fullTimeEmployees") else 0
                ),
                "employee_count": info.get("fullTimeEmployees", 0),
                "gross_margin": info.get("grossMargins", 0),
                "operating_margin": info.get("operatingMargins", 0),
                "free_cash_flow_yield": (
                    info.get("freeCashflow", 0) / info.get("marketCap", 1) * 100
                    if info.get("marketCap") else 0
                ),
            })
        elif sector == "Pharma":
            kpis.update({
                "r_and_d_expense": info.get("researchAndDevelopment", 0),
                "r_and_d_to_revenue": (
                    info.get("researchAndDevelopment", 0) / info.get("totalRevenue", 1) * 100
                    if info.get("totalRevenue") else 0
                ),
                "gross_margin": info.get("grossMargins", 0),
                "operating_margin": info.get("operatingMargins", 0),
                "dividend_yield": info.get("dividendYield", 0),
                "beta": info.get("beta", 0),
            })
        else:
            kpis.update({
                "gross_margin": info.get("grossMargins", 0),
                "operating_margin": info.get("operatingMargins", 0),
                "beta": info.get("beta", 0),
                "dividend_yield": info.get("dividendYield", 0),
                "peg_ratio": info.get("pegRatio", 0),
            })
        
        return kpis
    except Exception as e:
        return {"ticker": ticker, "sector": sector, "error": str(e)}


# ─── Cross-Verification Layer ──────────────────────────────────────────────────
def cross_verify_metrics(ticker: str) -> Dict[str, Any]:
    """Fetches from both Alpha Vantage and yFinance, compares key fields."""
    av_data = fetch_alpha_metrics(ticker) if os.getenv("ALPHA_VANTAGE_API_KEY") else {"error": "No AV key"}
    
    # Always get yFinance data independently
    try:
        stock = yf.Ticker(ticker)
        info = stock.info
        yf_data = {
            "revenue": info.get("totalRevenue", 0),
            "market_cap": info.get("marketCap", 0),
            "pe_ratio": info.get("trailingPE", 0),
            "ebitda": info.get("ebitda", 0),
        }
    except:
        yf_data = {"error": "yFinance unavailable"}
    
    if "error" in av_data or "error" in yf_data:
        return {
            "verified": False,
            "reason": "Only one source available",
            "av_data": av_data,
            "yf_data": yf_data,
        }
    
    # Compare key metrics
    discrepancies = []
    for field in ["revenue", "market_cap", "pe_ratio", "ebitda"]:
        av_val = av_data.get(field, 0) or 0
        yf_val = yf_data.get(field, 0) or 0
        if av_val and yf_val:
            pct_diff = abs(av_val - yf_val) / max(abs(av_val), abs(yf_val)) * 100
            if pct_diff > 15:  # >15% divergence = flag
                discrepancies.append({
                    "field": field,
                    "alpha_vantage": av_val,
                    "yfinance": yf_val,
                    "divergence_pct": round(pct_diff, 1),
                })
    
    return {
        "verified": len(discrepancies) == 0,
        "discrepancies": discrepancies,
        "av_data": av_data,
        "yf_data": yf_data,
    }


# ─── Finnhub Client ────────────────────────────────────────────────────────────
def get_finnhub_client():
    key = os.getenv("FINNHUB_API_KEY")
    return finnhub.Client(api_key=key) if key else None


# ─── Live Quote (Multi-Source Fallback) ─────────────────────────────────────────
def get_live_quote(ticker: str) -> Dict[str, Any]:
    """Primary real-time quote function."""
    f_client = get_finnhub_client()
    if f_client:
        try:
            quote = f_client.quote(ticker.split('.')[0])
            if quote.get('c'):
                return {
                    "last_price": float(quote['c']),
                    "change": float(quote['dp']),
                    "volume": 0,
                    "source": "Finnhub"
                }
        except: pass

    key = os.getenv("ALPHA_VANTAGE_API_KEY")
    if key:
        try:
            ts = TimeSeries(key=key, output_format='pandas')
            data, _ = ts.get_quote_endpoint(symbol=ticker.split('.')[0])
            if not data.empty:
                return {
                    "last_price": float(data['05. price'][0]),
                    "change": float(data['10. change percent'][0].strip('%')),
                    "volume": int(data['06. volume'][0]),
                    "source": "Alpha Vantage"
                }
        except: pass
    
    try:
        stock = yf.Ticker(ticker)
        fast_info = stock.fast_info
        return {
            "last_price": fast_info.last_price,
            "change": (fast_info.last_price - fast_info.previous_close) / fast_info.previous_close * 100 if hasattr(fast_info, 'previous_close') else 0,
            "volume": fast_info.last_volume,
            "source": "yFinance"
        }
    except: return {}


# ─── Stock News ─────────────────────────────────────────────────────────────────
def get_stock_news(ticker: str) -> List[Dict[str, str]]:
    """Fetches real-time financial news for a specific ticker."""
    try:
        stock = yf.Ticker(ticker)
        news = stock.news[:5]
        return [{"title": n['title'], "publisher": n['publisher'], "link": n['link']} for n in news]
    except: return []


# ─── Programmatic Calculations (Separate from LLM) ─────────────────────────────
def calculate_ratios(metrics: Dict[str, Any]) -> Dict[str, str]:
    """Programmatic valuation and leverage assessment."""
    assessment = {}
    
    pe = metrics.get("pe_ratio", 0) or 0
    if pe > 40: assessment["valuation"] = "Overvalued"
    elif pe > 0: assessment["valuation"] = "Fairly Valued"
    else: assessment["valuation"] = "Speculative"
        
    de = metrics.get("debt_to_equity", 0) or 0
    if de > 100: assessment["leverage"] = "Highly Leveraged"
    elif de > 50: assessment["leverage"] = "Moderate Leverage"
    else: assessment["leverage"] = "Stable"
    
    cr = metrics.get("current_ratio", 0) or 0
    if cr > 2: assessment["liquidity"] = "Strong"
    elif cr > 1: assessment["liquidity"] = "Adequate"
    else: assessment["liquidity"] = "Tight"
    
    roe = metrics.get("return_on_equity", 0) or 0
    if roe > 0.20: assessment["profitability"] = "Excellent"
    elif roe > 0.10: assessment["profitability"] = "Good"
    else: assessment["profitability"] = "Below Average"
    
    return assessment


def fetch_sector_benchmark(sector: str) -> Dict[str, Any]:
    """Sector benchmarks."""
    benchmarks = {"IT": {"pe": 28}, "Pharma": {"pe": 35}}
    return benchmarks.get(sector, {"pe": 22})


def calculate_dcf(metrics: Dict[str, Any]) -> str:
    """Programmatic Fair-Value estimate (Math logic separate from LLM)."""
    ebitda = metrics.get('ebitda', 0)
    market_cap = metrics.get('market_cap', 0)
    if not (ebitda and market_cap): return "Insufficient Data"
    fair_value = (ebitda * 12)
    delta = (fair_value - market_cap) / market_cap
    return f"Estimate: {fair_value:,.0f} ({'Upside' if delta > 0 else 'Downside'}: {delta*100:.1f}%)"
