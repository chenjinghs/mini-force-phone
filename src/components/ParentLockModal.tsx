import React, { useMemo, useState } from 'react';
import { Lock, X } from 'lucide-react';

interface ParentLockModalProps {
  onSuccess: () => void;
  onCancel: () => void;
}

export const ParentLockModal: React.FC<ParentLockModalProps> = ({ onSuccess, onCancel }) => {
  const challenge = useMemo(() => {
    const a = 6 + Math.floor(Math.random() * 7); // 6..12
    const b = 5 + Math.floor(Math.random() * 8); // 5..12
    return { a, b, answer: a + b };
  }, []);

  const [input, setInput] = useState('');
  const [error, setError] = useState(false);

  const pressDigit = (d: string) => {
    setError(false);
    if (input.length >= 3) return;
    const next = input + d;
    setInput(next);
    if (Number(next) === challenge.answer) {
      window.setTimeout(onSuccess, 120);
    } else if (next.length >= String(challenge.answer).length) {
      setError(true);
      window.setTimeout(() => setInput(''), 420);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-5">
      <div className="w-full max-w-xs rounded-3xl border border-sky-400/30 bg-slate-900/95 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-sky-300">
            <Lock className="w-5 h-5" />
            <span className="font-bold text-base">家长验证</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400 mb-4">
          防止小朋友误入控制台，请算一算返回家长页面：
        </p>

        <div
          className={`rounded-2xl py-4 px-5 mb-5 text-center border transition-colors ${
            error
              ? 'bg-red-950/60 border-red-500/70 text-red-200'
              : 'bg-slate-950/80 border-slate-700/80 text-white'
          }`}
        >
          <div className="text-2xl font-black tracking-wider">
            {challenge.a} + {challenge.b} ={' '}
            <span className="text-sky-400">{input || '?'}</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '清除', '0', '退格'].map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (key === '清除') {
                  setInput('');
                  setError(false);
                } else if (key === '退格') {
                  setInput((prev) => prev.slice(0, -1));
                  setError(false);
                } else {
                  pressDigit(key);
                }
              }}
              className={`h-12 rounded-2xl font-bold text-lg active:scale-95 transition ${
                key === '清除' || key === '退格'
                  ? 'bg-slate-800/90 text-slate-300 text-sm'
                  : 'bg-slate-800 text-white hover:bg-slate-700 border border-slate-700/60'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
