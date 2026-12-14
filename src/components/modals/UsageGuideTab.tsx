import React from 'react';

interface GuideStep {
  number: string;
  title: string;
  description: React.ReactNode;
  chips: string[];
  diagram: React.ReactNode;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    number: '1',
    title: '部品の配置・検索・お気に入り',
    description: (
      <>
        左パレットのカテゴリから部品を<strong>ドラッグ＆ドロップ</strong>（またはクリック）してキャンバスへ配置します。
        上部の検索バーで「インバータ」「74LS76」などを即座に絞り込め、よく使う部品は右上の{' '}
        <strong>★</strong> でお気に入り登録できます。配置中・選択中に{' '}
        <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px]">
          R
        </kbd>{' '}
        キーで90°回転、
        <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px]">
          G
        </kbd>{' '}
        キーでグリッド間隔（20px / 10px / 5px）を切り替えられます。
      </>
    ),
    chips: ['ドラッグ / クリック配置', 'R: 90°回転', 'G: 20/10/5px', '★ お気に入り'],
    diagram: (
      <svg
        viewBox="0 0 220 96"
        className="w-full h-24 rounded-md bg-slate-50 border border-slate-200/80"
        aria-hidden="true"
      >
        {/* Left palette card mockup */}
        <rect x="8" y="8" width="66" height="80" rx="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <rect x="13" y="13" width="56" height="12" rx="3" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.8" />
        <circle cx="19" cy="19" r="2.2" fill="none" stroke="#94a3b8" strokeWidth="1" />
        <line x1="20.6" y1="20.6" x2="22.3" y2="22.3" stroke="#94a3b8" strokeWidth="1" />
        <text x="26" y="21.5" fontSize="6.5" fill="#64748b">検索...</text>

        {/* Tile with star */}
        <rect x="13" y="31" width="56" height="48" rx="4" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1.1" />
        <polygon
          points="62,35 63.1,37.4 65.7,37.7 63.8,39.4 64.3,42 62,40.7 59.7,42 60.2,39.4 58.3,37.7 60.9,37.4"
          fill="#f59e0b"
        />
        <line x1="20" y1="54" x2="30" y2="54" stroke="#0f172a" strokeWidth="1.5" />
        <rect x="30" y="49" width="22" height="10" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="52" y1="54" x2="62" y2="54" stroke="#0f172a" strokeWidth="1.5" />
        <text x="41" y="72" textAnchor="middle" fontSize="7" fill="#334155">抵抗器</text>

        {/* Drag arrow */}
        <path d="M 76 52 Q 92 40 106 50" fill="none" stroke="#2563eb" strokeWidth="1.5" strokeDasharray="3 2" />
        <polygon points="108,51 101,47 103,53" fill="#2563eb" />

        {/* Right grid canvas */}
        <rect x="112" y="8" width="100" height="80" rx="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        {[128, 148, 168, 188].map((gx) =>
          [24, 44, 64, 78].map((gy) => (
            <circle key={`${gx}_${gy}`} cx={gx} cy={gy} r="1" fill="#cbd5e1" />
          ))
        )}
        {/* Horizontal resistor placed */}
        <line x1="126" y1="48" x2="140" y2="48" stroke="#0f172a" strokeWidth="1.6" />
        <rect x="140" y="42" width="26" height="12" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
        <line x1="166" y1="48" x2="180" y2="48" stroke="#0f172a" strokeWidth="1.6" />
        {/* 90deg rotated ghost */}
        <g opacity="0.35">
          <line x1="153" y1="22" x2="153" y2="35" stroke="#2563eb" strokeWidth="1.4" />
          <rect x="147" y="35" width="12" height="26" fill="none" stroke="#2563eb" strokeWidth="1.3" strokeDasharray="2 2" />
          <line x1="153" y1="61" x2="153" y2="74" stroke="#2563eb" strokeWidth="1.4" />
        </g>
        {/* Rotation badge */}
        <rect x="182" y="14" width="24" height="14" rx="3" fill="#dbeafe" stroke="#93c5fd" strokeWidth="0.8" />
        <text x="194" y="23.5" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#1d4ed8">R ↻</text>
        <text x="162" y="82" textAnchor="middle" fontSize="6.5" fill="#64748b">G: 20 / 10 / 5px</text>
      </svg>
    ),
  },
  {
    number: '2',
    title: '配線・斜め線・T字分岐',
    description: (
      <>
        ピンまたは任意のグリッド点をクリックして配線を開始し、クリックで折れ曲がりながら終点へ接続します。
        配線中に{' '}
        <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px]">
          Shift
        </kbd>{' '}
        を押しながらクリックすると<strong>斜め直線（たすき掛け用）</strong>を引け、既存配線からの分岐には自動で接続点（●）が付きます。自由端で終えたいときは{' '}
        <strong>ダブルクリック</strong> または{' '}
        <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px]">
          Enter
        </kbd>{' '}
        / Space で確定できます。
      </>
    ),
    chips: ['直交 (L字) 配線', 'Shift: 斜め直線', 'T字ドット ● 自動', 'Enter: 自由端確定'],
    diagram: (
      <svg
        viewBox="0 0 220 96"
        className="w-full h-24 rounded-md bg-slate-50 border border-slate-200/80"
        aria-hidden="true"
      >
        {/* Left panel: Orthogonal + T-junction */}
        <rect x="8" y="8" width="98" height="80" rx="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <path d="M 18 28 H 58 V 48 H 92" fill="none" stroke="#0f172a" strokeWidth="1.8" />
        <path d="M 58 48 V 72 H 92" fill="none" stroke="#0f172a" strokeWidth="1.8" />
        <circle cx="58" cy="48" r="3.2" fill="#0f172a" />
        <circle cx="18" cy="28" r="2.5" fill="#3b82f6" />
        <circle cx="92" cy="48" r="2.5" fill="#3b82f6" />
        <circle cx="92" cy="72" r="2.2" fill="#ffffff" stroke="#2563eb" strokeWidth="1.4" />
        <text x="57" y="21" textAnchor="middle" fontSize="7" fontWeight="600" fill="#334155">直交配線・T字 (●)</text>
        <text x="80" y="83" textAnchor="middle" fontSize="6" fill="#2563eb">Enter 自由端</text>

        {/* Right panel: Diagonal cross-coupled */}
        <rect x="114" y="8" width="98" height="80" rx="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <text x="163" y="21" textAnchor="middle" fontSize="7" fontWeight="600" fill="#1d4ed8">Shift + クリック (斜め)</text>
        <path d="M 126 36 H 144 L 182 68 H 200" fill="none" stroke="#0f172a" strokeWidth="1.8" />
        <path d="M 126 68 H 144 L 182 36 H 200" fill="none" stroke="#2563eb" strokeWidth="1.8" />
        <circle cx="126" cy="36" r="2.3" fill="#0f172a" />
        <circle cx="200" cy="68" r="2.3" fill="#0f172a" />
        <circle cx="126" cy="68" r="2.3" fill="#2563eb" />
        <circle cx="200" cy="36" r="2.3" fill="#2563eb" />
        <text x="163" y="82" textAnchor="middle" fontSize="6.5" fill="#64748b">RS-FFのたすき掛けに便利</text>
      </svg>
    ),
  },
  {
    number: '3',
    title: 'ラベル記法（上線・下付き文字）とFF・IC設定',
    description: (
      <>
        テキストラベルやピン名に <code>~Q</code>（または <code>\overline&#123;Q&#125;</code>）と入力すると<strong>上線</strong>、
        <code>Q_0</code> や <code>Cp_1</code> と入力すると<strong>下付き文字</strong>として描画されます。
        フリップフロップを選択すると右パネルで<strong>ピン添字（0, 1 等）の一括付与</strong>や、
        <code>Cp / PR / CLR / Q̄</code> の表示・クロック位置（左辺 / 上辺）を自在に切り替えられます。
      </>
    ),
    chips: ['~Q で上線', 'Q_0 で下付き', 'FFピン添字一括', '74LS76 / 74LS540 同梱'],
    diagram: (
      <svg
        viewBox="0 0 220 96"
        className="w-full h-24 rounded-md bg-slate-50 border border-slate-200/80"
        aria-hidden="true"
      >
        {/* Input syntax box */}
        <rect x="8" y="14" width="64" height="68" rx="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <text x="40" y="27" textAnchor="middle" fontSize="6.5" fill="#64748b">入力テキスト</text>
        <rect x="14" y="33" width="52" height="16" rx="3" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.9" />
        <text x="40" y="44" textAnchor="middle" fontFamily="monospace" fontSize="9.5" fill="#1e293b">~Q_0</text>
        <rect x="14" y="55" width="52" height="16" rx="3" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.9" />
        <text x="40" y="66" textAnchor="middle" fontFamily="monospace" fontSize="9.5" fill="#1e293b">Cp_1</text>

        {/* Conversion arrow */}
        <line x1="76" y1="48" x2="94" y2="48" stroke="#2563eb" strokeWidth="1.6" />
        <polygon points="97,48 91,44.5 91,51.5" fill="#2563eb" />

        {/* Rendered textbook math + mini FF */}
        <rect x="102" y="14" width="110" height="68" rx="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        {/* Q_0 with overline */}
        <line x1="115" y1="31" x2="127" y2="31" stroke="#0f172a" strokeWidth="1.2" />
        <text x="121" y="45" textAnchor="middle" fontFamily="serif" fontStyle="italic" fontSize="14" fill="#0f172a">
          Q<tspan dy="3" fontSize="9" fontStyle="normal">0</tspan>
        </text>
        {/* Cp_1 */}
        <text x="123" y="69" textAnchor="middle" fontFamily="serif" fontStyle="italic" fontSize="13" fill="#0f172a">
          Cp<tspan dy="3" fontSize="8.5" fontStyle="normal">1</tspan>
        </text>

        {/* Mini FF block */}
        <rect x="150" y="22" width="50" height="52" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="142" y1="34" x2="150" y2="34" stroke="#0f172a" strokeWidth="1.2" />
        <line x1="142" y1="48" x2="150" y2="48" stroke="#0f172a" strokeWidth="1.2" />
        <line x1="142" y1="62" x2="150" y2="62" stroke="#0f172a" strokeWidth="1.2" />
        <line x1="200" y1="34" x2="208" y2="34" stroke="#0f172a" strokeWidth="1.2" />
        <line x1="200" y1="62" x2="208" y2="62" stroke="#0f172a" strokeWidth="1.2" />
        <polyline points="150,44 155,48 150,52" fill="none" stroke="#0f172a" strokeWidth="1.1" />
        <text x="155" y="37" fontFamily="serif" fontStyle="italic" fontSize="8.5" fill="#0f172a">J₀</text>
        <text x="157" y="51" fontFamily="serif" fontStyle="italic" fontSize="8" fill="#0f172a">Cp₀</text>
        <text x="155" y="65" fontFamily="serif" fontStyle="italic" fontSize="8.5" fill="#0f172a">K₀</text>
        <text x="195" y="37" textAnchor="end" fontFamily="serif" fontStyle="italic" fontSize="8.5" fill="#0f172a">Q₀</text>
        <line x1="184" y1="56.5" x2="191" y2="56.5" stroke="#0f172a" strokeWidth="0.9" />
        <text x="195" y="65" textAnchor="end" fontFamily="serif" fontStyle="italic" fontSize="8.5" fill="#0f172a">Q₀</text>
      </svg>
    ),
  },
  {
    number: '4',
    title: '真理値表・タイムチャートの作成（マルチページ）',
    description: (
      <>
        画面下部の <strong>+ 新規ページ</strong> から「回路図」「真理値表」「タイムチャート」を1つのプロジェクト内に混在作成できます。
        回路図上で論理ゲートやFFを範囲選択して右パネルの<strong>「選択回路から真理値表を生成」</strong>を押すと自動シミュレーションでき、4進・10進・16進カウンタの状態遷移表プリセットや、タイムチャートのドラッグ波形描画・クロック自動生成・ハザード（スパイク）挿入にも対応しています。
      </>
    ),
    chips: ['選択回路→真理値表', 'カウンタ状態遷移表', 'ドラッグ波形描画', 'ハザード挿入'],
    diagram: (
      <svg
        viewBox="0 0 220 96"
        className="w-full h-24 rounded-md bg-slate-50 border border-slate-200/80"
        aria-hidden="true"
      >
        {/* Left: Mini schematic */}
        <rect x="6" y="14" width="54" height="68" rx="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <text x="33" y="25" textAnchor="middle" fontSize="6.5" fontWeight="600" fill="#475569">回路図</text>
        <path d="M 22 38 H 33 A 9 9 0 0 1 33 56 H 22 Z" fill="none" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="13" y1="43" x2="22" y2="43" stroke="#0f172a" strokeWidth="1.2" />
        <line x1="13" y1="51" x2="22" y2="51" stroke="#0f172a" strokeWidth="1.2" />
        <line x1="42" y1="47" x2="52" y2="47" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="10" y="33" width="46" height="30" rx="2" fill="rgba(59,130,246,0.08)" stroke="#3b82f6" strokeWidth="0.9" strokeDasharray="2 2" />

        {/* Arrow */}
        <line x1="63" y1="48" x2="77" y2="48" stroke="#2563eb" strokeWidth="1.5" />
        <polygon points="80,48 74,44.5 74,51.5" fill="#2563eb" />

        {/* Top right: Open-border Truth Table */}
        <rect x="84" y="6" width="128" height="40" rx="4" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <line x1="94" y1="14" x2="202" y2="14" stroke="#0f172a" strokeWidth="1.1" />
        <line x1="94" y1="24" x2="202" y2="24" stroke="#0f172a" strokeWidth="1.1" />
        <line x1="94" y1="40" x2="202" y2="40" stroke="#0f172a" strokeWidth="1.1" />
        <line x1="134" y1="14" x2="134" y2="40" stroke="#0f172a" strokeWidth="0.9" />
        <line x1="136.5" y1="14" x2="136.5" y2="40" stroke="#0f172a" strokeWidth="0.9" />
        <text x="114" y="21.5" textAnchor="middle" fontFamily="serif" fontStyle="italic" fontSize="7.5" fill="#0f172a">J  K</text>
        <text x="170" y="21.5" textAnchor="middle" fontFamily="serif" fontStyle="italic" fontSize="7.5" fill="#0f172a">Qₜ₊₁</text>
        <text x="114" y="34.5" textAnchor="middle" fontFamily="serif" fontSize="7.5" fill="#0f172a">0  0</text>
        <text x="170" y="34.5" textAnchor="middle" fontFamily="serif" fontStyle="italic" fontSize="7.5" fill="#0f172a">Qₜ (保持)</text>

        {/* Bottom right: Timing Chart with dashed guide + hazard */}
        <rect x="84" y="51" width="128" height="39" rx="4" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <line x1="136" y1="54" x2="136" y2="87" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="2 2" />
        <line x1="176" y1="54" x2="176" y2="87" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="2 2" />
        <text x="90" y="65" fontFamily="serif" fontStyle="italic" fontSize="7.5" fill="#0f172a">Cp</text>
        <path d="M 104 66 H 116 V 57 H 136 V 66 H 156 V 57 H 176 V 66 H 202" fill="none" stroke="#0f172a" strokeWidth="1.2" />
        <text x="90" y="83" fontFamily="serif" fontStyle="italic" fontSize="7.5" fill="#0f172a">Q₀</text>
        <path d="M 104 84 H 136 V 75 H 176 V 84 H 202" fill="none" stroke="#0f172a" strokeWidth="1.2" />
        {/* Tiny hazard spike */}
        <path d="M 190 84 L 190 75 L 192 75 L 192 84" fill="none" stroke="#d97706" strokeWidth="1.1" />
      </svg>
    ),
  },
  {
    number: '5',
    title: 'Wordへの貼り付けとプロジェクト保存（.edit）',
    description: (
      <>
        ヘッダー右上の<strong>「Word用コピー」</strong>（または未選択時に{' '}
        <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px]">
          Ctrl+C
        </kbd>
        ：<strong>選択中は図面内コピー／未選択時はWord用画像コピー</strong>）を押し、Microsoft Word 上でそのまま{' '}
        <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px]">
          Ctrl+V
        </kbd>{' '}
        すると、グリッドや選択枠を除いた <strong>20px = 5mm 実寸の無劣化ベクター（SVG＋4倍PNG）</strong>として貼り付けられます。
        作業途中の全ページとマイICは<strong>「保存 (.edit)」</strong>（Ctrl+S）で1ファイルに保存していつでも再開できます。
      </>
    ),
    chips: ['Word用コピー (SVG+4xPNG)', '20px = 5mm 実寸', 'Ctrl+S で .edit 保存', '自動バックアップ'],
    diagram: (
      <svg
        viewBox="0 0 220 96"
        className="w-full h-24 rounded-md bg-slate-50 border border-slate-200/80"
        aria-hidden="true"
      >
        {/* Left: Copy button & .edit file badge */}
        <rect x="10" y="16" width="76" height="24" rx="5" fill="#2563eb" />
        <text x="48" y="31" textAnchor="middle" fontSize="8" fontWeight="700" fill="#ffffff">
          Word用コピー
        </text>
        <rect x="10" y="50" width="76" height="26" rx="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <text x="48" y="61" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#334155">
          保存 (.edit)
        </text>
        <text x="48" y="71" textAnchor="middle" fontSize="6" fill="#64748b">
          全ページ＋マイIC
        </text>

        {/* Arrow Ctrl+V */}
        <line x1="90" y1="28" x2="112" y2="42" stroke="#2563eb" strokeWidth="1.5" />
        <polygon points="115,44 108,43 111,38" fill="#2563eb" />
        <text x="101" y="27" textAnchor="middle" fontSize="6.5" fontWeight="600" fill="#1d4ed8">Ctrl+V</text>

        {/* Right: Word Document Mockup */}
        <rect x="120" y="8" width="90" height="80" rx="5" fill="#ffffff" stroke="#94a3b8" strokeWidth="1" />
        {/* Word W badge */}
        <rect x="126" y="14" width="14" height="14" rx="2.5" fill="#1d4ed8" />
        <text x="133" y="24" textAnchor="middle" fontSize="9" fontWeight="700" fill="#ffffff">W</text>
        <line x1="145" y1="18" x2="200" y2="18" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="145" y1="24" x2="186" y2="24" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" />

        {/* Crisp embedded vector schematic */}
        <rect x="128" y="34" width="74" height="34" rx="3" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.8" />
        <line x1="136" y1="51" x2="152" y2="51" stroke="#0f172a" strokeWidth="1.4" />
        <rect x="152" y="46" width="22" height="10" fill="#ffffff" stroke="#0f172a" strokeWidth="1.3" />
        <line x1="174" y1="51" x2="194" y2="51" stroke="#0f172a" strokeWidth="1.4" />
        <text x="163" y="42" textAnchor="middle" fontFamily="serif" fontStyle="italic" fontSize="6.5" fill="#0f172a">R₁ = 10kΩ</text>

        {/* Report caption + mm scale */}
        <line x1="144" y1="76" x2="186" y2="76" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
        <text x="165" y="84" textAnchor="middle" fontSize="6" fill="#2563eb">20px = 5mm 実寸ベクター</text>
      </svg>
    ),
  },
];

/**
 * Illustrated 5-step quick-start usage guide rendered inside AboutModal.
 */
export const UsageGuideTab: React.FC = () => {
  return (
    <div className="space-y-3">
      <p className="text-slate-600 leading-relaxed">
        Editto を使って実験レポート用の回路図・真理値表・タイムチャートを作成し、Microsoft Word へ綺麗に貼り付けるまでの基本操作ガイドです。
      </p>

      <div className="space-y-3">
        {GUIDE_STEPS.map((step) => (
          <section
            key={step.number}
            className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs grid grid-cols-1 sm:grid-cols-[1fr_210px] gap-3 items-center"
          >
            <div className="space-y-1.5 min-w-0">
              <h3 className="font-bold text-slate-900 text-xs flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-bold shrink-0">
                  {step.number}
                </span>
                <span>{step.title}</span>
              </h3>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {step.description}
              </p>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {step.chips.map((chip) => (
                  <span
                    key={chip}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200/80 font-medium"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>

            <div className="shrink-0">{step.diagram}</div>
          </section>
        ))}
      </div>
    </div>
  );
};
