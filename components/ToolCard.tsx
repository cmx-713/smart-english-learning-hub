import React from 'react';
import { Tool } from '../types';

interface ToolCardProps {
    tool: Tool;
    onStart: (tool: Tool) => void;
}

const ToolCard: React.FC<ToolCardProps> = ({ tool, onStart }) => {
    const isCore = tool.id === 'complex-sentence';
    const isStandalone = Boolean(tool.externalLink);
    const sourceLabel = isCore ? '核心工具' : isStandalone ? '独立应用' : 'Coze';
    const metaColorClass = isCore
        ? 'text-light-primary font-semibold'
        : isStandalone
            ? 'text-light-on-surface-variant'
            : 'text-light-secondary';

    return (
        <button
            type="button"
            onClick={() => onStart(tool)}
            className="group text-left bg-light-surface-container-lowest hover:bg-light-surface-container-low p-6 flex flex-col justify-between gap-4 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary"
        >
            <div className="flex flex-col gap-1.5 w-full">
                <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-[12px] tracking-[0.2px] ${metaColorClass}`}>
                        {tool.category} · {sourceLabel}
                    </span>
                    <span
                        className="material-symbols-outlined text-[16px] text-light-on-surface-variant group-hover:text-light-primary group-hover:translate-x-0.5 transition-all"
                        aria-hidden="true"
                    >
                        arrow_forward
                    </span>
                </div>
                <h3 className="font-title text-[15px] font-semibold leading-[22px] text-light-on-surface group-hover:text-light-primary transition-colors">
                    {tool.title}
                </h3>
                <p className="font-body text-[13px] leading-[20px] text-light-on-surface-variant line-clamp-2">
                    {tool.description}
                </p>
            </div>
        </button>
    );
};

export default ToolCard;
