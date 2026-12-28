import React, { useState, useMemo, useEffect, useRef } from 'react';
import Navbar from './components/Navbar';
import ToolCard from './components/ToolCard';
import ChatModal from './components/ChatModal';
import AuthModal from './components/AuthModal';
import ContactModal from './components/ContactModal';
import AdminDashboard from './components/AdminDashboard';
import { supabase } from './services/supabaseClient';
import { trackPageView, trackAgentCall } from './services/trackingService';
import { TOOLS, CATEGORIES } from './constants';
import { Tool } from './types';

const getGreetingMessage = (): string => {
    const hour = new Date().getHours();
    if (hour < 6)  return '深夜也是学习时光，坚持就是进步';
    if (hour < 12) return '早上好，今天的英语练习开始了吗？';
    if (hour < 14) return '午后来练一练，积累比突击更有效';
    if (hour < 18) return '下午是学语言的好时段，来练一练';
    if (hour < 21) return '晚上来提升一下英语实力吧';
    return '夜深了，学一会儿英语再休息？';
};

// Coze Chat SDK 全局类型声明
declare global {
    interface Window {
        CozeWebSDK?: {
            WebChatClient: new (config: any) => any;
        };
    }
}

const COZE_PAT = process.env.COZE_API_KEY || '';

const App: React.FC = () => {
    const [selectedCategory, setSelectedCategory] = useState<string>('全部');
    const [searchQuery, setSearchQuery] = useState('');
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [isAuthOpen, setIsAuthOpen] = useState(false);
    const [authInitialView, setAuthInitialView] = useState<'login' | 'register'>('login');
    const [isContactOpen, setIsContactOpen] = useState(false);
    const [isAdminOpen, setIsAdminOpen] = useState(false);
    const [activeTool, setActiveTool] = useState<Tool | null>(null);
    const [user, setUser] = useState<any>(null);
    const cozeChatClientRef = useRef<any>(null);
    const pageViewTrackedRef = useRef<string | null>(null);

    const featuredTool = useMemo(
        () => TOOLS.find((t) => t.id === 'complex-sentence') || TOOLS[0],
        []
    );

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            setUser(session?.user ?? null);
        });

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            setUser(session?.user ?? null);
        });

        return () => {
            subscription.unsubscribe();
            if (cozeChatClientRef.current) {
                try { cozeChatClientRef.current.destroy(); } catch (e) { }
            }
        };
    }, []);

    useEffect(() => {
        if (user && pageViewTrackedRef.current !== user.id) {
            pageViewTrackedRef.current = user.id;
            trackPageView(user.id);
        }
    }, [user]);

    const filteredTools = useMemo(() => {
        let tools = TOOLS;
        if (selectedCategory !== '全部') {
            tools = tools.filter(tool => tool.category === selectedCategory);
        }
        if (searchQuery.trim()) {
            const lowerQuery = searchQuery.trim().toLowerCase();
            tools = tools.filter(tool =>
                tool.title.toLowerCase().includes(lowerQuery) ||
                tool.description.toLowerCase().includes(lowerQuery) ||
                tool.category.toLowerCase().includes(lowerQuery) ||
                tool.tags?.some(tag => tag.toLowerCase().includes(lowerQuery))
            );
        }
        return tools;
    }, [selectedCategory, searchQuery]);

    const cozeTokenCacheRef = useRef<{ token: string; expiresAt: number } | null>(null);

    const fetchCozeToken = async (userId: string): Promise<string> => {
        const cached = cozeTokenCacheRef.current;
        if (cached && Date.now() < cached.expiresAt) {
            return cached.token;
        }

        const MAX_ATTEMPTS = 3;
        let lastError: unknown = null;

        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                const response = await fetch('/api/coze-token', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ user_id: userId }),
                });

                if (!response.ok) {
                    const errorData = await response.json().catch(() => ({}));
                    throw new Error(errorData.error || `HTTP ${response.status}`);
                }

                const data = await response.json();
                if (!data.access_token) {
                    throw new Error('响应中缺少 access_token');
                }

                const nowMs = Date.now();
                const rawExp = Number(data.expires_in) || 0;
                let expiresAtMs: number;
                if (rawExp > 1_000_000_000) {
                    expiresAtMs = rawExp * 1000;
                } else if (rawExp > 0) {
                    expiresAtMs = nowMs + rawExp * 1000;
                } else {
                    expiresAtMs = nowMs + 3600 * 1000;
                }
                expiresAtMs -= 5 * 60 * 1000;

                cozeTokenCacheRef.current = { token: data.access_token, expiresAt: expiresAtMs };
                return data.access_token;
            } catch (err) {
                lastError = err;
                console.error(`[App] Coze token 获取失败（第 ${attempt}/${MAX_ATTEMPTS} 次）:`, err);
                if (attempt < MAX_ATTEMPTS) {
                    await new Promise(res => setTimeout(res, attempt * 400));
                }
            }
        }

        console.error('[App] Coze token 多次重试后仍失败，降级使用 PAT:', lastError);
        return COZE_PAT;
    };

    const handleStartTool = async (tool: Tool) => {
        if (!user) {
            setAuthInitialView('login');
            setIsAuthOpen(true);
            return;
        }

        trackAgentCall(user.id, tool.id, tool.title);

        if (tool.externalLink) {
            window.open(tool.externalLink, '_blank');
            return;
        }

        if (tool.cozeBotId && window.CozeWebSDK) {
            if (cozeChatClientRef.current) {
                try { cozeChatClientRef.current.destroy(); } catch (e) { }
                cozeChatClientRef.current = null;
            }

            const userId = user.id || user.user_metadata?.student_id || 'anonymous';
            const cozeToken = await fetchCozeToken(userId);

            if (!cozeToken) {
                window.alert('连接智能体服务暂时失败，请稍后重试。若多次失败请联系管理员。');
                return;
            }

            const client = new window.CozeWebSDK.WebChatClient({
                config: {
                    bot_id: tool.cozeBotId,
                },
                componentProps: {
                    title: tool.title,
                    layout: 'pc',
                    width: 800,
                    lang: 'zh-CN',
                },
                auth: {
                    type: 'token',
                    token: cozeToken,
                    onRefreshToken: async function () {
                        cozeTokenCacheRef.current = null;
                        return await fetchCozeToken(userId);
                    }
                },
                userInfo: {
                    id: userId,
                    name: user.user_metadata?.full_name
                        ? `${user.user_metadata.full_name}(${user.user_metadata.student_id || ''})`
                        : (user.user_metadata?.student_id || 'Student'),
                },
                ui: {
                    chatBot: {
                        title: tool.title,
                        resizable: true,
                        uploadable: true,
                    },
                    asstBtn: {
                        isNeed: true,
                    },
                    base: {
                        lang: 'zh-CN',
                    },
                    footer: {
                        isShow: false,
                    },
                },
            });

            cozeChatClientRef.current = client;

            setTimeout(() => {
                try { client.showChatBot(); } catch (e) { }
            }, 300);

            return;
        }

        setActiveTool(tool);
        setIsChatOpen(true);
    };

    const handleLogout = async () => {
        await supabase.auth.signOut();
        setUser(null);
    };

    return (
        <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
            <Navbar
                onOpenAuth={(mode = 'login') => { setAuthInitialView(mode); setIsAuthOpen(true); }}
                user={user}
                onLogout={handleLogout}
                onOpenContact={() => setIsContactOpen(true)}
                onOpenAdmin={() => setIsAdminOpen(true)}
            />

            {/* Body Split: Left Category Rail (220px) + Editorial Tool Directory */}
            <div className="flex-1 flex">
                {/* Left Category Rail (Desktop) */}
                <aside className="hidden lg:flex w-[220px] shrink-0 bg-light-surface-container-low border-r border-light-outline-variant p-4 flex-col gap-6 sticky top-14 self-start h-[calc(100vh-56px)] overflow-y-auto">
                    {/* Search Input */}
                    <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant focus-within:border-light-primary transition-colors">
                        <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant" aria-hidden="true">search</span>
                        <input
                            type="search"
                            placeholder="搜索工具…"
                            aria-label="搜索学习工具"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-transparent border-0 p-0 font-body text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0"
                        />
                    </label>

                    {/* Category Navigation */}
                    <div className="flex flex-col gap-1">
                        <span className="px-2 font-label text-[12px] font-medium text-light-on-surface-variant mb-1">
                            分类
                        </span>
                        {CATEGORIES.map(cat => {
                            const isActive = selectedCategory === cat;
                            const count = cat === '全部'
                                ? TOOLS.length
                                : TOOLS.filter(t => t.category === cat).length;
                            return (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setSelectedCategory(cat)}
                                    className={`flex items-center justify-between px-2.5 py-1.5 rounded font-label text-[13px] transition-colors cursor-pointer ${
                                        isActive
                                            ? 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-medium'
                                            : 'border border-transparent text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface'
                                    }`}
                                >
                                    <span className="truncate">{cat}</span>
                                    <span className={`font-mono text-[12px] tabular-nums ${isActive ? 'text-light-primary font-semibold' : ''}`}>
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </aside>

                {/* Main Workspace */}
                <main className="flex-1 min-w-0 px-5 sm:px-8 py-6 pb-16">
                    <div className="max-w-5xl mx-auto flex flex-col gap-6">
                        {/* Compact Greeting & Quick Launch Row */}
                        <section className="flex flex-wrap items-end justify-between gap-4">
                            <div className="flex flex-col gap-1">
                                <h1 className="font-display text-[26px] sm:text-[32px] font-semibold leading-[1.3] tracking-[-0.4px] text-light-on-surface">
                                    {user ? `你好，${user.user_metadata?.full_name || '同学'}` : '欢迎使用智学英语 Hub'}
                                </h1>
                                <p className="font-body text-[14px] text-light-on-surface-variant">
                                    {user ? getGreetingMessage() : '登录后即可使用全部英语学习工具'}
                                </p>
                            </div>

                            {featuredTool && (
                                <button
                                    type="button"
                                    onClick={() => handleStartTool(featuredTool)}
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors cursor-pointer"
                                >
                                    <span className="font-label text-[12px] font-medium">
                                        常用：{featuredTool.title}
                                    </span>
                                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                        arrow_forward
                                    </span>
                                </button>
                            )}
                        </section>

                        {/* Mobile Search & Category Bar */}
                        <div className="lg:hidden flex gap-2">
                            <label className="flex-1 flex items-center gap-1.5 px-3 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                                <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant">search</span>
                                <input
                                    type="search"
                                    placeholder="搜索工具…"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full bg-transparent border-0 p-0 text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0"
                                />
                            </label>
                            <select
                                value={selectedCategory}
                                onChange={(e) => setSelectedCategory(e.target.value)}
                                className="bg-light-surface-container-lowest border border-light-outline-variant rounded px-3 py-2 text-[13px] font-medium text-light-on-surface focus:ring-0 focus:border-light-primary cursor-pointer"
                            >
                                {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                            </select>
                        </div>

                        {/* Unified 3-Column Editorial Index Grid */}
                        <section aria-label="全部学习工具" className="flex flex-col gap-2.5">
                            <div className="flex items-baseline justify-between">
                                <h2 className="font-title text-[15px] font-semibold text-light-on-surface">
                                    {selectedCategory === '全部' ? '全部学习工具' : selectedCategory}
                                </h2>
                                <span className="font-mono text-[12px] text-light-on-surface-variant">
                                    共 {filteredTools.length} 项
                                </span>
                            </div>

                            {filteredTools.length > 0 ? (
                                <div className="bg-light-outline-variant p-px rounded-lg overflow-hidden grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px">
                                    {filteredTools.map(tool => (
                                        <ToolCard
                                            key={tool.id}
                                            tool={tool}
                                            onStart={handleStartTool}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-16 bg-light-surface-container-lowest rounded-lg border border-dashed border-light-outline-variant">
                                    <p className="text-[13px] text-light-on-surface-variant">未找到匹配的学习工具</p>
                                    <button
                                        type="button"
                                        onClick={() => { setSelectedCategory('全部'); setSearchQuery(''); }}
                                        className="mt-2 text-light-primary font-medium hover:underline text-[13px] cursor-pointer"
                                    >
                                        清除筛选条件
                                    </button>
                                </div>
                            )}
                        </section>
                    </div>
                </main>
            </div>

            <ChatModal
                isOpen={isChatOpen}
                onClose={() => setIsChatOpen(false)}
                activeTool={activeTool}
                user={user}
            />

            <AuthModal
                isOpen={isAuthOpen}
                onClose={() => setIsAuthOpen(false)}
                onLoginSuccess={(u) => {
                    setUser(u);
                    setIsAuthOpen(false);
                }}
                initialView={authInitialView}
            />

            <ContactModal
                isOpen={isContactOpen}
                onClose={() => setIsContactOpen(false)}
            />

            <AdminDashboard
                isOpen={isAdminOpen}
                onClose={() => setIsAdminOpen(false)}
            />
        </div>
    );
};

export default App;
