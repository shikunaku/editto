import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  FilePlus2,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import { useCircuitStore } from '../../store/useCircuitStore';
import {
  buildAiCircuitPrompt,
  generateCircuitFromAiSpec,
  parseAiCircuitJson,
} from '../../utils/aiCircuitImporter';

export const AiImportModal: React.FC = () => {
  const {
    project,
    isAiImportModalOpen,
    setAiImportModalOpen,
    importAiGeneratedCircuit,
    showToast,
  } = useCircuitStore();

  const [jsonInput, setJsonInput] = useState('');
  const [importMode, setImportMode] = useState<'append' | 'new-page'>('append');
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  const promptText = useMemo(() => buildAiCircuitPrompt(), []);

  useEffect(() => {
    if (!isAiImportModalOpen) return;
    setErrorMsg(null);
    setWarnings([]);
    setCopied(false);
    setImportMode(project.components.length > 0 ? 'new-page' : 'append');
  }, [isAiImportModalOpen, project.components.length]);

  if (!isAiImportModalOpen) return null;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback for older clipboard environments
      const ta = document.createElement('textarea');
      ta.value = promptText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleGenerate = () => {
    setErrorMsg(null);
    setWarnings([]);

    const { spec, error } = parseAiCircuitJson(jsonInput);
    if (error || !spec) {
      setErrorMsg(error ?? 'JSONの解析に失敗しました。');
      return;
    }

    const result = generateCircuitFromAiSpec(spec, project.settings.defaults);

    if (result.components.length === 0) {
      setErrorMsg(
        '有効な部品を1つも生成できませんでした。type 名がEditto対応の部品名になっているか確認してください。'
      );
      setWarnings(result.warnings);
      return;
    }

    importAiGeneratedCircuit(result.components, result.wires, {
      mode: importMode,
      title: result.title,
    });

    if (result.warnings.length > 0) {
      showToast(
        `回路図を生成しました（部品 ${result.stats.componentCount}個・配線 ${result.stats.wireCount}本 / 警告 ${result.warnings.length}件）`,
        'info'
      );
    } else {
      showToast(
        `回路図を生成しました（部品 ${result.stats.componentCount}個・配線 ${result.stats.wireCount}本）`,
        'success'
      );
    }

    setJsonInput('');
    setAiImportModalOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setAiImportModalOpen(false);
      }}
    >
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-indigo-50/80 to-blue-50/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">AIから回路を生成</h2>
              <p className="text-[11px] text-slate-500">
                外部AI（Gemini / ChatGPT / Claude 等）で画像から作成したJSONを取り込みます
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAiImportModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/80 transition-colors"
            title="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Step 1 */}
          <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold shrink-0">
                  1
                </span>
                <h3 className="text-xs font-bold text-slate-800">
                  AI用指示プロンプトをコピー
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-2xs shrink-0 ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>コピーしました！</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>AIに送る指示文をコピー</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed pl-7">
              Editto対応の全電子部品・論理ゲート・フリップフロップ・標準IC（74LS76 / 74HC00 / 74LS540 等）の正確な種別名とピン名一覧、および配置ルールを自動生成してコピーします。
            </p>
            <details className="pl-7">
              <summary className="text-[11px] text-indigo-600 hover:text-indigo-800 cursor-pointer select-none font-medium">
                コピーされる指示文を確認する
              </summary>
              <pre className="mt-2 p-2.5 rounded-md bg-slate-900 text-slate-100 text-[10px] leading-relaxed max-h-40 overflow-y-auto whitespace-pre-wrap font-mono">
                {promptText}
              </pre>
            </details>
          </section>

          {/* Step 2 */}
          <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-start gap-2">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold shrink-0 mt-0.5">
                2
              </span>
              <div className="space-y-1">
                <h3 className="text-xs font-bold text-slate-800">
                  外部AIに回路図画像と一緒に送信
                </h3>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Gemini や ChatGPT などのチャット欄に、コピーした指示文と回路図の画像（手書き・教科書・実験資料のスクショなど）を貼り付けて送信してください。APIキーや課金設定は不要です。
                </p>
              </div>
            </div>
          </section>

          {/* Step 3 */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold shrink-0">
                3
              </span>
              <h3 className="text-xs font-bold text-slate-800">
                AIが出力したJSONを貼り付けて生成
              </h3>
            </div>

            <textarea
              value={jsonInput}
              onChange={(e) => {
                setJsonInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              rows={8}
              spellCheck={false}
              placeholder={`ここにAIが出力したJSONを貼り付けてください（\`\`\`json ... \`\`\` ごと貼り付けてもOKです）\n\n例:\n{\n  "title": "JK-FF 2進カウンタ",\n  "components": [...],\n  "connections": [...]\n}`}
              className="w-full rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 p-3 text-xs font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none resize-y"
            />

            {/* Placement mode selector */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 mr-1">
                生成先：
              </span>
              <button
                type="button"
                onClick={() => setImportMode('append')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  importMode === 'append'
                    ? 'bg-indigo-50 border-indigo-400 text-indigo-700'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>現在のページに追加</span>
              </button>
              <button
                type="button"
                onClick={() => setImportMode('new-page')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  importMode === 'new-page'
                    ? 'bg-indigo-50 border-indigo-400 text-indigo-700'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>新規ページを作成して生成</span>
              </button>
            </div>

            {/* Error display */}
            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 flex items-start gap-2 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">JSONの取り込みエラー</p>
                  <p className="text-[11px] leading-relaxed break-all">{errorMsg}</p>
                </div>
              </div>
            )}

            {/* Warnings display */}
            {warnings.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">スキップされた項目（{warnings.length}件）</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                    {warnings.slice(0, 6).map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                    {warnings.length > 6 && (
                      <li>…ほか {warnings.length - 6} 件</li>
                    )}
                  </ul>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAiImportModalOpen(false)}
            className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium transition-colors"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={!jsonInput.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold transition-colors shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>回路図を生成する</span>
          </button>
        </div>
      </div>
    </div>
  );
};
