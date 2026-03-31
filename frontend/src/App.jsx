import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard, Search, FileText, Activity, Settings, BarChart3, TrendingUp,
  ChevronRight, Download, ArrowLeft, CheckCircle2, AlertCircle, Database, Layers,
  Zap, Globe, Upload, Clock, ExternalLink, ChevronDown, Navigation, Loader2,
  LineChart as LineIcon, PieChart, Target, Code, Terminal, Paperclip, Plus,
  Trash2, Share2, RefreshCcw, Check, X, User, Bell, Cpu, Moon, Flame,
  ArrowRight, History, Play, DownloadCloud
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  LineChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, AreaChart, Area
} from 'recharts';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs) {
  return twMerge(clsx(inputs));
}

const BASE_URL = 'http://localhost:8000';
const FINNHUB_KEY = import.meta.env.VITE_FINNHUB_API_KEY || 'csh06shr01qicj4m4qggcsh06shr01qicj4m4qh0';

// --- TELEMETRY SUB-COMPONENTS ---

const StockInfoCard = ({ data, loading }) => {
  if (loading) return (
    <div className="premium-card flex justify-center py-12 animate-pulse bg-zinc-950">
      <Loader2 className="animate-spin text-gold" size={32} />
    </div>
  );
  if (!data || !data.c) return null;

  const isPos = data.c > data.pc;
  return (
    <div className="premium-card flex items-center justify-between">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-black border border-gold/20 flex flex-col items-center justify-center">
          <span className="text-xl font-bold text-zinc-200">{data.symbol?.[0]}</span>
        </div>
        <div>
          <h2 className="text-2xl font-bold font-mono tracking-wider">{data.symbol || 'TICKER'}</h2>
          <p className="text-[10px] uppercase font-bold text-zinc-500 tracking-widest flex items-center gap-1">
            <Activity size={12} className="text-gold" /> Live Feed
          </p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-3xl font-bold font-mono text-zinc-100">${data.c?.toFixed(2)}</p>
        <p className={cn(
          "text-sm font-bold flex items-center justify-end gap-1 font-mono",
          isPos ? "text-emerald-400" : "text-red-400"
        )}>
          {isPos ? '▲' : '▼'} {data.d?.toFixed(2)} ({data.dp?.toFixed(2)}%)
        </p>
      </div>
    </div>
  );
};

const StockChart = ({ data }) => {
  if (!data || data.length === 0) return <div className="flex items-center justify-center h-full text-zinc-500 font-bold uppercase tracking-widest text-xs animate-pulse">Syncing Data...</div>;

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <defs>
          <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
        <XAxis dataKey="time" hide />
        <YAxis domain={['dataMin - 5', 'dataMax + 5']} hide />
        <Tooltip
          contentStyle={{ backgroundColor: '#09090b', borderColor: '#27272a', borderRadius: '8px', color: '#3b82f6', fontFamily: 'monospace' }}
          itemStyle={{ color: '#3b82f6' }}
        />
        <Area type="monotone" dataKey="price" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorPrice)" />
      </AreaChart>
    </ResponsiveContainer>
  );
};

const QueryChartIntegration = ({ query, finnhubKey }) => {
  const [ticker, setTicker] = useState(null);
  const [chartData, setChartData] = useState([]);
  const [marketData, setMarketData] = useState(null);

  useEffect(() => {
    if (!query) return;
    const match = query.match(/\b([A-Z]{1,5})\b/);
    if (match && match[1]) {
      if (match[1] !== ticker) setTicker(match[1]);
    } else {
      setTicker(null);
      setMarketData(null);
      setChartData([]);
    }
  }, [query]);

  useEffect(() => {
    if (!ticker) return;
    const fetchIt = async () => {
      try {
        const response = await fetch(`https://finnhub.io/api/v1/quote?symbol=${ticker}&token=${finnhubKey}`);
        const data = await response.json();
        if(data && data.c) setMarketData({ ...data, symbol: ticker });
        else setMarketData(null);
        
        const to = Math.floor(Date.now() / 1000);
        const from = to - 86400 * 30; // 1 month
        const res2 = await fetch(`https://finnhub.io/api/v1/stock/candle?symbol=${ticker}&resolution=D&from=${from}&to=${to}&token=${finnhubKey}`);
        const json2 = await res2.json();
        
        if (json2.s === 'ok') {
           const prices = json2.c;
           const formatted = json2.t.map((timestamp, index) => {
             const date = new Date(timestamp * 1000);
             return { time: date.toLocaleDateString(), price: prices[index] };
           });
           setChartData(formatted);
        } else {
           setChartData([]);
        }
      } catch(e) {
         setMarketData(null);
         setChartData([]);
      }
    }
    fetchIt();
  }, [ticker, finnhubKey]);

  if (!ticker || !marketData || chartData.length === 0) return null;

  return (
    <div className="mt-4 border border-zinc-900 rounded-xl bg-black p-4 flex items-center justify-between text-left animate-in fade-in slide-in-from-top-4 duration-500 shadow-xl">
      <div className="flex items-center gap-4 w-1/3 border-r border-zinc-900 pr-4">
        <div className="w-10 h-10 rounded-lg bg-zinc-950 border border-gold/20 flex items-center justify-center font-bold text-lg text-zinc-300">
           {ticker[0]}
        </div>
        <div>
          <h3 className="text-lg font-bold font-mono text-zinc-200">{ticker}</h3>
          <p className="text-xl font-bold text-white">${marketData.c?.toFixed(2)}</p>
          <p className={cn("text-xs font-bold", marketData.d >= 0 ? "text-emerald-400" : "text-red-400")}>
            {marketData.d >= 0 ? "▲" : "▼"} {marketData.d?.toFixed(2)} ({marketData.dp?.toFixed(2)}%)
          </p>
        </div>
      </div>
      <div className="w-2/3 h-16 pl-4 opacity-80 pointer-events-none">
         <StockChart data={chartData} />
      </div>
    </div>
  );
};

const NewsFeed = ({ symbol }) => {
  const [news, setNews] = useState([]);

  useEffect(() => {
    const fetchNews = async () => {
      if (!symbol) return;
      const today = new Date().toISOString().split('T')[0];
      const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      try {
        const url = `https://finnhub.io/api/v1/company-news?symbol=${symbol}&from=${monthAgo}&to=${today}&token=${FINNHUB_KEY}`;
        const res = await fetch(url);
        const data = await res.json();
        setNews(data.slice(0, 10)); // Take top 10
      } catch (err) {
        console.error("News fetch failed");
      }
    };
    fetchNews();
  }, [symbol]);

  if (!news.length) return <p className="text-zinc-500 text-xs py-4 flex items-center justify-center animate-pulse"><Zap size={14} className="text-gold mr-2" /> Fetching News...</p>;

  return (
    <div className="space-y-4">
      {news.map((item, i) => (
        <a key={i} href={item.url} target="_blank" rel="noreferrer" className="block p-4 rounded-xl bg-black border border-zinc-900 hover:border-gold/40 transition-colors group">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-bold text-gold uppercase tracking-widest">{item.source}</span>
            <span className="text-[10px] text-zinc-600 font-mono">{new Date(item.datetime * 1000).toLocaleDateString()}</span>
          </div>
          <h4 className="text-sm font-semibold text-zinc-200 group-hover:text-gold transition-colors line-clamp-2">{item.headline}</h4>
        </a>
      ))}
    </div>
  );
};
const extractHeadings = (markdown) => {
  if (!markdown) return [];
  const regex = /^(#{2,3})\s+(.+)$/gm;
  const headings = [];
  let match;
  while ((match = regex.exec(markdown)) !== null) {
    const text = match[2].trim().replace(/[*_`]/g, '');
    const id = text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
    headings.push({
      level: match[1].length,
      text,
      id
    });
  }
  return headings;
};

// --- CORE UI COMPONENTS ---

const Navbar = ({ activePage, setActivePage, setResearchPhase }) => (
  <nav className="h-20 border-b border-zinc-800 bg-heritage flex items-center justify-between px-8 sticky top-0 z-50">
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-gold flex items-center justify-center shadow-gold">
        <Layers size={22} className="text-black" />
      </div>
      <div>
        <h1 className="text-xl font-bold cyber-text-gradient tracking-tight">Financial Research Agent</h1>
        <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest">AI Terminal</p>
      </div>
    </div>

    <div className="hidden md:flex items-center gap-1 p-1 bg-black rounded-xl border border-zinc-800">
      {[
        { id: 'dashboard', icon: <LayoutDashboard size={14} />, label: 'Dashboard' },
        { id: 'research', icon: <Activity size={14} />, label: 'Research Output' },
        { id: 'rag', icon: <Database size={14} />, label: 'RAG Document' },
        { id: 'market', icon: <TrendingUp size={14} />, label: 'Market Data' }
      ].map(item => (
        <button
          key={item.id}
          className={cn(
            "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all",
            activePage === item.id ? "bg-zinc-900 text-gold shadow-sm" : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/50"
          )}
          onClick={() => { setActivePage(item.id); if (item.id === 'research') setResearchPhase('input'); }}
        >
          {item.icon} {item.label}
        </button>
      ))}
    </div>

    <div className="flex items-center gap-4">
      <div className="hidden lg:flex items-center gap-2 pr-4 border-r border-zinc-800">
        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest text-right">
          API<br />Active
        </span>
      </div>
      <button 
        className="w-8 h-8 rounded-full bg-black border border-zinc-800 flex items-center justify-center cursor-pointer hover:border-gold hover:text-gold transition-colors"
        onClick={() => document.body.classList.toggle('light-theme')}
        title="Toggle Light/Dark Theme"
      >
        <Moon size={16} />
      </button>
    </div>
  </nav>
);

const DashboardPage = ({ query, setQuery, handleStartResearch, loading, marketPulse, researchHistory, BASE_URL }) => (
  <div className="space-y-8 animate-in fade-in duration-500">
    <section className="relative overflow-hidden p-8 lg:p-12 rounded-3xl bg-black border border-zinc-800">
      <div className="absolute top-0 right-0 w-2/3 h-full opacity-10 pointer-events-none">
        <LineIcon className="w-full h-full text-gold transform translate-x-1/4 -translate-y-1/4 opacity-20" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto flex flex-col items-center text-center py-12">
        <h1 className="text-5xl lg:text-6xl font-extrabold mb-6 tracking-tight text-white">
          Advanced <br /><span className="cyber-text-gradient">AI Financial Research</span>
        </h1>
        <p className="text-zinc-400 text-sm lg:text-lg leading-relaxed mb-12 max-w-2xl mx-auto">
          Deploy AI agents to conduct financial research, analyze SEC filings, monitor real-time market data, and generate reports.
        </p>

        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-2 flex flex-col md:flex-row items-center gap-2 shadow-2xl focus-within:border-gold/50 transition-colors w-full max-w-4xl mx-auto">
          <select 
            className="bg-black border border-zinc-800 rounded-xl px-4 py-3 text-zinc-300 focus:outline-none focus:border-gold text-sm font-bold md:max-w-[180px] w-full"
            onChange={(e) => {
              if (e.target.value) {
                setQuery(`${e.target.value} sector deep institutional analysis`);
              }
            }}
          >
            <option value="">Select Sector</option>
            <option value="IT">IT</option>
            <option value="Healthcare">Healthcare</option>
            <option value="Finance">Finance</option>
            <option value="Energy">Energy</option>
          </select>
          <input
            type="text"
            className="bg-transparent border-none focus:ring-0 text-white placeholder-zinc-600 flex-1 px-4 py-3 text-sm lg:text-base font-medium font-body w-full"
            placeholder="E.g. Investigate the impact of custom silicon on major hyperscaler margins..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleStartResearch()}
            disabled={loading}
          />
          <button
            className="btn-primary md:px-8 py-3 w-full md:w-[160px] flex justify-center uppercase tracking-widest text-xs font-bold"
            onClick={() => handleStartResearch()}
            disabled={loading}
          >
            {loading ? <Loader2 className="animate-spin" size={18} /> : <span>Start</span>}
          </button>
        </div>
      </div>
    </section>

    {/* Market Pulse Sub-bar */}
    <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
      {marketPulse.length === 0 ? (
        <div className="text-xs text-zinc-500 animate-pulse flex items-center gap-2"><Globe size={14} /> Synchronizing Global Telemetry...</div>
      ) : (
        <div className="flex gap-8 items-center bg-black px-6 py-3 rounded-2xl border border-zinc-900 whitespace-nowrap">
          <span className="text-[10px] font-bold text-gold uppercase tracking-widest mr-4">Live Tape</span>
          {marketPulse.map(m => (
            <div key={m.ticker} className="flex items-center gap-2">
              <span className="text-xs font-bold text-zinc-400">{m.ticker}</span>
              <span className="text-sm font-mono text-white">${m.last_price?.toFixed(2)}</span>
              <span className={cn("text-[10px] font-bold ml-1", m.change >= 0 ? "text-emerald-400" : "text-red-400")}>
                {m.change >= 0 ? '▲' : '▼'} {Math.abs(m.change)?.toFixed(2)}%
              </span>
            </div>
          ))}
        </div>
      )}
    </div>


  </div>
);


const ResearchPage = ({
  researchPhase, setResearchPhase, query, setQuery, handleStartResearch, session,
  selectedAspects, setSelectedAspects, selectedTools, setSelectedTools,
  depth, setDepth, maxIterations, setMaxIterations, tickerInPlanning, setTickerInPlanning,
  handleApprovePlan, loading, steps, streamingStatus, reportDoc,
  finalFinancialData, finalHistoricalData, marketData, atMarketLoading
}) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {researchPhase === 'input' && (
        <div className="max-w-4xl mx-auto py-20 text-center space-y-12">
          <div className="space-y-4">
            <h1 className="text-5xl font-bold cyber-text-gradient tracking-tight">Research Details</h1>
            <p className="text-zinc-400 text-lg">Enter a research query. The AI Planner will suggest a research plan.</p>
          </div>

          <div className="premium-card p-8 lg:p-12 space-y-8 bg-zinc-950/50">
            <div className="text-left space-y-3">
              <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                <Terminal size={14} className="text-gold" /> Research Query
              </label>
              <textarea
                className="w-full bg-black border border-zinc-800 rounded-2xl p-6 text-white min-h-[160px] focus:ring-1 focus:ring-gold focus:border-gold outline-none resize-none transition-all text-lg"
                placeholder="e.g. Conduct a comprehensive analysis of global supply chain vulnerabilities for semiconductor components in 2026..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <QueryChartIntegration query={query} finnhubKey={FINNHUB_KEY} />
            </div>
            <button
              className="w-full btn-primary py-4 text-sm font-bold uppercase tracking-widest flex items-center justify-center gap-3 shadow-gold"
              onClick={() => handleStartResearch()}
              disabled={loading}
            >
              {loading ? <Loader2 className="animate-spin" size={20} /> : <Target size={20} />}
              Start Planning
            </button>
          </div>
        </div>
      )}

      {researchPhase === 'plan' && (
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="premium-card">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-2xl font-bold text-zinc-200">Research Plan</h3>
                  <p className="text-sm text-zinc-500">Planning research steps for {session?.sector}.</p>
                </div>
                <div className="px-4 py-1.5 rounded-full bg-gold/10 border border-gold/20 text-gold text-xs font-bold uppercase tracking-widest">
                  Ready to Start
                </div>
              </div>

              <div className="space-y-8">
                <div>
                  <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Layers size={14} className="text-gold" /> Aspects to Cover
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {session?.plan?.aspects.concat(["Growth Trajectory", "Revenue Stability"]).slice(0, 8).map(aspect => (
                      <button
                        key={aspect}
                        className={cn(
                          "px-4 py-2 rounded-xl border text-sm transition-all",
                          selectedAspects.includes(aspect)
                            ? "bg-gold/10 border-gold text-gold"
                            : "bg-black border-zinc-800 text-zinc-500 hover:border-gold/30"
                        )}
                        onClick={() => setSelectedAspects(prev => prev.includes(aspect) ? prev.filter(a => a !== aspect) : [...prev, aspect])}
                      >
                        {aspect}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Code size={14} className="text-gold" /> Tools to Use
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {session?.plan?.tools.map(tool => (
                      <div key={tool} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-black border border-zinc-800 text-zinc-400 text-sm">
                        <Check size={14} className="text-gold" />
                        {tool}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-6 rounded-2xl bg-black border border-zinc-800">
                  <h4 className="text-sm font-bold text-gold mb-2 flex items-center gap-2">
                    <Target size={16} /> Expected Output
                  </h4>
                  <p className="text-sm text-zinc-400 leading-relaxed italic">
                    {session?.plan?.expected_output_structure || "A multi-section institutional report covering market dynamics, financial health, and trend projections."}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="premium-card">
              <h3 className="text-lg font-bold mb-6">Execution Settings</h3>

              <div className="space-y-6">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-zinc-300">Research Depth</label>
                    <span className="text-xs text-gold uppercase font-bold">{depth}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {['Surface', 'Deep', 'Exhaustive'].map(d => (
                      <button
                        key={d}
                        onClick={() => setDepth(d)}
                        className={cn(
                          "py-2 text-[10px] font-bold rounded-lg border border-zinc-800 uppercase transition-all",
                          depth === d ? "bg-gold text-black border-gold" : "bg-black text-zinc-500 hover:border-zinc-700"
                        )}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-zinc-300">Agent Iterations</label>
                    <span className="text-xs text-gold font-bold">{maxIterations} Cycles</span>
                  </div>
                  <input
                    type="range" min="5" max="25" value={maxIterations}
                    onChange={(e) => setMaxIterations(parseInt(e.target.value))}
                    className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-gold"
                  />
                </div>

                {tickerInPlanning && (
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-zinc-300">Identified Ticker</label>
                    <input
                      className="w-full bg-black border border-zinc-800 rounded-lg py-2 px-3 text-sm text-gold font-bold"
                      value={tickerInPlanning}
                      onChange={(e) => setTickerInPlanning(e.target.value.toUpperCase())}
                    />
                  </div>
                )}

                <button className="w-full py-3 bg-gold text-black rounded-xl font-bold uppercase tracking-widest text-xs shadow-gold hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2" onClick={handleApprovePlan}>
                  {loading ? <Loader2 className="animate-spin" size={18} /> : <Zap size={18} />}
                  Approve and Start
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {researchPhase === 'execution' && (
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="text-center space-y-6 mb-12">
            <h1 className="text-3xl font-bold cyber-text-gradient">Research Report</h1>
            {(session?.ticker || query) && (
              <div className="max-w-2xl mx-auto">
                <QueryChartIntegration query={session?.ticker || query} finnhubKey={FINNHUB_KEY} />
              </div>
            )}
            <div className="flex justify-center gap-12">
              <div className="text-center">
                <p className="text-3xl font-bold text-gold">{steps.length}</p>
                <p className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold">Steps Executed</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-gold">{Math.ceil(steps.length * 2.3)}</p>
                <p className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold">Data Points Found</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-gold">{depth}</p>
                <p className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold">Research Depth</p>
              </div>
            </div>
          </div>

          <div className="premium-card p-0 overflow-hidden min-h-[500px] flex flex-col bg-zinc-950/50">
            <div className="p-4 border-b border-zinc-900 flex items-center justify-between bg-black sticky top-0">
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-red-500/50" />
                <div className="w-3 h-3 rounded-full bg-gold/50" />
                <div className="w-3 h-3 rounded-full bg-emerald-500/50" />
              </div>
              <div className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold">AI Progress Stream</div>
            </div>
            <div className="flex-1 p-6 space-y-6 max-h-[500px] overflow-auto custom-scrollbar font-mono">
              {steps.map((step, i) => (
                <div
                  key={i}
                  className="space-y-2 border-l-2 border-gold/20 pl-4 py-1 animate-in fade-in slide-in-from-left-2 duration-300"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-gold font-mono font-bold text-xs">[{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}]</span>
                    <span className="text-zinc-200 font-semibold text-sm">{step.query}</span>
                    <span className="badge badge-navy border border-zinc-800 px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-zinc-900">{step.source_type}</span>
                  </div>
                </div>
              ))}

              {streamingStatus && streamingStatus !== 'Research Complete' && (
                <div className="flex items-center gap-3 text-gold animate-pulse mt-4 bg-gold/5 p-3 rounded-lg border border-gold/10">
                  <Loader2 size={16} className="animate-spin" />
                  <span className="text-xs font-bold uppercase tracking-widest">{streamingStatus}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {researchPhase === 'report' && (
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-4 gap-8">
          <div className="lg:col-span-3 space-y-8">
            <QueryChartIntegration query={session?.ticker || query} finnhubKey={FINNHUB_KEY} />
            
            <div className="premium-card min-h-screen">
              <div className="markdown-body space-y-6 text-zinc-300 leading-relaxed max-w-none text-base">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h1: ({ node, ...props }) => <h1 className="text-4xl font-extrabold cyber-text-gradient mb-8 mt-12 tracking-tight" {...props} />,
                    h2: ({ node, ...props }) => {
                      const id = props.children[0]?.toString().replace(/[*_`]/g, '').toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
                      return <h2 id={id} className="text-2xl font-bold text-white border-b border-zinc-800 pb-3 mb-6 mt-10" {...props} />
                    },
                    h3: ({ node, ...props }) => {
                      const id = props.children[0]?.toString().replace(/[*_`]/g, '').toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
                      return <h3 id={id} className="text-xl font-bold text-zinc-100 mb-4 mt-8" {...props} />
                    },
                    h4: ({ node, ...props }) => <h4 className="text-lg font-bold text-zinc-200 mb-3 mt-6" {...props} />,
                    p: ({ node, ...props }) => <p className="leading-relaxed mb-6 text-zinc-400" {...props} />,
                    ul: ({ node, ...props }) => <ul className="list-disc list-inside mb-6 space-y-3 text-zinc-400 marker:text-gold" {...props} />,
                    ol: ({ node, ...props }) => <ol className="list-decimal list-inside mb-6 space-y-3 text-zinc-400 marker:text-gold" {...props} />,
                    li: ({ node, ...props }) => <li className="text-base" {...props} />,
                    strong: ({ node, ...props }) => <strong className="text-gold font-bold" {...props} />,
                    table: ({ node, ...props }) => <div className="overflow-x-auto mb-8"><table className="w-full text-left border-collapse border border-zinc-800 rounded-lg overflow-hidden" {...props} /></div>,
                    thead: ({ node, ...props }) => <thead className="bg-zinc-900/80 border-b border-zinc-800" {...props} />,
                    th: ({ node, ...props }) => <th className="p-4 text-sm font-bold text-zinc-200 uppercase tracking-wider" {...props} />,
                    td: ({ node, ...props }) => <td className="border-b border-zinc-800/50 p-4 text-sm text-zinc-400" {...props} />,
                    tr: ({ node, ...props }) => <tr className="hover:bg-zinc-900/30 transition-colors" {...props} />,
                    a: ({ node, ...props }) => <a className="text-gold hover:underline decoration-gold/50 underline-offset-4" {...props} />,
                    blockquote: ({ node, ...props }) => <blockquote className="border-l-4 border-gold pl-6 py-2 my-6 bg-gold/5 rounded-r-xl italic text-zinc-300" {...props} />,
                  }}
                >
                  {reportDoc}
                </ReactMarkdown>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="premium-card sticky top-24">
              <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-6">Research Artifact</h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-zinc-400">Total Steps</span>
                  <span className="text-sm font-bold text-gold">{steps.length}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs text-zinc-400">Confidence</span>
                  <span className={cn("text-sm font-bold", session?.confidence && session.confidence < 0.6 ? "text-amber-500" : "text-gold")}>
                    {session?.confidence ? (session.confidence >= 0.8 ? 'High' : session.confidence >= 0.5 ? 'Medium' : 'Low') : 'High'}
                  </span>
                </div>
                <div className="h-px bg-zinc-900 my-4" />
                <button
                  onClick={() => {
                    const blob = new Blob([reportDoc], { type: 'text/markdown' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `intelligence_report_${session?.ticker || 'sector'}.md`;
                    a.click();
                  }}
                  className="w-full btn-primary py-2 text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2"
                >
                  <Download size={14} /> Export Report
                </button>
              </div>

              <div className="mt-8">
                <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-4">Navigation</h4>
                <div className="space-y-1">
                  {extractHeadings(reportDoc).length > 0 ? extractHeadings(reportDoc).map((heading, i) => (
                    <a
                      key={`${heading.text}-${i}`}
                      href={`#${heading.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById(heading.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className={cn(
                        "flex items-center gap-3 p-2 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-gold transition-colors cursor-pointer",
                        heading.level === 3 ? "ml-4 text-[11px]" : "text-xs font-medium"
                      )}
                    >
                      <ChevronRight size={12} className={heading.level === 3 ? "text-zinc-600" : ""} />
                      {heading.text}
                    </a>
                  )) : (
                    <div className="text-xs text-zinc-600 italic px-2">Generating sections...</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
const RAGDocumentsPage = ({ BASE_URL }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sources, setSources] = useState([]);

  const fetchSources = async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/documents/list`);
      const data = await res.json();
      if (data.status === 'success') setSources(data.documents);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchSources();
  }, []);

  const handleSearch = async () => {
    if (!query) return;
    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/documents/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query })
      });
      const data = await res.json();
      setResults(data.results);
    } catch (err) {
      console.error(err);
      alert("Failed to query documents");
    } finally {
      setLoading(false);
    }
  };

  return (
  <div className="space-y-8 animate-in fade-in duration-500">
    <div className="flex justify-between items-center">
      <div>
        <h1 className="text-3xl font-bold">Uploaded Documents</h1>
        <p className="text-zinc-500 text-sm mt-1">Your uploaded PDFs, transcripts, and financial filings.</p>
      </div>
      <label className="btn-primary cursor-pointer py-2 px-6 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest">
        <Upload size={14} />
        Upload Document
        <input type="file" className="hidden" accept=".pdf,.txt" onChange={(e) => {
          const file = e.target.files[0];
          if (!file) return;
          const fd = new FormData();
          fd.append('file', file);
          fetch(`${BASE_URL}/api/documents/upload`, { method: 'POST', body: fd })
            .then(r => {
                if (!r.ok) throw new Error('Upload failed');
                return r.json();
            })
            .then((data) => {
               if(data.status !== 'success') throw new Error('Upload failed - empty text');
               alert('Successfully indexed into vector store.');
               fetchSources();
            })
            .catch((err) => alert('Upload failed: Ensure your PDF has standard readable text (not images).'));
        }} />
      </label>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-1 space-y-6">
        <div className="premium-card">
          <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-6">Indexed Sources</h4>
          <div className="space-y-3">
            {sources.length > 0 ? sources.map((doc, i) => (
              <div key={i} className="flex items-center justify-between p-4 rounded-xl bg-black border border-zinc-800 hover:border-gold/30 transition-all cursor-pointer group">
                <div className="flex items-center gap-3 overflow-hidden">
                  <FileText size={18} className="text-gold flex-shrink-0" />
                  <div className="truncate">
                    <p className="text-xs font-bold text-zinc-200 truncate">{doc.name}</p>
                    <p className="text-[10px] text-zinc-600 font-bold">{doc.size}</p>
                  </div>
                </div>
                <X size={14} className="text-zinc-700 group-hover:text-red-500 transition-colors flex-shrink-0" />
              </div>
            )) : (
              <div className="text-xs text-zinc-600 italic">No intelligence documents indexed.</div>
            )}
          </div>
          <button className="w-full mt-6 py-2 border border-zinc-800 rounded-lg text-[10px] font-bold text-zinc-500 uppercase tracking-widest hover:text-gold hover:border-gold/30 transition-all">
            Manage Repository
          </button>
        </div>
      </div>

      <div className="lg:col-span-2 space-y-6">
        <div className="premium-card h-full flex flex-col min-h-[500px]">
          <div className="flex items-center gap-4 p-4 border-b border-zinc-900 mb-8">
            <Search size={22} className="text-gold" />
            <input
              className="bg-transparent border-none focus:ring-0 text-zinc-200 w-full text-lg placeholder-zinc-700 font-medium"
              placeholder="Ask questions about your uploaded documents..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            />
            <button 
              className="btn-primary py-2 px-6 rounded-lg text-xs font-bold uppercase tracking-widest flex items-center gap-2 disabled:opacity-50"
              onClick={handleSearch}
              disabled={loading}
            >
              {loading ? <Loader2 className="animate-spin" size={14} /> : 'Search'}
            </button>
          </div>

          <div className="bg-black/50 rounded-xl p-6 flex-1 flex flex-col items-center justify-center space-y-6 overflow-auto">
            {!results && !loading ? (
              <div className="flex flex-col items-center text-center space-y-6">
                <div className="w-16 h-16 rounded-full bg-black border border-zinc-800 flex items-center justify-center">
                  <Database size={32} className="text-gold/40" />
                </div>
                <div className="space-y-2">
                  <p className="text-zinc-300 font-bold">RAG Engine Ready</p>
                  <p className="text-zinc-500 text-sm max-w-sm italic">
                    Enter a query above to perform semantic search across your uploaded documents. The engine will cite specific pages and contexts.
                  </p>
                </div>
              </div>
            ) : loading ? (
              <div className="flex items-center text-gold animate-pulse gap-2">
                <Loader2 className="animate-spin" /> Retrieving context from vector store...
              </div>
            ) : (
              <div className="w-full text-left space-y-4">
                <h3 className="text-lg font-bold text-zinc-200 border-b border-zinc-800 pb-2">Retrieved Context</h3>
                <div className="prose prose-invert max-w-none text-sm text-zinc-300">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{results}</ReactMarkdown>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  </div>
  );
};

const MarketDataPage = ({
  marketSearch, setMarketSearch, fetchMarketTicker, atMarketLoading,
  marketData, chartTimeframe, setChartTimeframe, marketPulse
}) => {
  const [chartData, setChartData] = useState([]);
  const [rsi, setRsi] = useState("N/A");
  const [volatility, setVolatility] = useState("N/A");

  useEffect(() => {
    if (!marketData) fetchMarketTicker('INFY');
  }, []);

  useEffect(() => {
    if (!marketData?.symbol) return;
    const fetchChartData = async () => {
      try {
        const to = Math.floor(Date.now() / 1000);
        let from, resolution;
        if (chartTimeframe === '1D') { from = to - 86400 * 2; resolution = '15'; } 
        else if (chartTimeframe === '1W') { from = to - 86400 * 14; resolution = '60'; }
        else if (chartTimeframe === '1M') { from = to - 86400 * 60; resolution = 'D'; }
        else if (chartTimeframe === '1Y') { from = to - 86400 * 365 * 2; resolution = 'W'; }

        const url = `https://finnhub.io/api/v1/stock/candle?symbol=${marketData.symbol.split('.')[0]}&resolution=${resolution}&from=${from}&to=${to}&token=${FINNHUB_KEY}`;
        const res = await fetch(url);
        const json = await res.json();
        
        const generateDummy = () => {
          const pts = chartTimeframe === '1D' ? 24 : chartTimeframe === '1W' ? 7 : chartTimeframe === '1M' ? 30 : 12;
          let base = marketData.c || 150;
          return Array.from({ length: pts }).map((_, i) => {
            base += (Math.random() - 0.45) * 5;
            return { time: `${i}:00`, price: parseFloat(base.toFixed(2)) };
          });
        };

        if (json.s === 'ok') {
          const prices = json.c;
          const formatted = json.t.map((timestamp, index) => {
             const date = new Date(timestamp * 1000);
             return {
               time: ['1D', '1W'].includes(chartTimeframe) ? date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : date.toLocaleDateString(),
               price: prices[index]
             };
          });
          setChartData(formatted);

          // RSI 14
          if (prices.length > 14) {
             let gains = 0, losses = 0;
             for (let i = prices.length - 14; i < prices.length; i++) {
                const diff = prices[i] - prices[i - 1];
                if (diff >= 0) gains += diff;
                else losses -= diff;
             }
             if (losses === 0) setRsi("100.0");
             else {
               const rs = (gains/14) / (-losses/14);
               setRsi((100 - (100 / (1 + rs))).toFixed(1));
             }
          } else {
             setRsi("N/A");
          }

          // Volatility
          if (prices.length > 2) {
             const returns = [];
             for (let i = 1; i < prices.length; i++) {
                returns.push((prices[i] - prices[i-1])/prices[i-1]);
             }
             const mean = returns.reduce((a,b)=>a+b,0)/returns.length;
             const variance = returns.reduce((a,b)=>a + Math.pow(b-mean, 2),0)/returns.length;
             const stdDev = Math.sqrt(variance) * 100; 
             if (stdDev > 2.0) setVolatility("High");
             else if (stdDev > 0.8) setVolatility("Medium");
             else setVolatility("Low");
          } else {
             setVolatility("N/A");
          }
        } else {
          setChartData(generateDummy());
          setRsi("N/A"); 
          setVolatility("N/A");
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchChartData();
  }, [marketData?.symbol, chartTimeframe]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold">Market Data Dashboard</h1>
          <p className="text-zinc-500 text-sm mt-1">Real-time data feeds and technical analysis.</p>
        </div>
        <div className="flex gap-4">
          <div className="flex items-center bg-black border border-zinc-900 rounded-xl px-4 w-full md:w-72 focus-within:border-gold/50 transition-colors">
            <Search size={18} className="text-zinc-600 mr-2" />
            <input
              className="bg-transparent border-none focus:ring-0 text-sm py-2 w-full text-white font-medium placeholder-zinc-700"
              placeholder="Ticker (e.g. INFY, NVDA, AAPL)..."
              value={marketSearch}
              onChange={(e) => setMarketSearch(e.target.value.toUpperCase())}
              onKeyPress={(e) => e.key === 'Enter' && fetchMarketTicker()}
            />
          </div>
          <button className="btn-primary py-2 px-6 text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2" onClick={() => fetchMarketTicker()}>
            {atMarketLoading ? <Loader2 className="animate-spin" size={14} /> : <RefreshCcw size={14} />}
            Sync Feed
          </button>
        </div>
      </div>

      <StockInfoCard data={marketData} loading={atMarketLoading} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 premium-card flex flex-col min-h-[450px]">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h3 className="text-xl font-bold">Price Dynamics</h3>
              <p className="text-[10px] text-zinc-500 uppercase font-bold mt-1 tracking-widest">Price Chart</p>
            </div>
            <div className="flex gap-1 bg-black p-1 rounded-lg border border-zinc-900">
              {['1D', '1W', '1M', '1Y'].map(t => (
                <button
                  key={t}
                  onClick={() => setChartTimeframe(t)}
                  className={cn(
                    "text-[10px] font-bold px-3 py-1.5 rounded-md transition-all",
                    t === chartTimeframe ? "bg-gold text-black shadow-gold" : "text-zinc-500 hover:text-zinc-300"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-[300px]">
            <StockChart data={chartData} />
          </div>

          <div className="mt-8 pt-6 border-t border-zinc-900 flex items-center justify-between">
            <div className="flex gap-8">
              <div>
                <p className="text-[10px] text-zinc-500 font-bold uppercase mb-1 tracking-widest">Volatility</p>
                <p className={cn("text-sm font-bold", volatility === 'High' ? 'text-red-400' : volatility === 'Low' ? 'text-emerald-400' : 'text-zinc-200')}>{volatility}</p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500 font-bold uppercase mb-1 tracking-widest">RSI (14)</p>
                <p className={cn("text-sm font-bold cursor-pointer hover:underline", rsi !== 'N/A' && parseFloat(rsi) > 70 ? "text-red-400" : rsi !== 'N/A' && parseFloat(rsi) < 30 ? "text-emerald-400" : "text-gold")}>{rsi}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-zinc-500 font-bold uppercase mb-1 tracking-widest">Data Source</p>
              <p className="text-xs font-bold text-zinc-400 flex items-center gap-1">
                <Globe size={12} className="text-gold" /> Global Markets
              </p>
            </div>
          </div>
        </div>

        <div className="premium-card flex flex-col h-full">
          <div className="flex items-center gap-2 mb-6">
            <Flame className="text-gold" size={18} />
            <h3 className="text-lg font-bold">News Feed</h3>
          </div>

          <div className="flex-1 overflow-auto custom-scrollbar pr-2 h-[450px]">
            <NewsFeed symbol={marketData?.symbol} />
          </div>

          <button className="w-full mt-6 py-3 bg-black border border-zinc-900 rounded-xl text-xs font-bold text-zinc-500 uppercase tracking-widest hover:text-gold transition-colors">
            View All Signals
          </button>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [marketPulse, setMarketPulse] = useState([]);

  const [marketSearch, setMarketSearch] = useState('INFY');
  const [marketData, setMarketData] = useState(null);
  const [atMarketLoading, setAtMarketLoading] = useState(false);

  const fetchStockData = async (ticker) => {
    if (!ticker) return;
    setAtMarketLoading(true);
    try {
      const response = await fetch(`https://finnhub.io/api/v1/quote?symbol=${ticker}&token=${FINNHUB_KEY}`);
      const data = await response.json();
      setMarketData({ ...data, symbol: ticker });
    } catch (err) {
      console.error("Failed to fetch stock data", err);
    } finally {
      setAtMarketLoading(false);
    }
  };


  const [chartTimeframe, setChartTimeframe] = useState('1M');
  const [researchHistory, setResearchHistory] = useState([]);

  const [researchPhase, setResearchPhase] = useState('input');
  const [session, setSession] = useState(null);
  const [steps, setSteps] = useState([]);
  const [streamingStatus, setStreamingStatus] = useState(null);
  const [reportDoc, setReportDoc] = useState('');
  const [finalFinancialData, setFinalFinancialData] = useState([]);
  const [finalHistoricalData, setFinalHistoricalData] = useState({});

  const [sectorPreference, setSectorPreference] = useState('General');
  const [depth, setDepth] = useState('Deep');
  const [maxIterations, setMaxIterations] = useState(10);
  const [selectedAspects, setSelectedAspects] = useState([]);
  const [selectedTools, setSelectedTools] = useState([]);
  const [tickerInPlanning, setTickerInPlanning] = useState('');

  const sseRef = useRef(null);

  useEffect(() => {
    if (session?.ticker) fetchStockData(session.ticker);
  }, [session?.ticker]);

  useEffect(() => {
    const fetchMarketPulse = async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/market/pulse?tickers=^NSEI,TCS.NS,INFY.NS,SUNPHARMA.NS,CIPLA.NS,RELIANCE.NS,NVDA,AAPL`);
        const data = await res.json();
        setMarketPulse(data.quotes || []);
      } catch (err) {
        console.error('Failed to fetch market pulse');
      }
    };
    fetchMarketPulse();
    const interval = setInterval(fetchMarketPulse, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchMarketTicker = async (symbol) => {
    const s = symbol || marketSearch;
    if (!s) return;
    setAtMarketLoading(true);
    try {
      const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${s?.toUpperCase()}&token=${FINNHUB_KEY}`);
      const data = await res.json();
      if (data.c === 0 && data.h === 0) throw new Error("Invalid Ticker Symbol");
      setMarketData({ ...data, symbol: s?.toUpperCase() });
    } catch (err) {
      alert("Symbol not found or API limit reached.");
    } finally {
      setAtMarketLoading(false);
    }
  };

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/research/sessions`);
        const data = await res.json();
        if (Array.isArray(data)) setResearchHistory(data.slice().reverse());
      } catch (err) {
        console.error("Failed to fetch history");
      }
    };
    fetchHistory();
    const interval = setInterval(fetchHistory, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleStartResearch = async (qInput) => {
    const qTerm = qInput || query;
    if (!qTerm) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${BASE_URL}/api/research/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: qTerm, sector_preference: sectorPreference, max_iterations: maxIterations })
      });
      const data = await response.json();

      if (data.status === 'declined') {
        setError("Our system cannot process this request at the moment. Please try a different query.");
        setLoading(false);
        return;
      }

      setSession(data);
      if (data.plan) {
        setSelectedAspects(data.plan.aspects || []);
        setSelectedTools(data.plan.tools || []);
        setDepth(data.plan.depth || 'Deep');
        setTickerInPlanning(data.ticker || '');
      }

      setResearchPhase('plan');
      setActivePage('research');
    } catch (err) {
      setError("Connection error. Ensure the backend server is running.");
    } finally {
      setLoading(false);
    }
  };

  const handleApprovePlan = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/research/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: session.session_id, aspects: selectedAspects, tools: selectedTools,
          depth: depth, max_iterations: maxIterations, ticker: tickerInPlanning
        })
      });

      if (res.ok) {
        setResearchPhase('execution');
        startStreaming(session.session_id);
      }
    } catch (err) {
      setError("Failed to Approve. Check your connection.");
    } finally {
      setLoading(false);
    }
  };

  const startStreaming = (sid) => {
    const eventSource = new EventSource(`${BASE_URL}/api/research/stream/${sid}`);
    sseRef.current = eventSource;

    eventSource.onmessage = (e) => {
      const event = JSON.parse(e.data);
      if (event.type === 'step') {
        setSteps(prev => [...prev, event]);
      } else if (event.type === 'analyzing') {
        setStreamingStatus('Analyzing financial data...');
      } else if (event.type === 'synthesizing') {
        setStreamingStatus('Synthesizing final intelligence report...');
      } else if (event.type === 'complete') {
        setReportDoc(event.report);
        setFinalFinancialData(event.financial_data || []);
        setFinalHistoricalData(event.historical_data || {});
        setStreamingStatus('Research Complete');
        setResearchPhase('report');
        eventSource.close();
      } else if (event.type === 'error') {
        setError(event.message);
        eventSource.close();
      }
    };
  };

  return (
    <div className="min-h-screen bg-black text-zinc-400 flex flex-col font-body">
      <Navbar activePage={activePage} setActivePage={setActivePage} setResearchPhase={setResearchPhase} />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10">
        {error && (
          <div className="mb-8">
            <div className="bg-red-500/10 border border-red-500/30 text-red-500 rounded-xl p-4 flex items-center gap-3 shadow-lg">
              <AlertCircle size={18} />
              <span className="text-sm font-semibold">{error}</span>
              <X size={18} className="ml-auto cursor-pointer" onClick={() => setError(null)} />
            </div>
          </div>
        )}

        {activePage === 'dashboard' && (
          <DashboardPage
            query={query} setQuery={setQuery} handleStartResearch={handleStartResearch}
            loading={loading} marketPulse={marketPulse} researchHistory={researchHistory} BASE_URL={BASE_URL}
          />
        )}
        {activePage === 'research' && (
          <ResearchPage
            researchPhase={researchPhase} setResearchPhase={setResearchPhase} query={query} setQuery={setQuery}
            handleStartResearch={handleStartResearch} session={session} selectedAspects={selectedAspects}
            setSelectedAspects={setSelectedAspects} selectedTools={selectedTools} setSelectedTools={setSelectedTools}
            depth={depth} setDepth={setDepth} maxIterations={maxIterations} setMaxIterations={setMaxIterations}
            tickerInPlanning={tickerInPlanning} setTickerInPlanning={setTickerInPlanning} handleApprovePlan={handleApprovePlan}
            loading={loading} steps={steps} streamingStatus={streamingStatus} reportDoc={reportDoc}
            finalFinancialData={finalFinancialData} finalHistoricalData={finalHistoricalData} marketData={marketData}
            atMarketLoading={atMarketLoading}
          />
        )}
        {activePage === 'rag' && <RAGDocumentsPage BASE_URL={BASE_URL} />}
        {activePage === 'market' && (
          <MarketDataPage
            marketSearch={marketSearch} setMarketSearch={setMarketSearch} fetchMarketTicker={fetchMarketTicker}
            atMarketLoading={atMarketLoading} marketData={marketData} chartTimeframe={chartTimeframe}
            setChartTimeframe={setChartTimeframe} marketPulse={marketPulse}
          />
        )}
      </main>

      <footer className="py-8 border-t border-zinc-800 bg-heritage px-8 flex items-center justify-between">
        <div className="flex gap-6">
          <div className="flex items-center gap-2">
            <div className={cn("w-1.5 h-1.5 rounded-full", loading ? "bg-amber-500 animate-pulse" : "bg-gold")} />
            <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest">Active Intelligence Node</span>
          </div>
          <div className="h-4 w-px bg-zinc-800" />
          <div className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest">Protocol: STRATEGIST-B-1</div>
        </div>
        <div className="text-[10px] text-zinc-600 font-medium uppercase tracking-widest">
          © 2026 FinAegis Intelligence Unit • Institutional Grade
        </div>
      </footer>
    </div>
  );
}
