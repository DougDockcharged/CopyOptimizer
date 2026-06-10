import { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Zap, 
  Send,
  Loader2,
  Copy,
  Hash,
  Search,
  BarChart3,
  CheckCircle2,
  User,
  Bot,
  Sun,
  Moon,
  ClipboardList,
  Database,
  Layout,
  TrendingUp,
  EyeOff,
  Layers,
  Gauge,
  Upload,
  Pencil,
  X,
  Check
} from 'lucide-react';
import { generateAmazonListing, getConciergeStep, generateMadeUpData } from './lib/anthropic';
import { parseKeywords, cn } from './lib/utils';
import { ProductData, ListingSections, ChatMessage, Keyword } from './types';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';

import { saveLead } from './lib/firebase';
import { Logo } from './components/Logo';
import { IntakePhotoStep } from './components/IntakePhotoStep';
import type { PhotoExtraction } from './lib/anthropic';
import AdminPage from './AdminPage';

export default function App() {
  if (window.location.pathname === '/secret-admin-portal') {
    return <AdminPage />;
  }
  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingResult, setIsGeneratingResult] = useState(false);
  const [productData, setProductData] = useState<ProductData>({
    brandName: '',
    productName: '',
    competitorAsin: '',
    primaryProblem: '',
    uniqueSolution: '',
    targetAudience: '',
    useCase: '',
    compatibility: '',
    keyFeatures: [],
    keywordList: [],
    email: ''
  });
  const [hasSuppliedEmail, setHasSuppliedEmail] = useState(false);
  const [selectedSuggestions, setSelectedSuggestions] = useState<string[]>([]);
  const [listing, setListing] = useState<ListingSections | null>(null);
  const [intakeResolved, setIntakeResolved] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('momentum-theme');
      if (saved === 'light' || saved === 'dark') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  });
  const chatEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [inputValue]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    localStorage.setItem('momentum-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleStart = () => {
    setShowChat(true);
  };

  const handleIntakeResolved = async (prefill: Partial<PhotoExtraction> | null) => {
    let updatedData = productData;
    if (prefill) {
      updatedData = {
        ...productData,
        productName: prefill.productName || productData.productName,
        primaryProblem: prefill.primaryProblem || productData.primaryProblem,
        uniqueSolution: prefill.uniqueSolution || productData.uniqueSolution,
        targetAudience: prefill.targetAudience || productData.targetAudience,
        useCase: prefill.useCase || productData.useCase,
        compatibility: prefill.compatibility || productData.compatibility,
        keyFeatures: prefill.keyFeatures && prefill.keyFeatures.length > 0 ? prefill.keyFeatures : productData.keyFeatures,
      };
      setProductData(updatedData);
    }
    setIntakeResolved(true);
    setIsLoading(true);
    try {
      const welcome = await getConciergeStep(updatedData);
      setMessages([welcome]);
    } catch (err: any) {
      console.error(err);
      setMessages([{ role: 'assistant', content: `I encountered an error starting the session: ${err.message || 'Unknown error'}. Please try refreshing the page.` }]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(scrollToBottom, [messages, isLoading, showChat]);

  const startEdit = (index: number) => {
    setEditingIndex(index);
    setEditValue(messages[index].content);
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditValue('');
  };

  const saveEdit = () => {
    if (editingIndex === null) return;
    const trimmed = editValue.trim();
    if (!trimmed) {
      cancelEdit();
      return;
    }

    // Find the assistant question that came right before this user answer.
    // That assistant message holds the `field` this answer was meant for.
    const assistantBefore = messages.slice(0, editingIndex).reverse().find(m => m.role === 'assistant');
    const field = assistantBefore?.field;

    if (field) {
      const updated: ProductData = { ...productData };
      if (field === 'keyFeatures') {
        // keyFeatures is an append-list; we replace only the last entry
        // that matches the old answer.
        const oldAnswer = messages[editingIndex].content;
        const idx = updated.keyFeatures.lastIndexOf(oldAnswer);
        if (idx >= 0) {
          updated.keyFeatures = [...updated.keyFeatures];
          updated.keyFeatures[idx] = trimmed;
        } else {
          updated.keyFeatures = [...updated.keyFeatures, trimmed];
        }
      } else if (field === 'keywordList') {
        const kws = parseKeywords(trimmed);
        if (kws.length > 0) updated.keywordList = kws;
      } else if (field === 'competitorAsin' && /^[B][A-Z0-9]{9}$/.test(trimmed)) {
        updated.competitorAsin = `https://www.amazon.com/dp/${trimmed}`;
      } else {
        // @ts-ignore - dynamic field assignment
        updated[field] = trimmed;
      }
      setProductData(updated);
    }

    setMessages(prev => prev.map((m, i) => (i === editingIndex ? { ...m, content: trimmed } : m)));
    cancelEdit();
  };

  const truncateToFullStop = (text: string, limit: number): string => {
    if (text.length <= limit) return text;
    const truncated = text.substring(0, limit);
    const lastFullStop = truncated.lastIndexOf('.');
    if (lastFullStop === -1) return truncated; // Fallback if no full stop found
    return truncated.substring(0, lastFullStop + 1);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    const fileName = file.name;
    const extension = fileName.split('.').pop()?.toLowerCase();

    try {
      let keywords: Keyword[] = [];

      if (extension === 'xlsx' || extension === 'xls') {
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data);
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];
        
        keywords = jsonData.map(row => {
          const keys = Object.keys(row);
          const kwKey = keys.find(k => k.toLowerCase().includes('keyword') || k.toLowerCase().includes('phrase'));
          const volKey = keys.find(k => k.toLowerCase().includes('volume') || k.toLowerCase().includes('search'));
          
          if (kwKey) {
            return {
              phrase: String(row[kwKey]).trim(),
              volume: volKey ? parseInt(String(row[volKey]).replace(/[^0-9]/g, '')) || 0 : 0
            };
          }
          return null;
        }).filter((k): k is Keyword => k !== null);
      } else if (extension === 'csv') {
        const text = await file.text();
        const results = Papa.parse(text, { header: true });
        
        keywords = (results.data as any[]).map(row => {
          const keys = Object.keys(row);
          const kwKey = keys.find(k => k.toLowerCase().includes('keyword') || k.toLowerCase().includes('phrase'));
          const volKey = keys.find(k => k.toLowerCase().includes('volume') || k.toLowerCase().includes('search'));
          
          if (kwKey) {
            return {
              phrase: String(row[kwKey]).trim(),
              volume: volKey ? parseInt(String(row[volKey]).replace(/[^0-9]/g, '')) || 0 : 0
            };
          }
          return null;
        }).filter((k): k is Keyword => k !== null);
      } else if (extension === 'txt') {
        const text = await file.text();
        keywords = parseKeywords(text);
      } else {
        throw new Error("Unsupported file format. Please use .txt, .csv, or Excel files.");
      }

      if (keywords.length > 0) {
        // Sort by volume descending and take top 20
        const processedKeywords = keywords
          .sort((a, b) => b.volume - a.volume)
          .slice(0, 20)
          .map(k => ({ phrase: k.phrase, volume: k.volume }));

        // Send a message on behalf of the user saying they uploaded a file
        const newMessages: ChatMessage[] = [
          ...messages,
          { role: 'user', content: `Uploaded keyword file: ${fileName} (${processedKeywords.length} top keywords selected)` }
        ];
        setMessages(newMessages);
        
        const updatedData = { ...productData, keywordList: processedKeywords };
        setProductData(updatedData);

        // Continue to check for completion
        if (updatedData.brandName && updatedData.productName && 
            updatedData.primaryProblem && updatedData.uniqueSolution && 
            updatedData.targetAudience && updatedData.useCase &&
            updatedData.compatibility &&
            updatedData.keywordList.length > 0) {
          setIsGeneratingResult(true);
          try {
            const result = await generateAmazonListing(updatedData);
            setListing({
              title: result.title || '',
              bullets: result.bullets || [],
              description: truncateToFullStop(result.description || '', 1900),
              searchTerms: result.searchTerms || '',
              irrelevantKeywords: result.irrelevantKeywords || []
            });
            setMessages(prev => [...prev, { role: 'assistant', content: "I've generated your optimized listing! You can see it below." }]);
            await saveLead(updatedData);
          } catch (err) {
            console.error(err);
            throw err;
          } finally {
            setIsGeneratingResult(false);
          }
        } else {
          const nextStep = await getConciergeStep(updatedData);
          setMessages(prev => [...prev, nextStep]);
        }
      } else {
        throw new Error("No keywords found in the file. Make sure your file has 'Keyword' and 'Volume' columns.");
      }
    } catch (err: any) {
      console.error(err);
      setMessages(prev => [...prev, { role: 'assistant', content: `Error processing file: ${err.message}` }]);
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendMessage = async (text: string) => {
    const combinedText = [text, ...selectedSuggestions].filter(t => t.trim()).join(', ');
    if (!combinedText.trim()) return;

    const newMessages: ChatMessage[] = [
      ...messages,
      { role: 'user', content: combinedText }
    ];
    setMessages(newMessages);
    setInputValue('');
    setSelectedSuggestions([]);
    setIsLoading(true);

    try {
      // 1. Update Product Data based on the last question asked
    const lastAssistantMsg = messages.filter(m => m.role === 'assistant').slice(-1)[0];
    const updatedData = { ...productData };
    
    if (lastAssistantMsg?.field) {
      const field = lastAssistantMsg.field;
      let processedText: string | any = combinedText;
      let skipped = false;

      const skipKeywords = ['skip', "don't know", 'dont know', 'make it up', 'you choose', 'no idea', 'none', 'nothing', 'auto', 'generate'];
      const isSkipIntent = combinedText.toLowerCase().includes('skip') || skipKeywords.some(sw => combinedText.toLowerCase() === sw);
      const isKeywordSkip = field === 'keywordList' && parseKeywords(combinedText).length === 0 && isSkipIntent;

      if (isSkipIntent || isKeywordSkip) {
        skipped = true;
        if (field === 'brandName') {
          processedText = 'NONE_SKIPPED';
        } else {
          const madeUp = await generateMadeUpData(field, updatedData);
          processedText = madeUp?.value ?? 'NONE';
        }
      }

      // Ensure processedText is a string for trim() calls unless it's intended as an array
      const textToTrim = typeof processedText === 'string' ? processedText : String(processedText || '');

      // Auto-convert ASIN to URL if provided
      if (field === 'competitorAsin' && /^[B][A-Z0-9]{9}$/.test(textToTrim.trim())) {
        processedText = `https://www.amazon.com/dp/${textToTrim.trim()}`;
      }

      if (field === 'keyFeatures') {
        updatedData.keyFeatures = [...updatedData.keyFeatures, String(processedText)];
      } else if (field === 'keywordList') {
        if (skipped && Array.isArray(processedText)) {
          updatedData.keywordList = processedText;
        } else {
          const kws = parseKeywords(String(processedText));
          if (kws.length > 0) updatedData.keywordList = kws;
        }
      } else if (field === 'email') {
        updatedData.email = String(processedText);
      } else {
        // @ts-ignore
        updatedData[field] = String(processedText);
      }
    }
    setProductData(updatedData);

      // Check for completion
      const isComplete = updatedData.brandName && updatedData.productName && 
                         updatedData.primaryProblem && updatedData.uniqueSolution && 
                         updatedData.targetAudience && updatedData.useCase &&
                         updatedData.compatibility &&
                         updatedData.keywordList.length > 0;

      if (isComplete && !listing) {
        setIsGeneratingResult(true);

        try {
          const result = await generateAmazonListing(updatedData);
          setListing({
            title: result.title || '',
            bullets: result.bullets || [],
            description: truncateToFullStop(result.description || '', 1900),
            searchTerms: result.searchTerms || '',
            irrelevantKeywords: result.irrelevantKeywords || []
          });
          setMessages(prev => [...prev, { role: 'assistant', content: "I've generated your optimized listing! You can see it below." }]);
          
          // Save lead without email (if not provided yet)
          await saveLead(updatedData);
        } catch (err: any) {
             console.error(err);
             throw err;
        } finally {
          setIsGeneratingResult(false);
        }
      } else {
        // Get next step
        const nextStep = await getConciergeStep(updatedData);
        setMessages(prev => [...prev, nextStep]);
      }
    } catch (err: any) {
      console.error(err);
      const errorMsg = err.message || "Unknown error";
      setMessages(prev => [...prev, { role: 'assistant', content: `I'm sorry, I encountered an error: ${errorMsg}. Could you try rephrasing that or checking your connection?` }]);
    } finally {
      setIsLoading(false);
    }
  };

  const usedKeywords = useMemo(() => {
    if (!listing) return [];
    const bulletsText = (listing.bullets || []).join(' ');
    const allText = `${listing.title} ${bulletsText} ${listing.description}`.toLowerCase();
    
    return productData.keywordList.map(kw => {
      const phraseLower = kw.phrase.toLowerCase();
      const words = phraseLower.split(/\s+/).filter(w => w.length > 2);
      
      const exactMatch = allText.includes(phraseLower);
      let segmentedMatch = false;
      let partialMatch = false;
      
      const isIrrelevant = listing.irrelevantKeywords?.some(ikw => ikw.phrase.toLowerCase() === phraseLower);

      if (!exactMatch && words.length > 0) {
        const matchedWords = words.filter(w => allText.includes(w));
        segmentedMatch = matchedWords.length === words.length;
        partialMatch = !segmentedMatch && matchedWords.length >= Math.ceil(words.length / 2);
      }

      return {
        ...kw,
        used: exactMatch,
        segmented: segmentedMatch,
        partial: partialMatch,
        intent: isIrrelevant ? 'irrelevant' : 'high'
      };
    });
  }, [listing, productData.keywordList]);

  const getKeywordsInField = (fieldText: string) => {
    const lower = fieldText.toLowerCase();
    return productData.keywordList.filter(kw => lower.includes(kw.phrase.toLowerCase()));
  };

  const handleUpdateListing = (field: keyof ListingSections, value: string | string[], index?: number) => {
    if (!listing) return;
    setListing(prev => {
      if (!prev) return null;
      if (field === 'bullets' && typeof index === 'number') {
        const newBullets = [...prev.bullets];
        newBullets[index] = value as string;
        return { ...prev, bullets: newBullets };
      }
      return { ...prev, [field]: value };
    });
  };

  const seoScore = useMemo(() => {
    if (!listing) return 0;
    
    const relevantKeywords = usedKeywords.filter(k => k.intent !== 'irrelevant');
    if (relevantKeywords.length === 0) return 0;

    // 1. Keyword Coverage (50%)
    const coverageCount = relevantKeywords.reduce((acc, k) => {
      let weight = 0;
      if (k.used) weight = 1.0;
      else if (k.segmented) weight = 0.85;
      else if (k.partial) weight = 0.5;
      return acc + weight;
    }, 0);
    const coverage = (coverageCount / relevantKeywords.length) * 50;
    
    // 2. Character Limits (30%)
    let limitScore = 0;
    if (listing.title.length > 150 && listing.title.length <= 200) limitScore += 10;
    else if (listing.title.length > 0) limitScore += 5;

    if (listing.description.length >= 1500 && listing.description.length <= 1900) limitScore += 10;
    else if (listing.description.length > 1000) limitScore += 5;

    if (listing.searchTerms.length > 150 && listing.searchTerms.length <= 249) limitScore += 10;
    else if (listing.searchTerms.length > 0) limitScore += 5;
    
    // 3. Structure (20%)
    let structureScore = 0;
    const bullets = listing.bullets || [];
    if (bullets.length === 7) structureScore += 10;
    if (bullets.length > 0 && bullets.every(b => b.length >= 100 && b.length <= 250)) structureScore += 10;

    return Math.min(100, Math.round(coverage + limitScore + structureScore));
  }, [listing, usedKeywords]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="h-screen h-[100dvh] flex flex-col bg-canvas text-ink-primary font-ui selection:bg-accent-500/30 relative overflow-hidden">
      {/* Background Gradients */}
      <div className="absolute top-0 left-0 w-[40vw] h-[40vw] bg-accent-400/10 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/4 pointer-events-none" />
      <div className="absolute top-[20%] right-0 w-[40vw] h-[40vw] bg-pink-500/10 rounded-full blur-3xl translate-x-1/3 pointer-events-none" />

      {/* Header */}
      {!showChat ? (
        <header className="py-4 px-6 sm:px-12 flex items-center justify-between z-10 relative">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setShowChat(false)}>
            <Logo />
          </div>
          
          <nav className="hidden flex-1 items-center justify-center gap-8 text-sm font-medium text-ink-secondary">
            <a href="#" className="hover:text-ink-primary transition-colors">Product</a>
            <a href="#" className="hover:text-ink-primary transition-colors">Boards</a>
            <a href="#" className="hover:text-ink-primary transition-colors">Pricing</a>
            <a href="#" className="hover:text-ink-primary transition-colors">Changelog</a>
          </nav>

          <div className="flex items-center gap-4 text-sm font-medium">
            <button 
              onClick={toggleTheme}
              className="p-2 hover:bg-surface rounded-lg transition-colors text-ink-secondary hover:text-ink-primary"
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </button>
            <button className="hidden hover:text-ink-secondary transition-colors">Sign in</button>
            <button 
              onClick={handleStart}
              className="px-4 py-2 bg-ink-primary text-canvas rounded-lg hover:bg-ink-secondary transition-colors"
            >
              Start free
            </button>
          </div>
        </header>
      ) : (
        <header className="border-b border-line-subtle py-4 px-4 sm:px-6 sticky top-0 bg-canvas/80 backdrop-blur-md z-50">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => { setShowChat(false); setListing(null); }}>
              <Logo />
            </div>
            <div className="flex items-center gap-4">
              <button 
                onClick={toggleTheme}
                className="p-2 hover:bg-surface rounded-lg transition-colors text-ink-secondary hover:text-ink-primary"
                aria-label="Toggle theme"
              >
                {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
              </button>
              <div className="flex items-center gap-2 px-3 py-1 bg-surface border border-line-subtle rounded-full text-[10px] font-bold uppercase tracking-widest text-ink-secondary">
                <Zap className="w-3 h-3 text-accent-500" /> Concierge Active
              </div>
            </div>
          </div>
        </header>
      )}

      <main className="flex-1 overflow-y-auto min-h-0 z-10 relative custom-scrollbar">
        <div className={cn("mx-auto w-full p-4 sm:p-8 flex flex-col gap-8", !showChat ? "max-w-7xl" : "max-w-5xl")}>
          {!showChat ? (
            <div className="space-y-32 pb-32">
            {/* Hero Section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-center space-y-12 pt-20 flex flex-col items-center"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-surface border border-line-subtle rounded-full text-xs text-ink-secondary font-medium shadow-sm mb-4">
                <div className="w-4 h-4 rounded-full bg-accent-grad flex items-center justify-center">
                  <Zap className="w-2 h-2 text-white" />
                </div>
                Trusted by 500+ Amazon Sellers
              </div>

              <div className="space-y-6">
                <h2 className="display-headline text-ink-primary max-w-5xl mx-auto text-3xl sm:text-5xl md:text-7xl">
                  Rank Higher. Sell More. <br className="hidden sm:block" />
                  <em>5-Minute Listings.</em>
                </h2>
                <p className="text-ink-secondary text-base sm:text-lg md:text-2xl max-w-3xl mx-auto font-medium leading-relaxed px-4">
                  Drop your keywords and product info. Our AI generates an A9-optimized, high-converting listing instantly. 100% Free.
                </p>
              </div>

              <div className="flex flex-col items-center gap-8 w-full">
                <button 
                  onClick={handleStart}
                  className="px-10 py-5 bg-accent-grad text-white font-bold rounded-2xl text-xl hover:opacity-95 transition-all shadow-xl shadow-accent-500/25 hover:scale-105 active:scale-95"
                >
                  Generate My Free Listing
                </button>
              </div>
            </motion.div>

            {/* The Hook Section */}
            <motion.div 
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              className="bg-surface border border-line-subtle rounded-[40px] p-8 sm:p-16 text-center space-y-8 relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-1 bg-accent-grad" />
              <div className="space-y-4 relative z-10">
                <h3 className="text-3xl sm:text-5xl font-display italic text-accent-500">Stop wasting hours writing copy.</h3>
                <p className="text-xl sm:text-2xl text-ink-secondary max-w-4xl mx-auto leading-relaxed">
                  You found the product. You pulled the keywords. Let the AI do the heavy lifting of placing those keywords perfectly for the algorithm without sounding like a robot.
                </p>
              </div>
            </motion.div>

            {/* How It Works Section */}
            <div className="space-y-20">
              <div className="text-center space-y-4">
                <h3 className="text-4xl sm:text-6xl font-bold tracking-tight">3 Steps to Page 1</h3>
                <p className="text-ink-secondary text-xl">The fastest path from keyword list to live listing.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {[
                  {
                    step: "1",
                    icon: <ClipboardList className="w-6 h-6" />,
                    title: "Answer the Questionnaire",
                    desc: "Tell the AI what your product is and what it does."
                  },
                  {
                    step: "2",
                    icon: <Database className="w-6 h-6" />,
                    title: "Drop Your Data",
                    desc: "Paste your keywords and search volumes."
                  },
                  {
                    step: "3",
                    icon: <Layout className="w-6 h-6" />,
                    title: "Copy & Publish",
                    desc: "Get your title, bullets, and backend terms perfectly formatted and ready for Seller Central."
                  }
                ].map((item, i) => (
                  <motion.div 
                    key={i}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                    className="bg-surface border border-line-subtle p-8 rounded-3xl space-y-6 relative group hover:border-accent-500/30 transition-all shadow-sm hover:shadow-md"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-accent-500/10 text-accent-500 flex items-center justify-center group-hover:scale-110 transition-transform">
                      {item.icon}
                    </div>
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-accent-500 uppercase tracking-widest">Step {item.step}</div>
                      <h4 className="text-xl font-bold">{item.title}</h4>
                      <p className="text-ink-secondary leading-relaxed">{item.desc}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Why It Works Section */}
            <div className="space-y-20">
              <div className="text-center space-y-4">
                <h3 className="text-4xl sm:text-6xl font-bold tracking-tight">Built for the A9 Algorithm</h3>
                <p className="text-ink-secondary text-xl font-medium italic">Data-backed copywriting that ranks.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {[
                  {
                    icon: <TrendingUp className="w-5 h-5" />,
                    title: "Volume-Driven Titles",
                    desc: "Heaviest-hitting keywords are front-loaded for maximum CTR."
                  },
                  {
                    icon: <EyeOff className="w-5 h-5" />,
                    title: "Invisible Keyword Stuffing",
                    desc: "High-volume terms are seamlessly woven into your bullets and description."
                  },
                  {
                    icon: <Layers className="w-5 h-5" />,
                    title: "Maximized Backend",
                    desc: "250 bytes of perfectly formatted backend search terms. Zero wasted space."
                  },
                  {
                    icon: <Gauge className="w-5 h-5" />,
                    title: "Optimization Score",
                    desc: "Know exactly how strong your listing is before you go live."
                  }
                ].map((item, i) => (
                  <motion.div 
                    key={i}
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-start gap-6 p-8 bg-surface border border-line-subtle rounded-3xl hover:bg-canvas transition-colors"
                  >
                    <div className="w-10 h-10 rounded-xl bg-ink-primary text-canvas flex items-center justify-center shrink-0">
                      {item.icon}
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-lg font-bold">{item.title}</h4>
                      <p className="text-ink-secondary text-sm leading-relaxed">{item.desc}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Final CTA Section */}
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="bg-ink-primary rounded-[40px] p-12 sm:p-24 text-center space-y-10 text-canvas relative overflow-hidden"
            >
              <div className="absolute inset-0 bg-accent-grad opacity-10" />
              <div className="absolute top-0 right-0 w-64 h-64 bg-accent-500/20 rounded-full blur-[100px]" />
              <div className="absolute bottom-0 left-0 w-64 h-64 bg-pink-500/20 rounded-full blur-[100px]" />
              
              <div className="space-y-4 relative z-10">
                <h3 className="text-4xl sm:text-6xl font-bold tracking-tight">Stop guessing where your <br /> keywords belong.</h3>
              </div>
              
              <div className="relative z-10 flex flex-col items-center gap-6">
                <button 
                  onClick={handleStart}
                  className="px-12 py-6 bg-canvas text-ink-primary font-bold rounded-2xl text-xl hover:bg-line-subtle transition-all shadow-2xl hover:scale-105 active:scale-95"
                >
                  Build My Listing Now — It's Free
                </button>
                <div className="flex items-center gap-2 text-ink-tertiary text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success" /> No credit card required · 100% Free
                </div>
              </div>
            </motion.div>
          </div>
        ) : !intakeResolved ? (
          <IntakePhotoStep onResolved={handleIntakeResolved} />
        ) : (
          <>
            <div className={cn("flex-1 space-y-6 pt-2 pb-32 sm:pb-24 transition-all duration-500", listing && "opacity-50 blur-[1px]")}>
              {messages.map((msg, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "flex gap-4 max-w-[85%] group",
                    msg.role === 'user' ? "ml-auto flex-row-reverse" : ""
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 rounded-full flex items-center justify-center shrink-0 border",
                    msg.role === 'assistant'
                      ? "bg-accent-500/10 border-accent-500/30 text-accent-500"
                      : "bg-elevated border-line-strong text-ink-primary"
                  )}>
                    {msg.role === 'assistant' ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
                  </div>
                  <div className="space-y-3 min-w-0 flex-1">
                    {editingIndex === i ? (
                      <div className="bg-canvas border-2 border-accent-500 rounded-lg p-2 shadow-lg">
                        <textarea
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              saveEdit();
                            }
                            if (e.key === 'Escape') cancelEdit();
                          }}
                          autoFocus
                          rows={2}
                          className="w-full bg-transparent border-none focus:ring-0 text-sm px-2 py-1.5 resize-none text-ink-primary"
                        />
                        <div className="flex justify-end gap-1 pt-1">
                          <button
                            onClick={cancelEdit}
                            className="px-3 py-1 text-xs font-medium text-ink-secondary hover:bg-elevated rounded-md transition-colors"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={saveEdit}
                            disabled={!editValue.trim()}
                            className="px-3 py-1 text-xs font-bold text-white bg-accent-500 hover:bg-accent-500/90 rounded-md transition-colors disabled:opacity-50"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-1.5">
                        {msg.role === 'user' && !listing && (
                          <button
                            onClick={() => startEdit(i)}
                            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-elevated text-ink-tertiary hover:text-accent-500 transition-all shrink-0 mt-1"
                            aria-label="Edit this answer"
                            title="Edit"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <div className={cn(
                          "px-4 py-3 rounded-lg text-sm leading-relaxed",
                          msg.role === 'assistant' ? "bg-surface border border-line-subtle" : "bg-accent-500 text-canvas font-medium"
                        )}>
                          {msg.content}
                        </div>
                      </div>
                    )}
                    {msg.role === 'assistant' && msg.suggestions && i === messages.length - 1 && (
                      <div className="flex flex-wrap gap-2">
                        {msg.field === 'keywordList' && (
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3 py-1.5 border rounded-full text-xs transition-all bg-surface hover:bg-elevated border-accent-500/30 text-accent-500 font-bold flex items-center gap-1.5"
                          >
                            <Upload className="w-3 h-3" /> Upload Keyword File
                          </button>
                        )}
                        {msg.suggestions.map((s, si) => {
                          const isSelected = selectedSuggestions.includes(s);
                          return (
                            <button
                              key={si}
                              onClick={() => {
                                setSelectedSuggestions(prev =>
                                  isSelected ? prev.filter(t => t !== s) : [...prev, s]
                                );
                              }}
                              disabled={isLoading}
                              className={cn(
                                "px-3 py-1.5 border rounded-full text-xs transition-all flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed",
                                isSelected
                                  ? "bg-accent-500 border-accent-500 text-white shadow-md"
                                  : "bg-surface hover:bg-elevated border-line-subtle text-ink-primary"
                              )}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                              {s}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
              {isLoading && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-4">
                  <div className="w-8 h-8 rounded-full bg-accent-500/10 border border-accent-500/30 text-accent-500 flex items-center justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" />
                  </div>
                  <div className="px-4 py-3 bg-surface border border-line-subtle rounded-lg">
                    <div className="flex gap-1">
                      <div className="w-1.5 h-1.5 bg-accent-500/50 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <div className="w-1.5 h-1.5 bg-accent-500/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <div className="w-1.5 h-1.5 bg-accent-500/50 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                </motion.div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input area */}
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept=".txt,.csv,.xlsx,.xls"
              onChange={handleFileUpload}
            />
            <div className={cn(
              "fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-2xl px-4 z-40 transition-all",
              listing && "translate-y-40 opacity-0"
            )}>
              <div className="mb-4 sm:mb-8 pb-[env(safe-area-inset-bottom)]">
                <div className="bg-canvas/80 backdrop-blur-2xl border border-line-subtle rounded-2xl shadow-2xl group focus-within:border-accent-500/50 transition-colors">
                  {selectedSuggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 px-3 pt-3">
                      {selectedSuggestions.map((s, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 bg-accent-500/10 border border-accent-500/30 text-accent-500 text-xs rounded-full"
                        >
                          {s}
                          <button
                            onClick={() => setSelectedSuggestions(prev => prev.filter(t => t !== s))}
                            className="hover:bg-accent-500/20 rounded-full p-0.5 transition-colors"
                            aria-label="Remove"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="p-2 flex items-end gap-2">
                    <textarea
                      ref={textareaRef}
                      placeholder={
                        selectedSuggestions.length > 0
                          ? "Add more details, or hit send →"
                          : "Type your answer, paste details, or click a suggestion..."
                      }
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage(inputValue);
                        }
                      }}
                      className="flex-1 bg-transparent border-none focus:ring-0 text-sm px-3 py-3 resize-none min-h-[44px] max-h-[160px] scrollbar-none"
                    />
                    <button
                      onClick={() => handleSendMessage(inputValue)}
                      disabled={!inputValue.trim() && selectedSuggestions.length === 0}
                      className="mb-1 p-3 bg-accent-grad text-white rounded-xl transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:scale-100 shadow-lg shadow-accent-500/25 flex items-center justify-center shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Result Area */}
        <AnimatePresence>
          {listing && (
            <motion.div
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8 pb-24"
            >
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-line-subtle pb-6 text-center sm:text-left">
                <div className="space-y-1">
                  <h2 className="text-3xl sm:text-4xl font-display font-medium tracking-tight">Listing Ready.</h2>
                  <p className="text-ink-secondary">SEO-optimized and ready for Amazon Seller Central.</p>
                </div>
                <button
                  onClick={() => {
                    setListing(null);
                    setHasSuppliedEmail(false);
                    setProductData({
                      brandName: '',
                      productName: '',
                      competitorAsin: '',
                      primaryProblem: '',
                      uniqueSolution: '',
                      targetAudience: '',
                      useCase: '',
                      compatibility: '',
                      keyFeatures: [],
                      keywordList: [],
                      email: ''
                    });
                    setMessages([]);
                    setShowChat(false);
                    setIntakeResolved(false);
                  }}
                  className="px-6 py-2 bg-surface border border-line-subtle rounded-full text-xs font-bold hover:bg-elevated transition-colors"
                >
                  Start New Listing
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-2 space-y-8 relative">
                    {!hasSuppliedEmail && (
                      <div className="absolute inset-x-0 top-[400px] bottom-0 z-[60] flex items-start justify-center p-4 pt-20 bg-canvas/10">
                        <motion.div 
                          initial={{ scale: 0.9, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="bg-canvas border border-line-strong p-8 rounded-3xl shadow-[0_32px_64px_-16px_rgba(0,0,0,0.3)] max-w-md w-full text-center space-y-6 sticky top-20"
                        >
                          <div className="absolute top-0 inset-x-0 h-1 bg-accent-grad" />
                          <div className="flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-widest text-accent-500 mb-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-accent-grad" /> One last step
                          </div>
                          <div className="space-y-3">
                            <h3 className="text-3xl font-bold tracking-tight text-ink-primary leading-tight">
                              Save your listing,<br />
                              <em className="italic font-serif text-accent-500">grab the full copy.</em>
                            </h3>
                            <p className="text-ink-secondary text-sm leading-relaxed">
                              Drop your email to unlock the bullets, description, and backend search terms. We'll also send a copy so you can paste it into Seller Central later.
                            </p>
                          </div>
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              const formData = new FormData(e.currentTarget);
                              const email = formData.get('email') as string;
                              if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                                const updatedData = { ...productData, email };
                                setProductData(updatedData);
                                setHasSuppliedEmail(true);
                                try {
                                  await saveLead(updatedData);
                                } catch (error) {
                                  console.error("Failed to save lead:", error);
                                }
                              }
                            }}
                            className="space-y-3 text-left"
                          >
                            <input
                              type="email"
                              name="email"
                              required
                              autoFocus
                              placeholder="you@yourbusiness.com"
                              autoComplete="email"
                              className="w-full px-4 py-3.5 bg-surface border border-line-subtle rounded-xl text-base focus:ring-2 focus:ring-accent-500 focus:border-transparent outline-none transition-all"
                            />
                            <button
                              type="submit"
                              className="w-full py-4 bg-accent-grad text-white font-bold rounded-xl shadow-lg shadow-accent-500/25 hover:opacity-90 transition-all active:scale-95 text-base"
                            >
                              Unlock my listing →
                            </button>
                            <p className="text-[10px] text-ink-tertiary text-center leading-relaxed">
                              No spam. Free to use. No card required.
                            </p>
                          </form>
                        </motion.div>
                      </div>
                    )}
                    {/* Title */}
                  <div className="group relative space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-widest text-ink-tertiary flex items-center gap-2">
                        <Hash className="w-3 h-3 text-accent-500" /> Title
                        <span className={cn(
                          "text-[10px] px-1.5 py-0.5 rounded-full font-mono text-ink-secondary",
                          listing.title.length > 200 ? "bg-danger-bg text-danger" : "bg-success-bg text-success"
                        )}>
                          {listing.title.length}/200
                        </span>
                      </label>
                      <button onClick={() => copyToClipboard(listing.title)} className="p-2 hover:bg-elevated rounded-lg transition-colors group-hover:scale-110">
                        <Copy className="w-4 h-4 text-accent-500" />
                      </button>
                    </div>
                    <textarea 
                      value={listing.title}
                      onChange={(e) => handleUpdateListing('title', e.target.value)}
                      className="w-full p-5 bg-surface border border-line-subtle rounded-lg text-xl font-bold leading-tight shadow-inner shadow-sm focus:outline-none focus:ring-1 focus:ring-accent-500/30 transition-all resize-y overflow-auto text-left min-h-[140px]"
                      rows={4}
                    />
                    <div className="flex flex-wrap gap-2 pt-1">
                      {getKeywordsInField(listing.title).map((kw, idx) => (
                        <span key={idx} className="text-[9px] bg-accent-500/10 text-accent-500 px-2 py-0.5 rounded border border-accent-500/20 flex items-center gap-1">
                          {kw.phrase} <span className="opacity-50 font-mono text-ink-secondary">{(kw.volume/1000).toFixed(1)}K</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Bullets */}
                  <div className="space-y-4">
                    <label className="text-xs font-bold uppercase tracking-widest text-ink-tertiary flex items-center gap-2">
                      <Search className="w-3 h-3 text-accent-500" /> 7 High-Converting Bullets
                    </label>
                    <div className={cn("grid gap-3 relative", !hasSuppliedEmail && "h-[400px] overflow-hidden")}>
                      {(listing.bullets || []).map((bullet, idx) => (
                        <div key={idx} className="space-y-2">
                          <div className={cn(
                            "group p-4 bg-surface border border-line-subtle rounded-lg hover:border-accent-500/30 transition-all",
                            !hasSuppliedEmail && "blur-md select-none pointer-events-none"
                          )}>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] font-bold text-accent-500/50 uppercase">Bullet {idx + 1}</span>
                              <div className="flex items-center gap-3">
                                <span className="text-[10px] text-ink-tertiary">{bullet.length}/250</span>
                                <button onClick={() => copyToClipboard(bullet)} className="p-1.5 hover:bg-elevated rounded transition-colors group-hover:text-accent-500">
                                  <Copy className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <textarea 
                              value={bullet}
                              onChange={(e) => handleUpdateListing('bullets', e.target.value, idx)}
                              className="w-full bg-transparent border-none p-0 text-sm leading-relaxed text-ink-primary focus:ring-0 resize-y overflow-auto min-h-[100px]"
                              rows={4}
                              readOnly={!hasSuppliedEmail}
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {getKeywordsInField(bullet).map((kw, kidx) => (
                              <span key={kidx} className="text-[8px] bg-surface text-ink-secondary px-1.5 py-0.5 rounded border border-line-subtle">
                                {kw.phrase}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}

                      {!hasSuppliedEmail && (
                        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-canvas to-transparent z-10" />
                      )}
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-widest text-ink-tertiary flex items-center gap-2">
                        Product Description 
                        <span className={cn(
                          "text-[10px] px-1.5 py-0.5 rounded-full font-mono text-ink-secondary",
                          listing.description.length > 1900 ? "bg-danger-bg text-danger" : "bg-success-bg text-success"
                        )}>
                          {listing.description.length}/1900
                        </span>
                      </label>
                      <button 
                        onClick={() => hasSuppliedEmail && copyToClipboard(listing.description)} 
                        className={cn(
                          "flex items-center gap-2 text-[10px] font-bold bg-accent-500 text-canvas px-3 py-1.5 rounded-full hover:bg-accent-400 transition-colors shadow-lg shadow-accent-500/20",
                          !hasSuppliedEmail && "opacity-50 cursor-not-allowed"
                        )}
                      >
                        COPY DESCRIPTION <Copy className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="relative group">
                      <textarea 
                        value={listing.description}
                        onChange={(e) => handleUpdateListing('description', e.target.value)}
                        maxLength={1900}
                        className={cn(
                          "w-full p-6 bg-surface border border-line-subtle rounded-lg font-mono text-[11px] leading-relaxed text-ink-secondary focus:outline-none focus:ring-1 focus:ring-accent-500/30 transition-all resize-none min-h-[400px]",
                          !hasSuppliedEmail && "blur-xl select-none pointer-events-none"
                        )}
                        readOnly={!hasSuppliedEmail}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2">
                       {getKeywordsInField(listing.description).map((kw, idx) => (
                        <span key={idx} className="text-[9px] bg-accent-500/10 text-accent-500 px-2 py-0.5 rounded border border-accent-500/20">
                          {kw.phrase}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Search Terms */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-widest text-ink-tertiary">
                        Backend Search Terms
                      </label>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] text-success font-bold">{listing.searchTerms.length}/249 Bytes</span>
                        <button 
                          onClick={() => hasSuppliedEmail && copyToClipboard(listing.searchTerms)} 
                          className={cn("p-2 hover:bg-elevated rounded-lg transition-colors", !hasSuppliedEmail && "opacity-50 cursor-not-allowed")}
                        >
                          <Copy className="w-4 h-4 text-accent-500" />
                        </button>
                      </div>
                    </div>
                    <textarea 
                      value={listing.searchTerms}
                      onChange={(e) => handleUpdateListing('searchTerms', e.target.value)}
                      className={cn(
                        "w-full p-5 bg-surface border border-line-subtle rounded-xl text-sm tracking-wider font-medium font-mono text-ink-secondary focus:outline-none focus:ring-1 focus:ring-accent-500/30 transition-all resize-y overflow-auto min-h-[120px]",
                        !hasSuppliedEmail && "blur-xl select-none pointer-events-none"
                      )}
                      rows={4}
                      readOnly={!hasSuppliedEmail}
                    />
                  </div>
                </div>

                {/* Word Bank Sidebar */}
                <div className="lg:col-span-1">
                  <div className="sticky top-24 space-y-6">
                    <div className="bg-surface border border-line-subtle rounded-lg overflow-hidden shadow-2xl backdrop-blur-sm">
                      <div className="bg-surface px-4 py-4 border-b border-line-subtle flex items-center justify-between">
                        <h3 className="font-bold text-sm flex items-center gap-2 uppercase tracking-tighter">
                          <BarChart3 className="w-4 h-4 text-accent-500" /> Semantic Bank
                        </h3>
                        <div className="text-[10px] bg-accent-500/20 text-accent-500 px-2 py-1 rounded-full font-bold">
                          {usedKeywords.filter(k => k.used || k.segmented).length}/{usedKeywords.length} IN PRINT
                        </div>
                      </div>
                      <div className="p-4 space-y-2 max-h-[550px] overflow-y-auto custom-scrollbar">
                        {usedKeywords.filter(k => k.intent !== 'irrelevant').map((kw, i) => (
                          <div 
                            key={i} 
                            className={cn(
                              "flex items-center justify-between p-2.5 rounded-xl text-[11px] transition-all",
                              kw.used 
                                ? "bg-success-bg text-success border border-success/30 shadow-sm shadow-success/5" 
                                : kw.segmented
                                  ? "bg-blue-500/10 text-blue-500 border border-blue-500/30 shadow-sm shadow-blue-500/5"
                                  : kw.partial
                                    ? "bg-ink-tertiary/10 text-ink-tertiary border border-line-subtle shadow-sm"
                                    : "bg-surface text-ink-tertiary border border-transparent opacity-60"
                            )}
                          >
                            <span className="font-bold truncate pr-3">{kw.phrase}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[9px] font-mono text-ink-secondary opacity-50 tabular-nums">{(kw.volume/1000).toFixed(1)}K</span>
                              {kw.used ? <CheckCircle2 className="w-3 h-3" /> : kw.segmented ? <Zap className="w-3 h-3" /> : (
                                <div className="w-3 h-3 rounded-full border border-line-strong" />
                              )}
                            </div>
                          </div>
                        ))}

                        {usedKeywords.filter(k => k.intent === 'irrelevant').length > 0 && (
                          <div className="pt-4 space-y-2">
                             <div className="text-[10px] uppercase tracking-widest text-ink-tertiary font-bold px-2">Excluded (Low Intent)</div>
                             {usedKeywords.filter(k => k.intent === 'irrelevant').map((kw, i) => (
                               <div key={i} className="flex items-center justify-between p-2.5 rounded-xl text-[11px] bg-surface text-ink-tertiary border border-line-subtle opacity-50 line-through">
                                 <span className="font-bold truncate pr-3">{kw.phrase}</span>
                                 <span className="text-[9px] font-mono opacity-50 shrink-0">{(kw.volume/1000).toFixed(1)}K</span>
                               </div>
                             ))}
                          </div>
                        )}
                      </div>
                    </div>

                      <div className="bg-accent-500 p-6 rounded-lg text-canvas">
                        <div className="flex items-center gap-2 mb-2 font-semibold text-xs uppercase tracking-tight">
                          <Zap className="w-4 h-4" /> PRO SEO SCORE
                        </div>
                        <div className="text-5xl font-semibold mb-1 italic">{seoScore}/100</div>
                        <p className="text-[10px] font-medium leading-tight opacity-80">
                          {seoScore > 90 ? "Excellent optimization for A9 Algorithm." : seoScore > 70 ? "Good optimization. Check character limits for boost." : "Optimization needed. Use more keywords."}
                        </p>
                      </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>

      {isGeneratingResult && (
        <div className="fixed inset-0 bg-canvas/90 backdrop-blur-md z-[100] flex flex-col items-center justify-center space-y-6">
          <div className="relative">
            <Loader2 className="w-16 h-16 text-accent-500 animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Zap className="w-6 h-6 text-accent-500" />
            </div>
          </div>
          <div className="text-center space-y-2">
            <h3 className="text-2xl font-bold tracking-tight">Weaving Copy & SEO...</h3>
            <p className="text-ink-secondary text-sm animate-pulse">Running semantic analysis on top {productData.keywordList.length} keywords</p>
          </div>
        </div>
      )}
    </div>
  );
}

