import React from 'react';

interface NavbarProps {
    onOpenAuth: (mode?: 'login' | 'register') => void;
    user: any | null;
    onLogout: () => void;
    onOpenContact: () => void;
    onOpenAdmin: () => void;
}

const Navbar: React.FC<NavbarProps> = ({ onOpenAuth, user, onLogout, onOpenContact, onOpenAdmin }) => {
    const isAdmin = user?.user_metadata?.role === 'admin';
    return (
        <header className="sticky top-0 z-40 h-14 px-5 sm:px-8 border-b border-light-outline-variant bg-light-surface/95 backdrop-blur-sm flex items-center justify-between gap-4 shrink-0">
            {/* Left Brand */}
            <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded bg-light-primary text-light-on-primary inline-flex items-center justify-center font-headline text-[13px] font-semibold">
                    智
                </span>
                <span className="font-headline text-[18px] font-semibold tracking-tight text-light-on-surface">
                    智学英语
                </span>
                <span className="font-mono text-[12px] font-medium text-light-on-surface-variant">
                    Hub
                </span>
            </div>

            {/* Right Toolbar & Auth */}
            <div className="flex items-center gap-4 sm:gap-6">
                <nav aria-label="顶部工具栏" className="flex items-center gap-4">
                    {isAdmin && (
                        <button
                            type="button"
                            onClick={onOpenAdmin}
                            className="hidden sm:inline-flex items-center gap-1 font-label text-[12px] font-medium text-light-on-surface-variant hover:text-light-on-surface transition-colors cursor-pointer"
                        >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">bar_chart</span>
                            <span>数据统计</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={onOpenContact}
                        className="hidden sm:inline-flex items-center gap-1 font-label text-[12px] font-medium text-light-on-surface-variant hover:text-light-on-surface transition-colors cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">support_agent</span>
                        <span>联系老师</span>
                    </button>
                </nav>

                <div className="hidden sm:block h-4 w-px bg-light-outline-variant" aria-hidden="true" />

                {user ? (
                    <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center font-label text-[12px] font-medium">
                            {(user.user_metadata?.full_name?.[0] || 'U').toUpperCase()}
                        </span>
                        <div className="hidden sm:flex flex-col">
                            <span className="font-label text-[12px] font-medium text-light-on-surface leading-none">
                                {user.user_metadata?.full_name || '同学'}
                            </span>
                            <span className="font-mono text-[11px] text-light-on-surface-variant leading-none mt-1">
                                {user.user_metadata?.student_id || user.email}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={onLogout}
                            className="ml-1 px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-[12px] font-medium text-light-on-surface-variant hover:text-light-on-surface transition-colors cursor-pointer"
                        >
                            退出
                        </button>
                    </div>
                ) : (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => onOpenAuth('login')}
                            className="px-3 py-1.5 font-label text-[12px] font-medium text-light-on-surface-variant hover:text-light-primary transition-colors cursor-pointer"
                        >
                            登录
                        </button>
                        <button
                            type="button"
                            onClick={() => onOpenAuth('register')}
                            className="px-3.5 py-1.5 rounded bg-light-primary hover:bg-light-primary-container text-light-on-primary font-label text-[12px] font-medium transition-colors cursor-pointer"
                        >
                            注册
                        </button>
                    </div>
                )}
            </div>
        </header>
    );
};

export default Navbar;
